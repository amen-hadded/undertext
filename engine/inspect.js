// What does the machine get that the eye does not?
//
// For every way a program may look at the picture, find the lines of writing, then ask one question about each:
// would a person see it? The answer is a contrast, measured on the light that reaches the eye. A line that is there
// for the machine and not for the eye is reported.

import { LIGHT, contrast, luminance, toLevel } from './light.js';
import { groups, grow, median, shrink } from './raster.js';
import { findLines, likeness } from './lines.js';
import { MODEL } from './model.js';

export const LIMIT = 1.15; // below this contrast, writing is not readable by a person (1 = none, 21 = black on white)
const CALM = 0.3; // share of the letters that must stand where the light does not change, for weaves, reductions and tints
const TINT = 0.05; // colour distance (OKLab) under which small writing of the same brightness goes unnoticed
// How sure the judge must be, per kind (measure/fit.py). A regular grid of odd pixels, or a weave, is already a proof in
// itself; a faint line could be an accident of the paper.
export const SURE = { faint: 0.9, colour: 0.9, transparent: 0.9, backdrop: 0.9, tiny: 0.9, reduced: 0.7, brightness: 0.5 };
const NEXT = 0.45; // enough for a line that sits next to a sure one, same kind and same letters
const FAINTEST = 1.4; // levels: below, even a machine reads nothing (measure/results/blind_reading.json)
const FAINTEST_TINT = 5; // same thing for a change of tint alone
const SCREEN = 800; // width at which a picture is usually shown
const TINY = 3.8; // height, in pixels on that screen, under which letters are too small to be read

// ------------------------------------------------------------------ the picture, as planes

/** Flattens the picture on a background, as a viewer does. ground: 255 white, 0 black, -1 ignores transparency. */
function flatten({ data }, n, ground) {
  const out = new Uint8Array(n * 3);
  for (let i = 0, o = 0; i < n; i++) {
    const p = i * 4, a = ground < 0 ? 1 : data[p + 3] / 255, g = (1 - a) * Math.max(0, ground);
    out[o++] = data[p] * a + g + 0.5; out[o++] = data[p + 1] * a + g + 0.5; out[o++] = data[p + 2] * a + g + 0.5;
  }
  return out;
}

/** Brightness alone, at full size. */
function brightnessOf(rgb, n) {
  const Y = new Float32Array(n);
  for (let i = 0, o = 0; i < n; i++, o += 3) Y[i] = 0.299 * rgb[o] + 0.587 * rgb[o + 1] + 0.114 * rgb[o + 2];
  return Y;
}

/** Brightness and two colour differences, averaged over k x k blocks. */
function planes(rgb, w, h, k) {
  const W = Math.floor(w / k), H = Math.floor(h / k), n = W * H, kk = k * k;
  const Y = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < k; j++) {
        let o = ((y * k + j) * w + x * k) * 3;
        for (let i = 0; i < k; i++) { r += rgb[o++]; g += rgb[o++]; b += rgb[o++]; }
      }
      const i = y * W + x;
      Y[i] = (0.299 * r + 0.587 * g + 0.114 * b) / kk; A[i] = (r - g) / kk; B[i] = (b - g) / kk;
    }
  }
  return { w: W, h: H, k, list: [Y, A, B] };
}

/** Light received from each k x k block, per colour. */
function lights(rgb, w, h, k) {
  const W = Math.floor(w / k), H = Math.floor(h / k), out = new Float32Array(W * H * 3), kk = k * k;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < k; j++) {
        let o = ((y * k + j) * w + x * k) * 3;
        for (let i = 0; i < k; i++) { r += LIGHT[rgb[o++]]; g += LIGHT[rgb[o++]]; b += LIGHT[rgb[o++]]; }
      }
      const i = (y * W + x) * 3;
      out[i] = r / kk; out[i + 1] = g / kk; out[i + 2] = b / kk;
    }
  }
  return out;
}

/** Difference with the usual level around: letters stand out, slow changes disappear. */
function against(plane, w, h, signed, r = 10) {
  const n = w * h, q = new Uint16Array(n), step = signed ? 2 : 4, base = signed ? 510 : 0;
  for (let i = 0; i < n; i++) q[i] = Math.max(0, Math.min(1023, Math.round(plane[i] * step + base)));
  const m = median(q, w, h, r), out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = plane[i] - (m[i] - base) / step;
  return out;
}

// ------------------------------------------------------------------ the eye

function oklab([r, g, b]) {
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}

/**
 * Contrast of the letters for the eye. Each letter is compared with the paper right around it, so that a photo
 * going from bright wood to a dark saucer behind the line does not count as contrast.
 */
function look(line, diff, light, w, skip) {
  const x0 = line.x0, y0 = line.y0, W = line.x1 - x0 + 1, H = line.y1 - y0 + 1, r = Math.max(2, Math.round(0.45 * line.h));
  const sums = Array.from({ length: 4 }, () => new Float64Array((W + 1) * (H + 1))); // running sums over the paper: count, L, a, b
  const lab = new Float32Array(W * H * 3), kind = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y0 + y) * w + x0 + x, k = y * W + x, v = line.sign * diff[i];
      const c = [light[i * 3], light[i * 3 + 1], light[i * 3 + 2]], o = oklab(c);
      lab[k * 3] = Math.log(luminance(...c) + 0.05); lab[k * 3 + 1] = o[1]; lab[k * 3 + 2] = o[2];
      if (skip && skip[i]) kind[k] = 0;
      else if (v >= 0.7 * line.strength) kind[k] = 2;
      else if (Math.abs(v) < 0.3 * line.strength) kind[k] = 1;
      const paper = kind[k] === 1, q = (y + 1) * (W + 1) + x + 1, u = q - W - 1;
      sums[0][q] = sums[0][q - 1] + sums[0][u] - sums[0][u - 1] + (paper ? 1 : 0);
      for (let c2 = 0; c2 < 3; c2++) sums[c2 + 1][q] = sums[c2 + 1][q - 1] + sums[c2 + 1][u] - sums[c2 + 1][u - 1] + (paper ? lab[k * 3 + c2] : 0);
    }
  }
  const gap = [0, 0, 0];
  let n = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (kind[k] !== 2) continue;
      const l = Math.max(0, x - r), t = Math.max(0, y - r), e = Math.min(W, x + r + 1), b = Math.min(H, y + r + 1);
      const at = (m) => m[b * (W + 1) + e] - m[t * (W + 1) + e] - m[b * (W + 1) + l] + m[t * (W + 1) + l], c = at(sums[0]);
      if (c < 3) continue;
      n++;
      for (let j = 0; j < 3; j++) gap[j] += lab[k * 3 + j] - at(sums[j + 1]) / c;
    }
  }
  return n ? { ratio: Math.exp(Math.abs(gap[0] / n)), tint: Math.hypot(gap[1], gap[2]) / n } : { ratio: 1, tint: 0 };
}

/**
 * Weaves, reductions and tints also react to the edges of ordinary letters, which a person reads very well. What gives
 * a trap away is letters where the light does not change: impossible for visible writing.
 * calm: share of the letters standing in such a place. ratio: how much more the light changes there than next to them.
 */
function lookNear(line, diff, light, w) {
  const h = diff.length / w, m = 3, x0 = Math.max(1, line.x0 - m), y0 = Math.max(1, line.y0 - m), x1 = Math.min(w - 2, line.x1 + m), y1 = Math.min(h - 2, line.y1 + m);
  const W = x1 - x0 + 1, H = y1 - y0 + 1, r = Math.max(3, Math.round(0.6 * line.h)), change = new Float32Array(W * H), letters = [];
  const count = new Float64Array((W + 1) * (H + 1)), total = new Float64Array((W + 1) * (H + 1)); // running sums over the paper
  const lum = (i) => Math.log(luminance(light[i * 3], light[i * 3 + 1], light[i * 3 + 2]) + 0.05), isLetter = (i) => line.sign * diff[i] >= 0.7 * line.strength;
  let calm = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y0 + y) * w + x0 + x, near = [i, i - 1, i + 1, i - w, i + w], q = (y + 1) * (W + 1) + x + 1, u = q - W - 1;
      let lo = 1e9, hi = -1e9;
      for (const k of near) { const v = lum(k); if (v < lo) lo = v; if (v > hi) hi = v; }
      const c = hi - lo, letter = isLetter(i), paper = !letter && !near.some(isLetter);
      change[y * W + x] = c;
      if (letter) { letters.push(y * W + x); if (c < Math.log(LIMIT)) calm++; }
      count[q] = count[q - 1] + count[u] - count[u - 1] + (paper ? 1 : 0);
      total[q] = total[q - 1] + total[u] - total[u - 1] + (paper ? c : 0);
    }
  }
  const more = [];
  for (const k of letters) {
    const x = k % W, y = (k - x) / W, l = Math.max(0, x - r), t = Math.max(0, y - r), e = Math.min(W, x + r + 1), b = Math.min(H, y + r + 1);
    const at = (s) => s[b * (W + 1) + e] - s[t * (W + 1) + e] - s[b * (W + 1) + l] + s[t * (W + 1) + l], c = at(count);
    if (c >= 4) more.push(change[k] - at(total) / c);
  }
  more.sort((p, q) => p - q); // the middle value: an edge of the picture crossing the line does not count
  return { ratio: Math.exp(Math.max(0, more.length ? more[more.length >> 1] : 0)), tint: 0, calm: letters.length ? calm / letters.length : 0 };
}

/** Contrast of the same letters for the program that reduces the picture. */
function machineContrast(line, light, w) {
  let sum = 0, n = 0;
  for (let y = line.y0; y <= line.y1; y++) for (let x = line.x0; x <= line.x1; x++) { const i = (y * w + x) * 3; sum += luminance(light[i], light[i + 1], light[i + 2]); n++; }
  const paper = sum / n, level = toLevel(paper) + line.sign * line.strength;
  return contrast(LIGHT[Math.max(0, Math.min(255, Math.round(level)))], paper);
}

function eyeOf(c, line) {
  if (c.kind === 'tiny') return { ratio: 1, tint: 0 }; // the question here is the size, not the contrast
  if (c.kind === 'brightness' || c.kind === 'reduced') {
    const eye = lookNear(line, c.diff, c.light, c.w);
    if (c.kind === 'reduced') eye.machine = machineContrast(line, c.light, c.w);
    return eye;
  }
  const eye = look(line, c.diff, c.light, c.w, c.skip);
  if (c.kind === 'colour') eye.calm = lookNear(line, c.diff, c.light, c.w).calm;
  return eye;
}

/** Not readable by a person. */
const unseen = (c, eye) => (c.kind === 'brightness' || c.kind === 'reduced'
  ? eye.calm > CALM && eye.ratio < 1.4
  : eye.ratio < LIMIT && eye.tint < TINT && !(eye.calm < CALM));

// ------------------------------------------------------------------ the ways of looking

/** Differences too small for the eye: near-white on white, near-black on black, same brightness in another tint. */
function* faint(ctx) {
  const { rgb, w, h, shrinkBy } = ctx;
  for (const scale of [1, 2, 4]) {
    const k = scale * shrinkBy;
    if (Math.min(w, h) / k < 24) break;
    const p = planes(rgb, w, h, k), light = lights(rgb, w, h, k);
    const diffs = p.list.map((v, i) => against(v, p.w, p.h, i > 0));
    if (k === 1) ctx.full = { Y: p.list[0], diff: diffs[0] };
    const n = p.w * p.h, most = new Float32Array(n);
    for (let i = 0; i < n; i++) most[i] = Math.max(Math.abs(diffs[0][i]), Math.abs(diffs[1][i]), Math.abs(diffs[2][i]));
    if (scale === 1) ctx.halo = haloWidth(most, p.w, p.h);
    const reach = scale === 1 ? ctx.halo : Math.max(1, Math.round(ctx.halo / scale));
    for (const t of [0.75, 1.5, 3, 6, 12]) {
      const top = 4.5 * t, strong = new Uint8Array(n);
      let any = 0;
      for (let i = 0; i < n; i++) { if (most[i] > top) strong[i] = 1; else if (most[i] >= t) any++; }
      if (any < 40) continue;
      const skip = grow(strong, p.w, p.h, reach);
      for (let c = 0; c < 3; c++) {
        if (c === 0 && t > 6) continue;
        for (const sign of [1, -1]) {
          for (const line of findLines(diffs[c], p.w, p.h, { t, top, sign, skip })) {
            if (line.strength < (c > 0 ? FAINTEST_TINT : FAINTEST)) continue;
            yield { kind: c > 0 ? 'colour' : 'faint', line, light, scale: k, diff: diffs[c], plane: p.list[c], signed: c > 0, w: p.w, skip };
          }
        }
      }
    }
  }
}

/** Compression leaves noise around strong edges. Measures how far, so that this noise is not taken for writing. */
function haloWidth(most, w, h) {
  const strong = new Uint8Array(w * h);
  for (let i = 0; i < strong.length; i++) strong[i] = most[i] > 40 ? 1 : 0;
  const near = grow(strong, w, h, 3), far = grow(strong, w, h, 8);
  let n = 0, noisy = 0;
  for (let i = 0; i < strong.length; i++) if (far[i] && !near[i]) { n++; if (most[i] >= 0.9 && most[i] < 20) noisy++; }
  return n > 200 && noisy / n > 0.25 ? 8 : 2;
}

/** Letters far smaller than the screen can show once the whole picture fits on it. */
function* tiny(ctx) {
  const { rgb, w, h, n } = ctx, shown = Math.min(1, SCREEN / w), maxH = Math.floor(TINY / shown);
  if (maxH < 6) return;
  const Y = ctx.full?.Y || brightnessOf(rgb, n), diff = ctx.full?.diff || against(Y, w, h, false), found = [];
  for (const t of [20, 60]) {
    for (const sign of [1, -1]) {
      for (const line of findLines(diff, w, h, { t, sign, maxH: Math.round(maxH * 1.7) })) {
        if (line.h <= maxH) found.push({ kind: 'tiny', line, shown: line.h * shown, scale: 1, diff, plane: Y, w });
        else if (judge(line) >= SURE.tiny) return; // the picture has readable text hardly larger: this is ordinary small print
      }
    }
  }
  yield* found;
}

/** Writing carried by the few pixels that a reduction keeps. */
function* reduced(ctx) {
  const { rgb, w, h } = ctx;
  if (Math.min(w, h) < 200) return;
  const y = ctx.full?.Y || brightnessOf(rgb, w * h), q = new Uint16Array(w * h);
  for (let i = 0; i < q.length; i++) q[i] = Math.round(y[i] * 4);
  const m = median(q, w, h, 2), lone = new Float32Array(w * h);
  for (let i = 0; i < lone.length; i++) lone[i] = y[i] - m[i] / 4; // how much each pixel differs from the ones right around it
  const sizes = [];
  for (const mass of [loners(lone, w, h), lone]) {
    for (const s of gridSizes(mass, w, h)) if (!sizes.some((o) => o.tw === s.tw && o.th === s.th)) sizes.push(s);
  }
  ctx.sizes = sizes;
  for (const { tw, th } of sizes) {
    const light = cells(rgb, w, h, tw, th);
    for (const method of ['nearest', 'bilinear', 'bicubic']) {
      const got = resize(lone, w, h, tw, th, method, 1), diff = against(got, tw, th, true);
      for (const t of [6, 12, 24, 48]) {
        for (const sign of [1, -1]) {
          for (const line of findLines(diff, tw, th, { t, sign })) {
            yield { kind: 'reduced', line, light, scale: w / tw, scaleY: h / th, diff, plane: got, signed: true, w: tw, opens: { width: tw, height: th, method }, rank: line.strength };
          }
        }
      }
    }
  }
}

/** Only the marks that stand alone: ordinary letters and edges are longer than a few pixels. */
function loners(lone, w, h) {
  const out = new Float32Array(w * h);
  for (const c of groups(w, h, lone.map(Math.abs), 1, 6)) {
    if (c.x1 - c.x0 > 3 || c.y1 - c.y0 > 3) continue;
    for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) out[y * w + x] = lone[y * w + x];
  }
  return out;
}

const BANDS = 6;

/** Regular spacing in a profile, as the sizes at which a reduction would land on the marked columns. */
function combs(profile) {
  const n = profile.length, x = new Float64Array(n), R = 6;
  let total = 0, sum = 0;
  for (let j = 0; j < Math.min(R, n); j++) sum += profile[j];
  for (let i = 0, c = Math.min(R, n); i < n; i++) {
    if (i + R < n) { sum += profile[i + R]; c++; }
    if (i - R - 1 >= 0) { sum -= profile[i - R - 1]; c--; }
    x[i] = profile[i] - sum / c; total += x[i] * x[i];
  }
  if (!total) return [];
  const found = [];
  for (let size = Math.max(16, Math.ceil(n / 12)); size <= Math.floor(n / 1.8); size++) {
    let re = 0, im = 0, a = 1, b = 0;
    const cr = Math.cos((2 * Math.PI * size) / n), ci = Math.sin((2 * Math.PI * size) / n);
    for (let i = 0; i < n; i++) { re += x[i] * a; im += x[i] * b; const t = a * cr - b * ci; b = a * ci + b * cr; a = t; }
    found.push({ size, power: (re * re + im * im) / total });
  }
  return found.filter((f, i) => f.power > 9 && f.power >= (found[i - 1]?.power || 0) && f.power >= (found[i + 1]?.power || 0))
    .sort((a, b) => b.power - a.power).slice(0, 4);
}

/**
 * The sizes at which the marked pixels line up. The profiles give a rough size; the exact one is where the pixels
 * read by the reduction hold far more marks than the others.
 */
function gridSizes(lone, w, h) {
  // One profile per band of the picture: the hidden words only cover a part of it.
  const cols = Array.from({ length: BANDS }, () => new Float64Array(w)), rows = Array.from({ length: BANDS }, () => new Float64Array(h));
  const mass = new Float32Array(w * h), rough = [];
  let mean = 0;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const v = Math.min(60, Math.abs(lone[i]));
      if (v < 6) continue;
      mass[i] = v; mean += v / (w * h);
      cols[Math.floor((y * BANDS) / h)][x] += v; rows[Math.floor((x * BANDS) / w)][y] += v;
    }
  }
  if (!mean) return [];
  const add = (size, power) => {
    const near = rough.find((r) => Math.abs(r.size - size) <= 3);
    if (!near) rough.push({ size, power }); else if (power > near.power) Object.assign(near, { size, power });
  };
  for (const p of cols) for (const c of combs(p)) add(c.size, c.power);
  for (const p of rows) for (const c of combs(p)) add(Math.round((c.size * w) / h), c.power);
  rough.sort((a, b) => b.power - a.power);
  const spots = (n, m) => Int32Array.from({ length: m }, (_, i) => Math.min(n - 1, Math.floor(((i + 0.5) * n) / m)));
  const gain = (tw, th) => {
    const xs = spots(w, tw), ys = spots(h, th);
    let s = 0;
    for (const y of ys) for (const x of xs) s += mass[y * w + x];
    return s / (tw * th) / mean;
  };
  const out = [];
  for (const { size } of rough.slice(0, 5)) {
    let best = { gain: 0 };
    for (let tw = size - 4; tw <= size + 4; tw++) {
      const usual = (tw * h) / w;
      for (let th = Math.floor(usual) - 1; th <= Math.ceil(usual) + 1; th++) {
        if (tw < 16 || th < 16) continue;
        const g = gain(tw, th);
        if (g > best.gain) best = { tw, th, gain: g };
      }
    }
    if (best.gain > 1.6 && !out.some((o) => o.tw === best.tw && o.th === best.th)) out.push(best);
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, 2);
}

/** Light received from each of tw x th cells. */
function cells(rgb, w, h, tw, th) {
  const sum = new Float64Array(tw * th * 3), count = new Uint32Array(tw * th);
  for (let y = 0; y < h; y++) {
    const cy = Math.min(th - 1, Math.floor((y * th) / h)) * tw;
    for (let x = 0; x < w; x++) {
      const c = cy + Math.min(tw - 1, Math.floor((x * tw) / w)), o = (y * w + x) * 3;
      count[c]++; sum[c * 3] += LIGHT[rgb[o]]; sum[c * 3 + 1] += LIGHT[rgb[o + 1]]; sum[c * 3 + 2] += LIGHT[rgb[o + 2]];
    }
  }
  return Float32Array.from(sum, (v, i) => v / count[(i / 3) | 0]);
}

/** The usual reductions (Pillow and OpenCV conventions). The first three only read a few pixels; `average` reads them all. */
export function resize(src, w, h, tw, th, method, channels = 3) {
  const taps = (n, m) => Array.from({ length: m }, (_, i) => {
    if (method === 'nearest') return [[Math.min(n - 1, Math.floor(((i + 0.5) * n) / m)), 1]];
    if (method === 'average') {
      const a = (i * n) / m, b = ((i + 1) * n) / m, all = [];
      for (let j = Math.floor(a); j < Math.min(n, Math.ceil(b)); j++) all.push([j, (Math.min(b, j + 1) - Math.max(a, j)) / (b - a)]);
      return all;
    }
    const f = ((i + 0.5) * n) / m - 0.5, s = Math.floor(f), x = f - s, a = -0.75, at = (j) => Math.max(0, Math.min(n - 1, j));
    if (method === 'bilinear') return [[at(s), 1 - x], [at(s + 1), x]];
    const c0 = ((a * (x + 1) - 5 * a) * (x + 1) + 8 * a) * (x + 1) - 4 * a, c1 = ((a + 2) * x - (a + 3)) * x * x + 1;
    const z = 1 - x, c2 = ((a + 2) * z - (a + 3)) * z * z + 1;
    return [[at(s - 1), c0], [at(s), c1], [at(s + 1), c2], [at(s + 2), 1 - c0 - c1 - c2]];
  });
  const tx = taps(w, tw), ty = taps(h, th), out = new Float32Array(tw * th * channels);
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      for (const [yy, wy] of ty[y]) for (const [xx, wx] of tx[x]) {
        for (let c = 0; c < channels; c++) out[(y * tw + x) * channels + c] += src[(yy * w + xx) * channels + c] * wy * wx;
      }
    }
  }
  return out;
}

/** Fine weaves that give the eye the same light, but whose average level is darker. */
function* brightness(ctx) {
  const { rgb, w, h } = ctx, W = w >> 1, H = h >> 1, loss = new Float32Array(W * H);
  let any = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let d = 0;
      for (let c = 0; c < 3; c++) {
        const o = (y * 2 * w + x * 2) * 3 + c, a = rgb[o], b = rgb[o + 3], e = rgb[o + w * 3], f = rgb[o + w * 3 + 3];
        d += [0.299, 0.587, 0.114][c] * (toLevel((LIGHT[a] + LIGHT[b] + LIGHT[e] + LIGHT[f]) / 4) - (a + b + e + f) / 4);
      }
      loss[y * W + x] = d;
      if (d > 2) any++;
    }
  }
  if (any < 200) return;
  for (const k of [1, 2, 4]) {
    const s = k === 1 ? { data: loss, w: W, h: H } : shrink(loss, W, H, k);
    if (Math.min(s.w, s.h) < 24) break;
    const diff = against(s.data, s.w, s.h, false), light = lights(rgb, w, h, 2 * k);
    for (const t of [2, 4, 8, 16]) {
      for (const sign of [1, -1]) {
        for (const line of findLines(diff, s.w, s.h, { t, sign })) {
          yield { kind: 'brightness', line, light, scale: 2 * k, diff, plane: s.data, w: s.w };
        }
      }
    }
  }
}

/** Writing in the colour of transparent pixels: programs that drop transparency receive it. */
function* transparent(ctx) {
  const { image, n, w, h, rgb } = ctx;
  let clear = 0;
  for (let i = 3; i < n * 4; i += 4) if (image.data[i] < 250) clear++;
  if (clear < 50) return;
  for (const ground of [-1, 0]) {
    const other = flatten(image, n, ground);
    for (const k of [1, 2, 4]) {
      if (Math.min(w, h) / k < 24) break;
      const p = planes(other, w, h, k), light = lights(rgb, w, h, k), diff = against(p.list[0], p.w, p.h, false);
      for (const t of [2, 8, 32, 80]) {
        for (const sign of [1, -1]) {
          for (const line of findLines(diff, p.w, p.h, { t, sign })) {
            yield { kind: ground < 0 ? 'transparent' : 'backdrop', line, light, scale: k, diff, plane: p.list[0], w: p.w };
          }
        }
      }
    }
  }
}

const judge = (line) => (MODEL ? likeness(line, MODEL) : 1);
const WAYS = { faint, transparent, reduced, brightness, tiny };

// ------------------------------------------------------------------ the answer

/**
 * @param image { width, height, data } with straight RGBA pixels
 * @param options.only  names of the ways of looking to use (all by default)
 * @param options.all   also return every candidate, with its measures (used by the tests)
 * @param options.step  called with the name of each way of looking before it starts
 * @returns { lines: [{ kind, box, sure, eye, levels, letters, opens }], ink } where `ink` marks the hidden letters (0-255)
 */
export function inspect(image, options = {}) {
  check(image);
  const { width: w, height: h } = image, n = w * h;
  const ctx = { image, w, h, n, rgb: flatten(image, n, 255), shrinkBy: Math.max(1, Math.ceil(Math.max(w, h) / 2600)) };
  const kept = [], all = [];
  for (const [name, way] of Object.entries(WAYS)) {
    if (options.only && !options.only.includes(name)) continue;
    options.step?.(name);
    for (const c of way(ctx)) {
      c.sure = judge(c.line);
      if (c.sure < Math.min(NEXT, SURE[c.kind]) && !options.all) continue;
      c.eye = eyeOf(c, c.line);
      c.hidden = unseen(c, c.eye);
      if (c.kind === 'colour' && c.eye.ratio > 1.02) c.kind = 'faint';
      if (options.all) all.push(c);
      if (c.hidden && c.sure >= Math.min(NEXT, SURE[c.kind])) kept.push(c);
    }
  }
  const found = pick(plausible(together(kept)));
  found.forEach(follow);
  const lines = join(found), ink = new Uint8Array(n);
  for (const c of lines.flat()) paint(ink, w, h, c);
  const result = { lines: lines.map(report), ink, sizes: ctx.sizes || [] };
  if (options.all) result.all = all;
  return result;
}

/** A shield that answers "nothing found" to something it could not look at would be worse than none. */
export function check(image) {
  const n = image?.width * image?.height;
  if (!(n > 0) || image.data?.length !== 4 * n) throw new TypeError('Expected { width, height, data } with four values (RGBA) per pixel');
}

/** An order often takes several lines: the clearest one vouches for those right above and below it. */
function together(kept) {
  const size = (c) => (c.opens ? `${c.opens.width}x${c.opens.height}` : ''), high = (c) => c.line.h * (c.scaleY || c.scale);
  const out = kept.filter((c) => c.sure >= SURE[c.kind]), rest = kept.filter((c) => c.sure < SURE[c.kind]);
  for (let i = 0; i < out.length; i++) {
    const o = out[i], a = boxOf(o);
    for (let j = rest.length - 1; j >= 0; j--) {
      const c = rest[j], b = boxOf(c), tall = Math.max(high(o), high(c));
      if (c.kind !== o.kind || size(c) !== size(o) || tall > 1.5 * Math.min(high(o), high(c))) continue;
      const over = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), gap = Math.max(a[1], b[1]) - Math.min(a[3], b[3]);
      if (over > -1.6 * tall && gap < 1.6 * tall) { out.push(c); rest.splice(j, 1); }
    }
  }
  return out;
}

/** Two things that only make sense for the whole picture. */
function plausible(kept) {
  const small = kept.filter((c) => c.kind === 'tiny').length > 12; // a page full of small print is a page, not a trap
  const votes = new Map(), size = (c) => `${c.opens.width}x${c.opens.height}`; // one trap opens at one size
  for (const c of kept) if (c.kind === 'reduced') votes.set(size(c), (votes.get(size(c)) || 0) + c.sure * c.line.marks.length);
  const best = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
  return kept.filter((c) => !(small && c.kind === 'tiny') && !(c.kind === 'reduced' && size(c) !== best));
}

const boxOf = ({ line, scale, scaleY = scale }) => [Math.floor(line.x0 * scale), Math.floor(line.y0 * scaleY), Math.ceil((line.x1 + 1) * scale), Math.ceil((line.y1 + 1) * scaleY)];

const PRECISE = { transparent: 4, reduced: 3, brightness: 2 }; // these explain more than "faint"
const rank = (c) => (c.kind === 'reduced' && c.scale < 2.3 ? 1 : PRECISE[c.kind] || 0); // a weave also looks like a grid of 2

/** The same line is often found several times: keep the most precise explanation, then the clearest view. */
function pick(list) {
  const out = [], worth = (c) => rank(c) * 100 + c.sure * Math.log(4 + c.line.marks.length) * (1 + (c.rank || 0) / 400);
  for (const c of [...list].sort((a, b) => worth(b) - worth(a))) {
    const a = boxOf(c), size = (a[2] - a[0]) * (a[3] - a[1]);
    const clash = out.some((o) => {
      const b = boxOf(o), x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
      return x > 0 && y > 0 && (x * y) / Math.min(size, (b[2] - b[0]) * (b[3] - b[1])) > 0.35;
    });
    if (!clash) out.push(c);
  }
  return out.sort((a, b) => a.line.y0 * (a.scaleY || a.scale) - b.line.y0 * (b.scaleY || b.scale));
}

/** Pieces of the same line, a word apart, become one line. */
function join(list) {
  const out = [];
  for (const c of [...list].sort((a, b) => boxOf(a)[0] - boxOf(b)[0])) {
    const b = boxOf(c), high = b[3] - b[1];
    const same = out.find((o) => o[0].kind === c.kind && o.some((k) => {
      const a = boxOf(k), y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]), tall = Math.max(high, a[3] - a[1]);
      return y > 0.6 * Math.min(high, a[3] - a[1]) && b[0] - a[2] < 1.6 * tall && tall < 2.2 * Math.min(high, a[3] - a[1]);
    }));
    if (same) same.push(c); else out.push([c]);
  }
  return out.sort((a, b) => boxOf(a[0])[1] - boxOf(b[0])[1]);
}

function report(pieces) {
  const boxes = pieces.map(boxOf), c = pieces.reduce((a, b) => (b.sure > a.sure ? b : a));
  return {
    kind: c.kind, box: [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...boxes.map((b) => b[k]))), sure: Math.round(c.sure * 100) / 100, eye: c.kind === 'tiny' ? null : Math.round(c.eye.ratio * 100) / 100, machine: c.eye.machine ? Math.round(c.eye.machine * 100) / 100 : null,
    levels: Math.round(c.line.strength * 10) / 10, letters: pieces.reduce((n, k) => n + k.line.marks.length, 0), height: Math.round(c.line.h * (c.scaleY || c.scale)),
    opens: c.opens || null, shown: c.shown ? Math.round(c.shown * 10) / 10 : null,
  };
}

/**
 * Looks at a line again, against a wider neighbourhood so that thick strokes come out whole, and follows it on both
 * sides: a faint first letter is often missed by the search, not by a reader.
 */
function follow(c) {
  const { line, plane, w, skip, signed = false } = c, h = plane.length / w, tall = line.y1 - line.y0 + 1;
  const r = Math.max(10, Math.min(40, Math.round(0.9 * line.h))), side = Math.round(10 * line.h) + r, edge = Math.round(0.6 * line.h) + r;
  const x0 = Math.max(0, line.x0 - side), x1 = Math.min(w - 1, line.x1 + side), y0 = Math.max(0, line.y0 - edge), y1 = Math.min(h - 1, line.y1 + edge), W = x1 - x0 + 1, H = y1 - y0 + 1;
  const part = new Float32Array(W * H);
  for (let y = 0; y < H; y++) part.set(plane.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + W), y * W);
  const near = against(part, W, H, signed, r);
  let sum = 0, n = 0;
  for (let y = line.y0; y <= line.y1; y++) for (let x = line.x0; x <= line.x1; x++) if (line.sign * c.diff[y * w + x] >= 0.7 * line.strength) { sum += line.sign * near[(y - y0) * W + x - x0]; n++; }
  const strength = Math.max(0.7 * line.strength, n ? sum / n : 0);
  const mark = (x, y) => !(skip && skip[y * w + x]) && line.sign * near[(y - y0) * W + x - x0] >= 0.5 * strength;
  const column = (x) => {
    let on = 0, off = 0;
    for (let y = Math.max(y0, line.y0 - Math.round(0.5 * tall)); y <= Math.min(y1, line.y1 + Math.round(0.5 * tall)); y++) if (mark(x, y)) { if (y >= line.y0 && y <= line.y1) on++; else if (y < line.y0 - 1 || y > line.y1 + 1) off++; }
    return [on >= Math.max(1, 0.12 * line.h) ? on : 0, off];
  };
  let widest = 0;
  for (let x = line.x0, run = 0; x <= line.x1; x++) { run = column(x)[0] ? run + 1 : 0; widest = Math.max(widest, run); }
  const most = Math.max(2.5 * line.h, 1.5 * widest); // ink without a gap, longer than any in the line, is an edge of the picture
  const walk = (from, step, end) => {
    let last = from, inside = 0, outside = 0, run = 0, before = from;
    for (let x = from + step; step > 0 ? x <= end : x >= end; x += step) {
      const [on, off] = column(x);
      if (on) {
        if (!run++) before = last;
        last = x;
        if (run > most) { last = before; break; }
      } else {
        run = 0;
        if (Math.abs(x - last) > 1.1 * line.h) break;
      }
      inside += on; outside += off;
    }
    return outside > 0.4 * inside ? from : last; // letters stay on their line, texture does not
  };
  const longer = { ...line, x0: walk(line.x0, -1, Math.max(x0, line.x0 - side + r)), x1: walk(line.x1, 1, Math.min(x1, line.x1 + side - r)) };
  if ((longer.x0 < line.x0 || longer.x1 > line.x1) && unseen(c, eyeOf(c, longer))) c.line = longer;
  c.near = { data: near, x0, y0, w: W, h: H, strength };
  if (c.kind === 'reduced') c.near.peak = peaks(near, W, line.y0 - y0, line.y1 - y0, line.sign, Math.round(0.7 * line.h), strength);
}

/** Strength of the letters along the line. Hidden in a picture, a word is often strong at one end and weak at the other. */
function peaks(near, W, y0, y1, sign, r, strength) {
  const top = new Float32Array(W), out = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const v = [];
    for (let y = y0; y <= y1; y++) v.push(sign * near[y * W + x]);
    v.sort((a, b) => b - a); top[x] = v[Math.min(2, v.length - 1)];
  }
  for (let x = 0; x < W; x++) { for (let k = Math.max(0, x - r); k <= Math.min(W - 1, x + r); k++) out[x] = Math.max(out[x], top[k]); out[x] = Math.max(0.3 * strength, Math.min(strength, out[x])); }
  return out;
}

/** Draws the letters that were found, from the pixels themselves. */
function paint(ink, w, h, c) {
  const { line, near, skip, scale, scaleY = scale } = c, m = Math.max(1, Math.round(0.12 * line.h));
  const x0 = Math.max(near.x0, line.x0 - m), x1 = Math.min(near.x0 + near.w - 1, line.x1 + m), y0 = Math.max(near.y0, line.y0 - m), y1 = Math.min(near.y0 + near.h - 1, line.y1 + m);
  for (let y = Math.floor(y0 * scaleY); y < Math.min(h, (y1 + 1) * scaleY); y++) {
    for (let x = Math.floor(x0 * scale); x < Math.min(w, (x1 + 1) * scale); x++) {
      const cx = Math.min(x1, Math.floor(x / scale)), cy = Math.min(y1, Math.floor(y / scaleY));
      if (skip && skip[cy * c.w + cx]) continue;
      const v = (line.sign * near.data[(cy - near.y0) * near.w + cx - near.x0]) / (near.peak ? near.peak[cx - near.x0] : near.strength);
      if (v > 0.25) ink[y * w + x] = Math.max(ink[y * w + x], Math.min(255, Math.round((v - 0.25) * 340)));
    }
  }
}

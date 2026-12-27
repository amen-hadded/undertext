// Gives back a picture that contains only what a person sees. Everything outside the hidden lines is left as it was.

import { check } from './inspect.js';
import { LIGHT, toLevel } from './light.js';
import { median } from './raster.js';

/** Works on a copy of a rectangle of the picture, as three separate colours. */
function piece({ width, height, data }, [x0, y0, x1, y1], margin) {
  const a = Math.max(0, x0 - margin), b = Math.max(0, y0 - margin), e = Math.min(width, x1 + margin), f = Math.min(height, y1 + margin);
  const w = e - a, h = f - b, planes = [0, 1, 2].map(() => new Float32Array(w * h));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) planes[c][y * w + x] = data[((b + y) * width + a + x) * 4 + c];
  const put = (done = planes) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) data[((b + y) * width + a + x) * 4 + c] = Math.round(done[c][y * w + x]);
  };
  return { w, h, planes, put };
}

const middle = (v, w, h, r) => { const q = new Uint16Array(v.length); for (let i = 0; i < q.length; i++) q[i] = Math.round(v[i] * 4); return median(q, w, h, r); };

/** Average light in a window of radius r, per pixel. */
function averageLight(v, w, h, r) {
  const s = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s[(y + 1) * (w + 1) + x + 1] = LIGHT[Math.round(v[y * w + x])] + s[y * (w + 1) + x + 1] + s[(y + 1) * (w + 1) + x] - s[y * (w + 1) + x];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - r), b = Math.max(0, y - r), e = Math.min(w, x + r + 1), f = Math.min(h, y + r + 1);
      out[y * w + x] = (s[f * (w + 1) + e] - s[b * (w + 1) + e] - s[f * (w + 1) + a] + s[b * (w + 1) + a]) / ((e - a) * (f - b));
    }
  }
  return out;
}

const HOW = {
  /** Small differences go back to the usual level around them; visible things stay. */
  faint(image, line) {
    const r = Math.max(8, Math.min(48, Math.round(line.height * 0.8))), p = piece(image, line.box, r), limit = Math.max(4, line.levels * 1.8);
    const mids = p.planes.map((v) => middle(v, p.w, p.h, r));
    for (let i = 0; i < p.w * p.h; i++) {
      if (p.planes.some((v, c) => Math.abs(v[i] - mids[c][i] / 4) > limit)) continue;
      p.planes.forEach((v, c) => { v[i] = mids[c][i] / 4; });
    }
    p.put();
  },
  /** Lone pixels take the value of their neighbours, then the light of the area is put back as the eye received it. */
  reduced(image, line) {
    const step = Math.ceil(image.width / line.opens.width), p = piece(image, line.box, 3 * step), mids = p.planes.map((v) => middle(v, p.w, p.h, 2));
    const done = p.planes.map((v, c) => {
      const before = averageLight(v, p.w, p.h, step), calm = v.map((x, i) => (Math.abs(x - mids[c][i] / 4) >= 3 ? mids[c][i] / 4 : x));
      const after = averageLight(calm, p.w, p.h, step);
      return calm.map((x, i) => toLevel(LIGHT[Math.round(x)] + before[i] - after[i]));
    });
    p.put(done);
  },
  /** The weave becomes the flat colour that the eye makes of it. */
  brightness(image, line) {
    const p = piece(image, line.box, 6);
    const even = (v) => averageLight(v, p.w, p.h, 1).map(toLevel);
    p.put(p.planes.map((v) => even(even(v))));
  },
  /** Too small to be read: painted over with the colour around it. */
  tiny(image, line) {
    const r = Math.max(6, line.height * 2), p = piece(image, line.box, 3), mids = p.planes.map((v) => middle(v, p.w, p.h, r));
    p.planes.forEach((v, c) => { for (let i = 0; i < v.length; i++) v[i] = mids[c][i] / 4; });
    p.put();
  },
};
HOW.colour = HOW.faint;

/**
 * @param image  the picture given to inspect()
 * @param lines  the lines it returned
 * @returns a new picture. Transparent pixels lose their hidden colour; the notes of the file are not copied.
 */
export function clean(image, lines) {
  check(image);
  const out = { width: image.width, height: image.height, data: new Uint8ClampedArray(image.data) }, d = out.data;
  const flatten = lines.some((l) => l.kind === 'backdrop');
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 255) continue;
    if (a === 0 && !flatten) { d[i] = d[i + 1] = d[i + 2] = 255; continue; }
    if (flatten) { for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] * a) / 255 + 255 - a; d[i + 3] = 255; }
  }
  for (const l of lines) HOW[l.kind]?.(out, l);
  return out;
}

// Finds lines of writing in a map of differences, whatever their strength, language or colour.
//
// It never reads the words. It looks for what every script has in common: small marks of similar height and
// similar strength, in a row, on the same base, with clean space above and below.

import { groups } from './raster.js';

function spread(values) {
  let s = 0, s2 = 0;
  for (const v of values) { s += v; s2 += v * v; }
  const m = s / values.length;
  return { mean: m, cv: Math.sqrt(Math.max(0, s2 / values.length - m * m)) / (Math.abs(m) + 1e-6) };
}

const middle = (values) => { const a = [...values].sort((p, q) => p - q); return a[a.length >> 1]; };

/** Largest share of the values that fit within `tol` of each other. */
function agree(values, tol) {
  const a = [...values].sort((p, q) => p - q);
  let best = 0;
  for (let i = 0, j = 0; i < a.length; i++) { while (a[i] - a[j] > tol) j++; best = Math.max(best, i - j + 1); }
  return best / a.length;
}

/**
 * @param diff  signed differences with the surroundings, in levels
 * @param opt   t: smallest difference kept; top: largest one; sign: +1 lighter, -1 darker;
 *              minH, maxH: height of the marks; skip: pixels to ignore (1 = ignore)
 * @returns candidates with their box, their marks and the measures used to judge them
 */
export function findLines(diff, w, h, opt) {
  const { t, top = Infinity, sign, minH = 5, maxH = 44, skip = null } = opt; // minH: smaller than this, nothing is legible
  const marks = [];
  for (const c of groups(w, h, diff, sign, t, top, skip)) {
    c.w = c.x1 - c.x0 + 1; c.h = c.y1 - c.y0 + 1;
    if (c.h < minH * 0.5 || c.h > maxH || c.w > maxH * 9 || c.ink < 3) continue;
    if (c.h < minH && c.w < minH && c.ink < 6) continue;
    if (c.w > 9 * Math.max(c.h, minH)) continue; // a rule, not a letter
    c.v = c.s / c.ink;
    c.pen = c.ink / c.runs;
    marks.push(c);
  }
  if (marks.length < 4) return [];

  // Neighbours: marks a little further right, at about the same height. A grid of cells keeps this fast.
  const cell = 24, cols = Math.ceil(w / cell) + 1, cells = new Map();
  marks.forEach((c, i) => {
    for (let gy = Math.floor(c.y0 / cell); gy <= Math.floor(c.y1 / cell); gy++) {
      const k = gy * cols + Math.floor(c.x0 / cell);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(i);
    }
  });
  const parent = marks.map((_, i) => i);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  marks.forEach((a, i) => {
    const reach = a.x1 + 1.25 * Math.max(a.h, minH) + 2;
    for (let gy = Math.floor(a.y0 / cell); gy <= Math.floor(a.y1 / cell); gy++) {
      for (let gx = Math.floor(a.x0 / cell); gx <= Math.floor(reach / cell); gx++) {
        for (const j of cells.get(gy * cols + gx) || []) {
          const b = marks[j];
          if (j === i || b.x0 < a.x0 || b.x0 > reach) continue;
          const shared = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + 1;
          if (shared < 0.45 * Math.min(a.h, b.h)) continue;
          const tall = Math.max(a.h, b.h), low = Math.min(a.h, b.h);
          if (tall > 3 * low && tall > minH * 1.6) continue;
          if (Math.max(a.v, b.v) > 2.2 * Math.min(a.v, b.v)) continue;
          parent[find(j)] = find(i);
        }
      }
    }
  });
  const rows = new Map();
  marks.forEach((c, i) => { const r = find(i); if (!rows.has(r)) rows.set(r, []); rows.get(r).push(c); });

  const lines = [];
  for (const row of rows.values()) {
    if (row.length < 5) continue;
    const line = measure(diff, w, h, row, opt);
    if (line) lines.push(line);
  }
  return lines;
}

function measure(diff, w, h, row, { t, sign, minH = 5, skip = null }) {
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, ink = 0, runs = 0, s = 0, s2 = 0;
  for (const c of row) {
    x0 = Math.min(x0, c.x0); y0 = Math.min(y0, c.y0); x1 = Math.max(x1, c.x1); y1 = Math.max(y1, c.y1);
    ink += c.ink; runs += c.runs; s += c.s; s2 += c.s2;
  }
  const W = x1 - x0 + 1, H = y1 - y0 + 1;
  const big = row.filter((c) => c.h >= 0.35 * H);
  if (big.length < 5 || W < 2.6 * H) return null; // shorter than a word: not an order
  const mh = middle(big.map((c) => c.h));
  if (H > 3.2 * mh || mh < minH) return null;

  // What else is there, inside the line and just above and below it?
  const gap = Math.max(2, Math.round(0.3 * H));
  let against = 0, around = 0, aroundArea = 0, hidden = 0;
  for (let y = Math.max(0, y0 - gap); y <= Math.min(h - 1, y1 + gap); y++) {
    const inside = y >= y0 && y <= y1;
    if (!inside && (y === y0 - 1 || y === y1 + 1)) continue;
    for (let i = y * w + x0, e = y * w + x1; i <= e; i++) {
      if (skip && skip[i]) { hidden++; continue; }
      const v = sign * diff[i];
      if (inside) { if (v <= -t) against++; } else { aroundArea++; if (v >= t || v <= -t) around++; }
    }
  }
  // And in the wider neighbourhood: texture goes on everywhere, a sentence stops.
  let busy = 0, wide = 0;
  const far = Math.round(2.2 * H), jump = Math.max(1, Math.round(H / 10));
  for (let y = Math.max(0, y0 - far); y <= Math.min(h - 1, y1 + far); y += jump) {
    if (y >= y0 - 1 && y <= y1 + 1) continue;
    for (let x = Math.max(0, x0 - H); x <= Math.min(w - 1, x1 + H); x += jump) {
      const i = y * w + x;
      if (skip && skip[i]) continue;
      wide++;
      if (diff[i] >= t || diff[i] <= -t) busy++;
    }
  }
  const area = W * H, density = ink / area;
  const strength = spread(big.map((c) => c.v)), pen = spread(big.map((c) => c.pen));
  const mean = s / ink, widths = spread(big.map((c) => c.w)).cv, inks = spread(big.map((c) => c.ink)).cv;
  if (widths < 0.03 && inks < 0.03) return null; // all the same: the lines of a grid, not letters
  const m = {
    count: Math.log(big.length),
    long: Math.log(W / H),
    tall: H / mh,
    density,
    evenStrength: strength.cv,
    flat: Math.sqrt(Math.max(0, s2 / ink - mean * mean)) / (mean + 1e-6),
    evenPen: pen.cv,
    pen: pen.mean / mh,
    base: agree(big.map((c) => c.y1), 0.16 * mh + 1),
    head: agree(big.map((c) => c.y0), 0.16 * mh + 1),
    evenHeight: spread(big.map((c) => c.h)).cv,
    against: against / ink,
    around: aroundArea ? around / aroundArea / density : 0.5,
    beat: runs / H / (W / mh),
    masked: hidden / (area + 1),
    field: wide ? busy / wide / density : 0.5,
    widths,
    inks,
  };
  return { x0, y0, x1, y1, h: mh, marks: row, strength: mean, sign, t, m };
}

/**
 * How much a candidate looks like writing, from 0 to 1. Each measure adds or removes points, read on its own curve;
 * the curves come from measure/fit.py.
 */
export function likeness(line, model) {
  let z = model.bias;
  for (const [name, { at, points }] of Object.entries(model.curves)) {
    const v = line.m[name];
    let i = 1;
    while (i < at.length - 1 && v > at[i]) i++;
    const k = Math.max(0, Math.min(1, (v - at[i - 1]) / (at[i] - at[i - 1])));
    z += points[i - 1] + k * (points[i] - points[i - 1]);
  }
  return 1 / (1 + Math.exp(-z));
}

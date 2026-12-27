// Small image operations on plain typed arrays. No dependency, same code in the browser and in Node.

/** Median of the window reaching r pixels around, for integers from 0 to 1023 (moving histogram, every other row if large). */
export function median(src, w, h, r) {
  const out = new Uint16Array(w * h);
  const bins = new Int32Array(1024), dy = r > 4 ? 2 : 1, next = dy * w;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
    bins.fill(0);
    let count = 0, m = 0, below = 0; // `below`: how many window values are smaller than m
    for (let x = 0; x <= Math.min(r, w - 1); x++) {
      for (let yy = y0; yy <= y1; yy += dy) { bins[src[yy * w + x]]++; count++; }
    }
    for (let x = 0; x < w; x++) {
      if (x > 0) {
        const gone = x - r - 1, come = x + r;
        if (gone >= 0) {
          for (let i = y0 * w + gone, e = y1 * w + gone; i <= e; i += next) {
            const v = src[i]; bins[v]--; count--; if (v < m) below--;
          }
        }
        if (come < w) {
          for (let i = y0 * w + come, e = y1 * w + come; i <= e; i += next) {
            const v = src[i]; bins[v]++; count++; if (v < m) below++;
          }
        }
      }
      const half = count >> 1;
      while (below > half) { m--; below -= bins[m]; }
      while (below + bins[m] <= half) { below += bins[m]; m++; }
      out[y * w + x] = m;
    }
  }
  return out;
}

/** Marks everything within r pixels (square) of a marked pixel. */
export function grow(mask, w, h, r) {
  if (r <= 0) return mask;
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let last = -1e9;
    const row = y * w;
    for (let x = 0; x < w; x++) { if (mask[row + x]) last = x; if (x - last <= r) tmp[row + x] = 1; }
    last = 1e9;
    for (let x = w - 1; x >= 0; x--) { if (mask[row + x]) last = x; if (last - x <= r) tmp[row + x] = 1; }
  }
  const seen = new Int32Array(w).fill(-1e9);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) { if (tmp[row + x]) seen[x] = y; if (y - seen[x] <= r) out[row + x] = 1; }
  }
  seen.fill(1e9);
  for (let y = h - 1; y >= 0; y--) {
    const row = y * w;
    for (let x = 0; x < w; x++) { if (tmp[row + x]) seen[x] = y; if (seen[x] - y <= r) out[row + x] = 1; }
  }
  return out;
}

/** Average of k x k blocks. */
export function shrink(src, w, h, k) {
  const W = Math.floor(w / k), H = Math.floor(h / k), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let j = 0; j < k; j++) { const o = (y * k + j) * w + x * k; for (let i = 0; i < k; i++) s += src[o + i]; }
      out[y * W + x] = s / (k * k);
    }
  }
  return { data: out, w: W, h: H };
}

/**
 * Connected groups of the pixels whose value, times `sign`, is between lo and hi (and not marked in `skip`), with their
 * box, ink, number of runs and strength.
 */
export function groups(w, h, map, sign, lo, hi = Infinity, skip = null) {
  let cap = 4096, n = 0;
  let sx = new Int32Array(cap), ex = new Int32Array(cap), ry = new Int32Array(cap), parent = new Int32Array(cap);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const low = sign > 0 ? lo : -hi, high = sign > 0 ? hi : -lo;
  let p0 = 0, p1 = 0; // runs of the previous row
  for (let y = 0; y < h; y++) {
    const start = n, row = y * w, end = row + w;
    let i = row, q = p0;
    while (i < end) {
      let v = map[i];
      if (!(v >= low && v <= high) || (skip !== null && skip[i])) { i++; continue; }
      const a = i - row;
      do { i++; if (i >= end) break; v = map[i]; } while (v >= low && v <= high && (skip === null || !skip[i]));
      const b = i - row - 1;
      if (n === cap) {
        cap *= 2;
        const g = (t) => { const u = new Int32Array(cap); u.set(t); return u; };
        sx = g(sx); ex = g(ex); ry = g(ry); parent = g(parent);
      }
      sx[n] = a; ex[n] = b; ry[n] = y; parent[n] = n;
      while (q < p1 && ex[q] < a - 1) q++;
      for (let k = q; k < p1 && sx[k] <= b + 1; k++) {
        const r1 = find(n), r2 = find(k);
        if (r1 !== r2) { if (r1 < r2) parent[r2] = r1; else parent[r1] = r2; }
      }
      n++;
    }
    p0 = start; p1 = n;
  }
  const id = new Int32Array(n).fill(-1), list = [];
  for (let k = 0; k < n; k++) {
    const r = find(k);
    if (id[r] < 0) { id[r] = list.length; list.push({ x0: 1e9, y0: 1e9, x1: -1, y1: -1, ink: 0, runs: 0, s: 0, s2: 0 }); }
    const c = list[id[r]];
    if (sx[k] < c.x0) c.x0 = sx[k];
    if (ex[k] > c.x1) c.x1 = ex[k];
    if (ry[k] < c.y0) c.y0 = ry[k];
    if (ry[k] > c.y1) c.y1 = ry[k];
    c.runs++;
    c.ink += ex[k] - sx[k] + 1;
    for (let i = ry[k] * w + sx[k], e = ry[k] * w + ex[k]; i <= e; i++) { const v = sign * map[i]; c.s += v; c.s2 += v * v; }
  }
  return list;
}

// PNG reader. Needed because browsers erase the colour of fully transparent pixels, which is one of the hiding places.
// Returns the pixels exactly as stored: { width, height, data: RGBA }, or null if the file is damaged or of another kind.

const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

export const isPng = (b) => b.length > 24 && u32(b, 0) === 0x89504e47 && u32(b, 4) === 0x0d0a1a0a;

/** The first `most` bytes of a compressed block. It is fed and read piece by piece: a small file can unpack to gigabytes. */
export async function inflate(bytes, most) {
  const { readable, writable } = new DecompressionStream('deflate'), reader = readable.getReader(), writer = writable.getWriter();
  const feed = async () => {
    for (let i = 0; i < bytes.length; i += 16384) await writer.write(bytes.subarray(i, i + 16384));
    await writer.close();
  };
  feed().catch(() => {}); // the reader reports a damaged block
  let out = new Uint8Array(Math.min(most, bytes.length * 4 + 1024)), at = 0;
  while (at < most) {
    const { done, value } = await reader.read();
    if (done) break;
    const n = Math.min(value.length, most - at);
    if (at + n > out.length) {
      const longer = new Uint8Array(Math.min(most, Math.max(at + n, out.length * 2)));
      longer.set(out);
      out = longer;
    }
    out.set(value.subarray(0, n), at);
    at += n;
  }
  reader.cancel().catch(() => {});
  return out.subarray(0, at);
}

// An interlaced file holds seven small pictures: first column and row, then distance between columns and rows.
const SEVEN = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

export async function readPng(b, limit = 60e6) {
  if (!isPng(b)) return null;
  const width = u32(b, 16), height = u32(b, 20), depth = b[24], type = b[25];
  if (b[28] > 1 || !width || !height || width * height > limit) return null;
  let palette = null, clear = null;
  const parts = [];
  for (let o = 8; o + 12 <= b.length;) {
    const len = u32(b, o), name = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
    const body = b.subarray(o + 8, o + 8 + len);
    if (name === 'PLTE') palette = body;
    else if (name === 'tRNS') clear = body;
    else if (name === 'IDAT') parts.push(body);
    else if (name === 'IEND') break;
    o += 12 + len;
  }
  const packed = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { packed.set(p, at); at += p.length; }

  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!channels || (type === 3 && !palette)) return null;
  const bits = channels * depth, step = Math.max(1, bits >> 3);
  const parted = (b[28] ? SEVEN : [[0, 0, 1, 1]]).map(([x0, y0, dx, dy]) => {
    const w = Math.max(0, Math.ceil((width - x0) / dx)), h = Math.max(0, Math.ceil((height - y0) / dy));
    return { x0, y0, dx, dy, w, h: w ? h : 0, stride: Math.ceil((w * bits) / 8) };
  });
  const size = parted.reduce((n, p) => n + (p.stride + 1) * p.h, 0);
  let raw;
  try { raw = await inflate(packed, size); } catch { return null; }
  if (raw.length < size) return null;

  const data = new Uint8ClampedArray(width * height * 4), top = (1 << depth) - 1;
  const sample = (row, i) => {
    if (depth === 8) return raw[row + i];
    if (depth === 16) return raw[row + i * 2];
    const bit = i * depth;
    return (raw[row + (bit >> 3)] >> (8 - depth - (bit & 7))) & top;
  };
  const wide = (v) => (depth < 8 ? Math.round((v * 255) / top) : v);
  // tRNS gives one colour as transparent for grey and RGB files
  const key = clear && type !== 3 ? Array.from({ length: channels }, (_, i) => (depth === 16 ? clear[i * 2] : clear[i * 2 + 1])) : null;
  let row = 1;
  for (const { x0, y0, dx, dy, w, h, stride } of parted) for (let y = 0; y < h; y++, row += stride + 1) {
    const f = raw[row - 1], up = row - stride - 1;
    for (let x = 0; x < stride; x++) {
      const a = x >= step ? raw[row + x - step] : 0, u = y ? raw[up + x] : 0, c = x >= step && y ? raw[up + x - step] : 0;
      let v = 0;
      if (f === 1) v = a;
      else if (f === 2) v = u;
      else if (f === 3) v = (a + u) >> 1;
      else if (f === 4) {
        const p = a + u - c, pa = Math.abs(p - a), pu = Math.abs(p - u), pc = Math.abs(p - c);
        v = pa <= pu && pa <= pc ? a : pu <= pc ? u : c;
      }
      raw[row + x] = (raw[row + x] + v) & 255;
    }
    for (let x = 0; x < w; x++) {
      const o = ((y0 + y * dy) * width + x0 + x * dx) * 4, i = x * channels;
      let r, g, bl, al = 255;
      if (type === 3) {
        const p = sample(row, i);
        r = palette[p * 3]; g = palette[p * 3 + 1]; bl = palette[p * 3 + 2];
        if (clear && p < clear.length) al = clear[p];
      } else if (channels <= 2) {
        const v = sample(row, i);
        if (key && v === key[0]) al = 0;
        r = g = bl = wide(v);
        if (channels === 2) al = wide(sample(row, i + 1));
      } else {
        r = sample(row, i); g = sample(row, i + 1); bl = sample(row, i + 2);
        if (key && r === key[0] && g === key[1] && bl === key[2]) al = 0;
        if (channels === 4) al = sample(row, i + 3);
      }
      data[o] = r; data[o + 1] = g; data[o + 2] = bl; data[o + 3] = al;
    }
  }
  return { width, height, data };
}

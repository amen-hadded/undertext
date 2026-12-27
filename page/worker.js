// The work is done here, away from the page, so that the lamp stays smooth. Nothing is sent anywhere.

import { inspect } from '../engine/inspect.js';
import { clean } from '../engine/clean.js';
import { isPng, readPng } from '../engine/png.js';
import { readNotes } from '../engine/notes.js';

const MOST = 40e6; // pixels
const KNOWN = ['large', 'small', 'blurred', 'unreadable'];

function measure({ width, height }) {
  if (width * height > MOST) throw new Error('large');
  if (width < 16 || height < 16) throw new Error('small');
}

/** A canvas can fail without a word: some phones leave a very large one empty, some private browsers blur what a page reads back. */
function canvas(width, height) {
  const c = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true }), ink = [40, 80, 122, 255];
  c.fillStyle = '#28507a';
  c.fillRect(width - 8, height - 8, 8, 8);
  const { data } = c.getImageData(width - 8, height - 8, 8, 8);
  let right = 0;
  for (let i = 0; i < data.length; i += 4) right += ink.every((v, k) => Math.abs(data[i + k] - v) < 3);
  if (right < 48) throw new Error(width * height > 16e6 ? 'large' : 'blurred');
  c.clearRect(0, 0, width, height);
  return c;
}

/** A 2D canvas forgets the colour of transparent pixels. WebGL gives it back as it was stored. */
function underneath(bitmap) {
  const { width, height } = bitmap, gl = new OffscreenCanvas(1, 1).getContext('webgl');
  if (!gl || Math.max(width, height) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return null;
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
  const data = new Uint8Array(width * height * 4), ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  if (ready) gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
  const fine = ready && !gl.getError();
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return fine ? new Uint8ClampedArray(data.buffer) : null;
}

/** PNG goes through our own reader. The browser opens the rest. */
async function decode(bytes, type) {
  if (isPng(bytes)) {
    const head = new DataView(bytes.buffer, bytes.byteOffset);
    measure({ width: head.getUint32(16), height: head.getUint32(20) }); // before unpacking anything
    const image = await readPng(bytes);
    if (image) {
      if (image.width * image.height > 16e6) canvas(image.width, image.height); // the lamp will need one of that size
      return image;
    }
  }
  const bitmap = await createImageBitmap(new Blob([bytes], { type }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const { width, height } = bitmap;
  measure(bitmap);
  const c = canvas(width, height);
  c.drawImage(bitmap, 0, 0);
  const { data } = c.getImageData(0, 0, width, height);
  let clear = false;
  for (let i = 3; i < data.length && !clear; i += 4) clear = data[i] < 255;
  const stored = clear && underneath(bitmap);
  return { width, height, data: stored || data, partly: clear && !stored };
}

self.onmessage = async ({ data: { id, bytes, type } }) => {
  const say = (what, move = []) => self.postMessage({ id, ...what }, move);
  try {
    let image;
    try { image = await decode(bytes, type); } catch (e) { throw new Error(KNOWN.includes(e.message) ? e.message : 'unreadable'); }
    say({ image: { width: image.width, height: image.height, data: image.data.slice() } });
    const notes = await readNotes(bytes).catch(() => []);
    const start = performance.now(), { lines, ink } = inspect(image, { step: (name) => say({ step: name }) }), ms = performance.now() - start;
    say({ found: { lines, ink, notes, ms, partly: !!image.partly } });
    if (lines.length || notes.some((n) => n.sentence)) { // the cleaned copy is a new file: it carries no note
      say({ step: 'clean' });
      const tidy = clean(image, lines);
      say({ tidy: { width: tidy.width, height: tidy.height, data: tidy.data, left: inspect(tidy).lines.length } });
    }
    say({ done: true });
  } catch (e) {
    say({ error: KNOWN.includes(e.message) ? e.message : 'unknown', detail: String(e.stack || e) });
  }
};

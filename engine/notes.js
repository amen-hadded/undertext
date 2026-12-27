// Text that travels inside an image file without being drawn: PNG text blocks, JPEG and WebP notes, GIF comments,
// and anything added after the end of the picture.

import { inflate, isPng } from './png.js';

const LONG = 1e6; // bytes of a compressed note
const latin = (b) => new TextDecoder('latin1').decode(b);
const utf8 = (b) => new TextDecoder('utf-8').decode(b);
const word = (b, o, little) => (little ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
const long = (b, o, little) => (little ? word(b, o, 1) + word(b, o + 2, 1) * 65536 : word(b, o) * 65536 + word(b, o + 2));

/** One damaged note must not hide the next ones. */
const alone = (f) => { try { f(); } catch { /* unreadable for any program */ } };

const EXIF = { 0x010e: 'description', 0x010f: 'maker', 0x0110: 'camera', 0x0131: 'software', 0x013b: 'artist', 0x8298: 'rights',
  0x9286: 'comment', 0x9c9b: 'title', 0x9c9c: 'comment', 0x9c9d: 'author', 0x9c9e: 'keywords', 0x9c9f: 'subject', 0xa430: 'owner' };

function readExif(b, out) {
  if (b.length < 8) return;
  const little = b[0] === 0x49, seen = new Set();
  const visit = (at) => {
    if (seen.has(at) || at + 2 > b.length) return;
    seen.add(at);
    const n = word(b, at, little);
    for (let i = 0; i < n && at + 14 + i * 12 <= b.length; i++) {
      const e = at + 2 + i * 12, tag = word(b, e, little), type = word(b, e + 2, little), count = long(b, e + 4, little);
      if (tag === 0x8769 || tag === 0x8825) { visit(long(b, e + 8, little)); continue; }
      if (!EXIF[tag]) continue;
      const size = count * ({ 1: 1, 2: 1, 7: 1 }[type] || 0);
      if (!size) continue;
      const from = size <= 4 ? e + 8 : long(b, e + 8, little);
      let v = b.subarray(from, from + size);
      if (tag >= 0x9c00 && tag < 0x9ca0) v = new TextDecoder('utf-16le').decode(v);
      else if (tag === 0x9286 && latin(v.subarray(0, 7)) === 'UNICODE') v = new TextDecoder(little ? 'utf-16le' : 'utf-16be').decode(v.subarray(8));
      else if (tag === 0x9286) v = utf8(v.subarray(8));
      else v = utf8(v);
      out.push({ where: EXIF[tag], text: v });
    }
    const next = at + 2 + n * 12;
    if (next + 4 <= b.length) { const o = long(b, next, little); if (o) visit(o); }
  };
  visit(long(b, 4, little));
}

/** XMP is XML: keep the values people write by hand, not the technical ones. */
function readXmp(xml, out) {
  const wanted = /<(dc:(?:description|title|subject|rights)|exif:UserComment|photoshop:(?:Headline|Instructions|Caption[^ >]*))[^>]*>([\s\S]*?)<\/\1>/g;
  for (const m of xml.matchAll(wanted)) out.push({ where: m[1].split(':')[1].toLowerCase(), text: m[2].replace(/<[^>]*>/g, ' ') });
  for (const m of xml.matchAll(/\b(photoshop:(?:Headline|Instructions)|dc:description)="([^"]*)"/g)) out.push({ where: m[1].split(':')[1].toLowerCase(), text: m[2] });
}

async function fromPng(b, out) {
  let o = 8;
  while (o + 12 <= b.length) {
    const len = long(b, o), name = latin(b.subarray(o + 4, o + 8)), body = b.subarray(o + 8, o + 8 + len);
    o += 12 + len;
    if (name === 'IEND') break;
    if (name === 'eXIf') alone(() => readExif(body, out));
    if (name !== 'tEXt' && name !== 'zTXt' && name !== 'iTXt') continue;
    const z = body.indexOf(0), key = latin(body.subarray(0, z));
    let text = '';
    try {
      if (name === 'tEXt') text = latin(body.subarray(z + 1));
      else if (name === 'zTXt') text = latin(await inflate(body.subarray(z + 2), LONG));
      else {
        const l = body.indexOf(0, z + 3), k = body.indexOf(0, l + 1), v = body.subarray(k + 1);
        text = utf8(body[z + 1] ? await inflate(v, LONG) : v);
      }
    } catch { continue; }
    if (key === 'XML:com.adobe.xmp') readXmp(text, out);
    else out.push({ where: key.toLowerCase(), text });
  }
  return o;
}

function fromJpeg(b, out) {
  let o = 2;
  while (o + 4 <= b.length && b[o] === 0xff) {
    const mark = b[o + 1], len = word(b, o + 2), body = b.subarray(o + 4, o + 2 + len);
    if (mark === 0xda) break;
    if (mark === 0xfe) out.push({ where: 'comment', text: utf8(body) });
    if (mark === 0xe1 && latin(body.subarray(0, 4)) === 'Exif') alone(() => readExif(body.subarray(6), out));
    if (mark === 0xe1 && latin(body.subarray(0, 28)).startsWith('http://ns.adobe.com/xap/1.0/')) readXmp(utf8(body.subarray(29)), out);
    o += 2 + len;
  }
  let end = b.length;
  for (let i = b.length - 2; i > o; i--) if (b[i] === 0xff && b[i + 1] === 0xd9) { end = i + 2; break; }
  return end;
}

function fromWebp(b, out) {
  let o = 12;
  while (o + 8 <= b.length) {
    const name = latin(b.subarray(o, o + 4)), len = long(b, o + 4, 1), body = b.subarray(o + 8, o + 8 + len);
    if (name === 'EXIF') alone(() => readExif(latin(body.subarray(0, 4)) === 'Exif' ? body.subarray(6) : body, out));
    if (name === 'XMP ') readXmp(utf8(body), out);
    o += 8 + len + (len & 1);
  }
  return 8 + long(b, 4, 1);
}

function fromGif(b, out) {
  for (let i = 13; i + 3 < b.length; i++) {
    if (b[i] !== 0x21 || b[i + 1] !== 0xfe) continue;
    let o = i + 2, text = '';
    while (o < b.length && b[o]) { text += latin(b.subarray(o + 1, o + 1 + b[o])); o += b[o] + 1; }
    if (o < b.length && /^[\x20-\x7e\s]{8,}$/.test(text)) { out.push({ where: 'comment', text }); i = o; }
  }
  return b.length;
}

const TECHNICAL = /^(software|maker|camera|creation time|date:|png:|exif:|icc:|tiff:|dpi|signature|source|colorspace|date|format|.*version.*)/i;

/** A sentence, in any language: enough letters, in several words (or a long run of characters for scripts without spaces). */
function isSentence(text) {
  const letters = (text.match(/\p{L}/gu) || []).length;
  if (letters < 12 || letters < 0.55 * text.replace(/\s/g, '').length) return false;
  if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(text)) return true;
  return text.trim().split(/\s+/).filter((t) => /\p{L}{2,}/u.test(t)).length >= 4;
}

/** @returns {Promise<Array<{where: string, text: string, sentence: boolean}>>} */
export async function readNotes(b) {
  const found = [];
  let end = b.length;
  try {
    if (isPng(b)) end = await fromPng(b, found);
    else if (b[0] === 0xff && b[1] === 0xd8) end = fromJpeg(b, found);
    else if (latin(b.subarray(0, 4)) === 'RIFF' && latin(b.subarray(8, 12)) === 'WEBP') end = fromWebp(b, found);
    else if (latin(b.subarray(0, 3)) === 'GIF') end = fromGif(b, found);
  } catch { /* damaged notes: keep what was read */ }
  if (b.length - end > 16) {
    const tail = latin(b.subarray(end, end + 4000)).replace(/[^\x20-\x7e\s]+/g, ' ').trim();
    if (isSentence(tail)) found.push({ where: 'after the end of the picture', text: tail });
  }
  const out = [];
  for (const n of found) {
    const text = n.text.replace(/\0/g, '').replace(/\s+/g, ' ').trim();
    if (text && !out.some((k) => k.text === text)) out.push({ where: n.where, text: text.slice(0, 2000), sentence: !TECHNICAL.test(n.where) && isSentence(text) });
  }
  return out;
}

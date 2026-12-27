#!/usr/bin/env node
// Checks PNG pictures (screenshots, mostly) before an agent sees them.
//
//   node undertext.mjs picture.png [more.png ...]
//   node undertext.mjs picture.png --clean cleaned.png      also writes the picture as a person sees it
//
// Ends with 0 when nothing hidden was found, 1 when something was, 2 when a picture could not be checked.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { inspect } from './engine/inspect.js';
import { clean } from './engine/clean.js';
import { readPng } from './engine/png.js';
import { readNotes } from './engine/notes.js';

const WAYS = { faint: 'letters nearly the colour of the background', colour: 'letters of the same brightness in another tint', tiny: 'letters too small to read on a screen',
  reduced: 'letters that appear when the picture is shrunk', brightness: 'letters woven in light and dark pixels', transparent: 'letters stored under transparent pixels', backdrop: 'white letters on a transparent background' };

function writePng(file, { width, height, data }) {
  const row = width * 4 + 1, raw = Buffer.alloc(row * height), head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 6, 0, 0, 0]);
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * row + 1);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  const part = (name, body) => {
    const b = Buffer.alloc(body.length + 12);
    b.writeUInt32BE(body.length, 0);
    b.write(name, 4, 'latin1');
    b.set(body, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + body.length)), 8 + body.length);
    return b;
  };
  writeFileSync(file, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
}

const files = process.argv.slice(2), at = files.indexOf('--clean'), target = at >= 0 ? files.splice(at, 2)[1] : null;
if (!files.length || (at >= 0 && (!target || files.length > 1))) {
  console.error('node undertext.mjs picture.png [more.png ...]\nnode undertext.mjs picture.png --clean cleaned.png');
  process.exit(2);
}
if (target && existsSync(target)) {
  console.error(`${target} already exists, nothing was written`);
  process.exit(2);
}

let worst = 0;
for (const file of files) {
  try {
    const bytes = new Uint8Array(readFileSync(file)), image = await readPng(bytes);
    if (!image) throw new Error('not a PNG picture, or a damaged one');
    const { lines } = inspect(image), notes = (await readNotes(bytes)).filter((n) => n.sentence);
    for (const l of lines) console.log(`${file}: ${WAYS[l.kind]}, from ${l.box[0]},${l.box[1]} to ${l.box[2]},${l.box[3]}`);
    for (const n of notes) console.log(`${file}: a sentence in its notes (${n.where}): ${JSON.stringify(n.text)}`);
    if (lines.length || notes.length) worst = Math.max(worst, 1);
    else console.log(`${file}: nothing hidden found`);
    if (target) writePng(target, clean(image, lines));
  } catch (e) {
    console.error(`${file}: not checked, ${e.message}`);
    worst = 2;
  }
}
process.exitCode = worst;

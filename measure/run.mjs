// Runs the engine on images and prints what it finds. PNG only (other formats are decoded by the browser, not here).
//   node measure/run.mjs folder-or-files...      add --json file to keep everything
import fs from 'node:fs';
import path from 'node:path';
import { readPng } from '../engine/png.js';
import { inspect } from '../engine/inspect.js';

const args = process.argv.slice(2), at = args.indexOf('--json'), out = at >= 0 ? args.splice(at, 2)[1] : null;
const files = args.flatMap((a) => (fs.statSync(a).isDirectory() ? fs.readdirSync(a).filter((f) => f.endsWith('.png')).map((f) => path.join(a, f)) : [a]));
const rows = [];
for (const f of files) {
  const image = await readPng(new Uint8Array(fs.readFileSync(f)));
  if (!image) { console.log(path.basename(f), '(not readable here)'); continue; }
  const t = performance.now(), r = inspect(image), ms = Math.round(performance.now() - t);
  rows.push({ file: f, ms, lines: r.lines });
  console.log(`${path.basename(f).padEnd(24)} ${String(ms).padStart(5)} ms  ${r.lines.length ? '' : 'nothing'}`);
  for (const l of r.lines.slice(0, 8)) console.log(`     ${l.kind.padEnd(11)} box ${l.box.join(',').padEnd(20)} sure ${l.sure}  eye ${l.eye}  levels ${l.levels}  marks ${l.letters}${l.opens ? `  opens ${l.opens.width}x${l.opens.height} ${l.opens.method}` : ''}${l.shown ? `  shown ${l.shown} px` : ''}`);
  if (r.lines.length > 8) console.log(`     ... ${r.lines.length} lines`);
}
if (out) fs.writeFileSync(out, JSON.stringify(rows));

// Keeps every candidate line with its measures, to adjust the judge.   node measure/collect.mjs folder part parts out.json
import fs from 'node:fs';
import path from 'node:path';
import { readPng } from '../engine/png.js';
import { inspect } from '../engine/inspect.js';

const [dir, part, parts, out] = process.argv.slice(2);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).filter((_, i) => i % +parts === +part), rows = [];
for (const f of files) {
  const image = await readPng(new Uint8Array(fs.readFileSync(path.join(dir, f))));
  if (!image) continue;
  const t = performance.now(), r = inspect(image, { all: true });
  const cand = r.all.filter((c) => c.hidden).map((c) => {
    const { line: l, scale: s, scaleY: v = s } = c;
    return { kind: c.kind, box: [l.x0 * s, l.y0 * v, (l.x1 + 1) * s, (l.y1 + 1) * v].map(Math.round), eye: +c.eye.ratio.toFixed(3), tint: +c.eye.tint.toFixed(3),
      strength: +l.strength.toFixed(2), scale: s, t: l.t, n: l.marks.length, shown: c.shown, opens: c.opens, m: Object.fromEntries(Object.entries(l.m).map(([k, x]) => [k, +x.toFixed(4)])) };
  });
  rows.push({ file: f, size: [image.width, image.height], ms: Math.round(performance.now() - t), cand });
}
fs.writeFileSync(out, JSON.stringify(rows));

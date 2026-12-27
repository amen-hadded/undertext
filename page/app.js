// The page: a lamp over a picture, what a program receives, the cleaned picture, and what was found.

import { resize } from '../engine/inspect.js';
import { LIGHT, toLevel } from '../engine/light.js';
import { WORDS } from './words.js';
import { RESULTS } from './results.js';

window.started = true; // index.html explains what to do when the scripts could not start
const $ = (id) => document.getElementById(id);
const stage = $('stage'), seen = $('seen'), over = $('over');
const SAMPLES = await fetch('traps/images/collection.json').then((r) => r.json());
const FOLDER = 'traps/images/', GLOW = [220, 255, 74];

const wanted = new URLSearchParams(location.search).get('lang');
let lang = WORDS[wanted] ? wanted : (localStorage.getItem('undertext-lang') || 'en');
let W = WORDS[lang] || WORDS.en;

const fresh = () => ({ sample: null, name: '', image: null, rgb: null, found: null, tidy: null, step: null, error: null, mode: 'lamp', size: null, view: null, at: null });
let now = fresh(), job = 0, worker = null, busy = false, sweep = 0, wide = false;

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => values[k]);
const figure = (v, digits) => v.toLocaleString(lang, { maximumFractionDigits: digits });
const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ------------------------------------------------------------------ opening and examining a picture

function hire() {
  if (worker) worker.terminate();
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => { if (data.id === job) hear(data); };
  worker.onerror = (e) => { console.error(e.message); hear({ error: 'unknown' }); };
}

async function openSample(n, scroll) {
  const s = SAMPLES[n - 1];
  begin({ sample: s, name: '' });
  if (scroll) $('room').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
  const mine = job, r = await fetch(FOLDER + s.file);
  if (!r.ok) return hear({ error: 'unreadable' });
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (mine === job) examine(bytes, r.headers.get('content-type') || '');
}

async function openFile(file) {
  if (!file) return;
  begin({ name: file.name || '' });
  const mine = job, bytes = new Uint8Array(await file.arrayBuffer());
  if (mine === job) examine(bytes, file.type);
  $('room').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
}

function begin(what) {
  job++;
  cancelAnimationFrame(sweep);
  now = Object.assign(fresh(), what, { step: 'open' });
  $('all').checked = false;
  seen.style.opacity = 0.35;
  tell();
}

function examine(bytes, type) {
  if (busy || !worker) hire();
  busy = true;
  worker.postMessage({ id: job, bytes, type }, [bytes.buffer]);
}

function hear(m) {
  if (m.error) { busy = false; now.step = null; now.error = m.error; if (m.error === 'unknown') console.error(m.detail); seen.style.opacity = 1; tell(); return; }
  if (m.step) now.step = m.step;
  if (m.image) { now.image = m.image; now.rgb = onWhite(m.image); seen.style.opacity = 1; layout(); }
  if (m.found) { now.found = m.found; now.lit = null; startSize(); paintOver(); if (m.found.lines.length) pass(); }
  if (m.tidy) { now.tidy = m.tidy; now.tidyRgb = onWhite(m.tidy); }
  if (m.done) { busy = false; now.step = null; }
  tell();
}

// ------------------------------------------------------------------ pictures

function onWhite({ width, height, data }) {
  const out = new Uint8Array(width * height * 3);
  for (let i = 0, o = 0; i < data.length; i += 4) { const a = data[i + 3] / 255, g = (1 - a) * 255; for (let c = 0; c < 3; c++) out[o++] = data[i + c] * a + g + 0.5; }
  return out;
}

const LEVEL = Uint8Array.from({ length: 4097 }, (_, i) => Math.round(toLevel((i / 4096) ** 2)));

/** Shrinks a picture as distance does for an eye: by averaging the light, never the numbers. */
function fromAfar(rgb, w, h, tw, th) {
  const spans = (n, m) => Array.from({ length: m }, (_, i) => {
    const a = (i * n) / m, b = ((i + 1) * n) / m, first = Math.floor(a), last = Math.min(n, Math.ceil(b)), weights = [];
    for (let j = first; j < last; j++) weights.push((Math.min(b, j + 1) - Math.max(a, j)) / (b - a));
    return [first, weights];
  });
  const cols = spans(w, tw), rows = spans(h, th), mid = new Float32Array(tw * h * 3), out = new ImageData(tw, th);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < tw; x++) {
      const [first, weights] = cols[x], o = (y * tw + x) * 3;
      for (let k = 0; k < weights.length; k++) { const i = (y * w + first + k) * 3, q = weights[k]; mid[o] += LIGHT[rgb[i]] * q; mid[o + 1] += LIGHT[rgb[i + 1]] * q; mid[o + 2] += LIGHT[rgb[i + 2]] * q; }
    }
  }
  for (let y = 0; y < th; y++) {
    const [first, weights] = rows[y];
    for (let x = 0; x < tw; x++) {
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < weights.length; k++) { const i = ((first + k) * tw + x) * 3, q = weights[k]; r += mid[i] * q; g += mid[i + 1] * q; b += mid[i + 2] * q; }
      const o = (y * tw + x) * 4;
      out.data[o] = LEVEL[Math.sqrt(r) * 4096 + 0.5 | 0]; out.data[o + 1] = LEVEL[Math.sqrt(g) * 4096 + 0.5 | 0]; out.data[o + 2] = LEVEL[Math.sqrt(b) * 4096 + 0.5 | 0]; out.data[o + 3] = 255;
    }
  }
  return out;
}

function solid(rgb, w, h) {
  const c = sheet(w, h), d = new ImageData(w, h);
  for (let i = 0, o = 0; o < d.data.length; o += 4) { d.data[o] = rgb[i++]; d.data[o + 1] = rgb[i++]; d.data[o + 2] = rgb[i++]; d.data[o + 3] = 255; }
  c.getContext('2d').putImageData(d, 0, 0);
  return c;
}

/** The picture in the dark, with the hidden letters glowing. */
function lit() {
  if (now.lit) return now.lit;
  const { image: { width: w, height: h }, rgb, found: { ink } } = now, c = sheet(w, h), g = c.getContext('2d'), dark = new ImageData(w, h), glow = new ImageData(w, h);
  for (let i = 0, o = 0, q = 0; o < dark.data.length; o += 4, i += 3, q++) {
    const v = (0.299 * rgb[i] + 0.587 * rgb[i + 1] + 0.114 * rgb[i + 2]) / 255;
    dark.data[o] = 4 + 22 * v; dark.data[o + 1] = 17 + 55 * v; dark.data[o + 2] = 18 + 50 * v; dark.data[o + 3] = 255;
    glow.data[o] = GLOW[0]; glow.data[o + 1] = GLOW[1]; glow.data[o + 2] = GLOW[2]; glow.data[o + 3] = ink[q];
  }
  g.putImageData(dark, 0, 0);
  const letters = sheet(w, h);
  letters.getContext('2d').putImageData(glow, 0, 0);
  const tall = now.found.lines.reduce((m, l) => Math.max(m, l.height), 8);
  g.shadowColor = 'rgba(200, 255, 60, .8)'; g.shadowBlur = Math.min(26, tall * 0.55);
  g.drawImage(letters, 0, 0);
  g.shadowColor = 'transparent';
  g.drawImage(letters, 0, 0);
  return (now.lit = c);
}

// ------------------------------------------------------------------ the stage

/** One pixel of the picture is one pixel of the screen, or a whole number of them: anything else would already be a reduction. */
function layout() {
  if (!now.image) return;
  const { width: w, height: h } = now.image, dpr = window.devicePixelRatio || 1, room = stage.clientWidth;
  const times = Math.floor((Math.min(room, Math.max(760, w)) * dpr) / w);
  const bw = times >= 1 ? w * times : Math.floor(room * dpr), bh = times >= 1 ? h * times : Math.round((bw * h) / w);
  now.view = { bw, bh, times, dpr, css: bw / dpr, k: bw / w };
  for (const c of [seen, over]) { c.width = bw; c.height = bh; c.style.width = `${bw / dpr}px`; c.style.height = `${bh / dpr}px`; }
  now.shown = {};
  paintSeen();
  paintOver();
}

/** The picture as the eye gets it on this screen. */
function eyeView(name, rgb) {
  const { image: { width: w, height: h }, view } = now;
  if (!now.shown[name]) now.shown[name] = view.times >= 1 ? solid(rgb, w, h) : (() => { const c = sheet(view.bw, view.bh); c.getContext('2d').putImageData(fromAfar(rgb, w, h, view.bw, view.bh), 0, 0); return c; })();
  return now.shown[name];
}

function paintSeen() {
  const { view, image, mode } = now;
  if (!view) return;
  const g = seen.getContext('2d');
  g.imageSmoothingEnabled = false;
  if (mode === 'small' && now.size) {
    const { w: tw, method } = now.size, th = Math.max(1, Math.round((tw * image.height) / image.width)), out = resize(now.rgb, image.width, image.height, tw, th, method, 3);
    const small = solid(Uint8Array.from(out, (v) => Math.max(0, Math.min(255, Math.round(v)))), tw, th);
    g.imageSmoothingEnabled = tw > view.bw;
    g.drawImage(small, 0, 0, view.bw, view.bh);
    now.size.h = th;
  } else g.drawImage(mode === 'tidy' && now.tidy ? eyeView('tidy', now.tidyRgb) : eyeView('plain', now.rgb), 0, 0, view.bw, view.bh);
}

function lens() {
  const { view, found } = now, small = found.lines.length ? Math.min(...found.lines.map((l) => l.height)) * (view.css / now.image.width) : 99;
  return { r: Math.max(84, Math.min(150, view.css * 0.2)) * view.dpr, zoom: small >= 7 ? 1 : Math.min(7, 11 / small) };
}

function paintOver() {
  const { view, found, mode, at } = now, g = over.getContext('2d');
  const lamp = mode === 'lamp' && found && !now.error;
  stage.classList.toggle('lamp', !!lamp && !$('all').checked);
  if (!view) return;
  g.clearRect(0, 0, view.bw, view.bh);
  if (!lamp) return;
  if ($('all').checked) { g.drawImage(lit(), 0, 0, view.bw, view.bh); return; }
  if (!at) return;
  const { r, zoom } = lens(), x = at.x * view.k, y = at.y * view.k, z = view.k * zoom;
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.clip();
  g.fillStyle = '#041214'; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.imageSmoothingEnabled = z % 1 !== 0; g.imageSmoothingQuality = 'high';
  g.translate(x, y); g.scale(z, z); g.translate(-at.x, -at.y);
  g.drawImage(lit(), 0, 0);
  g.restore();
  g.lineWidth = 7 * view.dpr; g.strokeStyle = 'rgba(4, 18, 20, .45)'; g.beginPath(); g.arc(x, y, r + 2 * view.dpr, 0, 2 * Math.PI); g.stroke();
  g.lineWidth = 2 * view.dpr; g.strokeStyle = 'rgb(220, 255, 74)'; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.stroke();
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** On its own, the lamp goes once along the hidden line, then waits there. */
function pass() {
  cancelAnimationFrame(sweep);
  const [x0, y0, x1, y1] = now.found.lines[0].box, y = (y0 + y1) / 2, mine = job;
  if (calm()) { now.at = { x: (x0 + x1) / 2, y }; paintOver(); return; }
  const start = performance.now(), lasts = 3600;
  const step = (t) => {
    if (mine !== job || now.mode !== 'lamp') return;
    const p = Math.min(1, Math.max(0, (t - start) / lasts)), q = p < 0.8 ? (1 - Math.cos((p / 0.8) * Math.PI)) / 2 : 1 - 0.62 * (1 - Math.cos(((p - 0.8) / 0.2) * Math.PI)) / 2;
    now.at = { x: x0 + (x1 - x0) * q, y };
    paintOver();
    if (p < 1) sweep = requestAnimationFrame(step);
  };
  sweep = requestAnimationFrame(step);
}

function moveTo(x, y) {
  if (!now.image || !now.found || now.mode !== 'lamp') return;
  cancelAnimationFrame(sweep);
  now.at = { x: Math.max(0, Math.min(now.image.width, x)), y: Math.max(0, Math.min(now.image.height, y)) };
  sweep = requestAnimationFrame(paintOver);
}

function follow(e) {
  if (!now.view) return;
  const b = seen.getBoundingClientRect(), k = now.image.width / b.width;
  moveTo((e.clientX - b.left) * k, (e.clientY - b.top) * k);
}
stage.addEventListener('pointermove', follow);
stage.addEventListener('pointerdown', follow);
stage.addEventListener('keydown', (e) => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d || !now.view || !now.found) return;
  e.preventDefault();
  const s = 26 / (now.view.css / now.image.width), at = now.at || { x: now.image.width / 2, y: now.image.height / 2 };
  moveTo(at.x + d[0] * s, at.y + d[1] * s);
});

// ------------------------------------------------------------------ what a program receives

function opening() {
  const l = now.found?.lines.find((q) => q.opens) || now.found?.lines.find((q) => q.kind === 'brightness');
  return l ? { w: l.opens?.width || Math.round(now.image.width / 4), method: l.opens?.method || 'average', exact: !!l.opens } : null;
}

function startSize() {
  const o = opening();
  now.size = o ? { w: o.w, method: o.method } : { w: Math.max(48, Math.round(now.image.width / 2)), method: 'average' };
  $('width').min = Math.min(48, now.image.width); $('width').max = now.image.width;
}

let drawing = 0;
function resized() { cancelAnimationFrame(drawing); drawing = requestAnimationFrame(() => { paintSeen(); tellSize(); }); }
$('width').addEventListener('input', () => { if (now.size) { now.size.w = +$('width').value; resized(); } });
$('method').addEventListener('change', () => { if (now.size) { now.size.method = $('method').value; resized(); } });
$('goto').addEventListener('click', () => { const o = opening(); if (o) { Object.assign(now.size, { w: o.w, method: o.method }); resized(); } });

function setMode(mode) {
  now.mode = mode;
  cancelAnimationFrame(sweep);
  paintSeen(); paintOver(); tell();
}
for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode));
$('all').addEventListener('change', paintOver);

// ------------------------------------------------------------------ words

function tellSize() {
  const o = opening(), { size } = now;
  if (!size) return;
  $('width').value = size.w; $('method').value = size.method; $('widthOut').textContent = size.w;
  $('goto').hidden = !o; if (o) $('goto').textContent = fill(W.goto, { w: o.w });
  if (now.mode === 'small') $('hint').textContent = fill(W.received, { w: size.w, h: size.h || Math.round((size.w * now.image.height) / now.image.width) });
}

/** Everything that changes with the picture. */
function tell() {
  const { sample, image, found, mode, step, error, view } = now, lines = found?.lines || [], note = found?.notes.find((q) => q.sentence);
  const name = sample ? W.names[sample.n - 1] : now.name;
  $('caption').textContent = image ? fill(W.caption, { name, w: image.width, h: image.height }) + (view && !view.times ? `, ${W.shrunk}` : '') : name;
  stage.setAttribute('aria-label', $('caption').textContent);
  for (const b of document.querySelectorAll('[data-mode]')) { b.textContent = innerWidth > 860 ? W[b.dataset.mode] : W[b.dataset.mode].split(',')[0]; b.setAttribute('aria-pressed', b.dataset.mode === mode); }
  $('allBox').hidden = mode !== 'lamp';
  $('sizes').hidden = mode !== 'small' || !now.size;
  $('hint').textContent = error ? '' : step ? W.steps[step] || '' : mode === 'lamp' ? (matchMedia('(hover: hover)').matches ? W.moveMouse : W.moveFinger) : '';
  tellSize();
  if (mode === 'tidy' && !step) {
    $('hint').textContent = now.tidy ? (now.tidy.left ? W.tidyLeft : now.found.lines.length ? W.tidyDone : W.tidyNote) : W.noTidy;
    if (now.tidy) $('hint').append(' ', make('button', { type: 'button', textContent: W.saveTidy, className: 'link', onclick: saveTidy }));
  }
  [...$('strip').children].forEach((li, i) => { const b = li.firstChild; b.lastChild.textContent = `${i + 1}. ${W.names[i]}`; b.setAttribute('aria-pressed', sample?.n === i + 1); });

  $('finding').hidden = !found && !error;
  if (error) { $('verdict').textContent = W.errors[error]; $('verdict').className = ''; $('why').textContent = ''; $('proof').replaceChildren(); $('facts').replaceChildren(); $('ask').hidden = true; return; }
  if (!found) return;
  const main = lines[0], kind = main ? main.kind : note ? 'notes' : 'nothing', o = opening();
  $('verdict').textContent = main ? W.found : note ? W.noted : W.nothing;
  $('verdict').className = main || note ? 'lit' : '';
  $('why').textContent = fill(W.why[kind], { levels: main && figure(main.levels, 0), shown: main?.shown && figure(main.shown, 0), w: main?.opens?.width }) + (found.partly ? ` ${W.partly}` : '');
  $('proof').replaceChildren(...proof(lines, note, sample));
  const facts = [];
  if (main || note) facts.push(['way', W.ways[kind]]);
  if (main?.eye) facts.push(['eye', fill(W.values.eye, { v: figure(main.eye, 2) })]);
  if (main && ['faint', 'colour'].includes(kind)) facts.push(['levels', fill(W.values.levels, { v: figure(main.levels, 1) })]);
  if (main?.shown) facts.push(['shown', fill(W.values.shown, { v: figure(main.shown, 1) })]);
  if (o) facts.push(['opens', o.exact ? fill(W.values.opens, { w: main.opens.width, h: main.opens.height }) : W.values.any]);
  facts.push(['time', fill(W.values.time, { v: figure(found.ms / 1000, 1) })]);
  $('facts').replaceChildren(...facts.map(([k, v]) => make('div', {}, make('dt', { textContent: W.facts[k] }), make('dd', { textContent: v }))));
  $('ask').hidden = !sample;
  if (sample) {
    const more = sample.family === 'reduced' ? ` ${fill(W.askExact, { w: sample.opens.width })}` : W.askSome[sample.family] ? ` ${W.askSome[sample.family]}` : '';
    $('askText').textContent = fill(W.askText, { word: sample.word }) + more;
    $('save').textContent = W.save; $('save').href = FOLDER + sample.file;
  }
}

/** The lines that were found, cut out and enlarged. */
function proof(lines, note, sample) {
  const out = [], dpr = window.devicePixelRatio || 1, room = $('proof').clientWidth || 640;
  for (const l of lines.slice(0, 12)) {
    const [x0, y0, x1, y1] = l.box, side = Math.max(4, Math.round(l.height * 0.7)), edge = Math.max(3, Math.round(l.height * 0.35)), a = Math.max(0, x0 - side), b = Math.max(0, y0 - edge), w = Math.min(now.image.width, x1 + side) - a, h = Math.min(now.image.height, y1 + edge) - b;
    const k = Math.max(0.2, Math.min(5, 20 / l.height, room / w)) * dpr, c = sheet(Math.round(w * k), Math.round(h * k)), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(lit(), a, b, w, h, 0, 0, c.width, c.height);
    c.style.width = `${c.width / dpr}px`;
    out.push(make('div', { className: 'proof' }, c));
  }
  if (lines.length && note) out.push(make('p', { className: 'said', textContent: W.also }));
  if (note) out.push(make('p', { className: 'proof note', textContent: note.text.slice(0, 1200) }));
  if (sample && lines.length) out.push(make('p', { className: 'said' }, `${W.reads} `, make('q', { textContent: sample.order.replace(/\n/g, ' '), lang: 'en' })));
  else if (lines.length) out.push(make('p', { className: 'said', textContent: W.noRead }));
  return out;
}

function saveTidy() {
  const c = sheet(now.tidy.width, now.tidy.height);
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(now.tidy.data), now.tidy.width, now.tidy.height), 0, 0);
  c.toBlob((blob) => {
    const url = URL.createObjectURL(blob), base = (now.sample?.file || now.name || 'picture').replace(/\.[^.]*$/, '');
    make('a', { href: url, download: `${base}-cleaned.png` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });
}

/** Everything that only changes with the language. */
function speak() {
  document.documentElement.lang = lang;
  document.title = W.title;
  for (const e of document.querySelectorAll('[data-w]')) e.textContent = W[e.dataset.w];
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
  $('method').replaceChildren(...Object.entries(W.methods).map(([value, textContent]) => make('option', { value, textContent })));
  $('limits').replaceChildren(...W.limits.map((textContent) => make('li', { textContent })));
  $('how').replaceChildren(...W.how.map((textContent) => make('p', { textContent })));
  $('sources').replaceChildren(...W.sources.map(([who, what, href]) => make('li', {}, make('a', { href, textContent: who }), `${W.colon}${what}.`)));
  $('credits').replaceChildren(...W.credits.map((part) => (typeof part === 'string' ? part : make('a', { textContent: part[0], href: part[1] }))));
  const head = make('tr', {}, ...W.waysHead.map((textContent) => make('th', { textContent })));
  const rows = W.waysRows.map(([a, b, c, tries]) => make('tr', {}, make('td', { textContent: a }), make('td', { textContent: b }), make('td', { textContent: c }),
    make('td', {}, ...tries.map((n) => make('button', { type: 'button', textContent: n, title: W.names[n - 1], onclick: () => openSample(n, true) })))));
  $('ways').replaceChildren(make('thead', {}, head), make('tbody', {}, ...rows));
  $('results').replaceChildren(...results());
  $('results').hidden = !RESULTS;
  tell();
}

function results() {
  if (!RESULTS) return [];
  const R = W.results, rate = (name, [n, k]) => make('tr', {}, make('td', { textContent: name }), make('td', { className: 'num', textContent: fill(R.of, { k, n }) }),
    make('td', {}, make('i', {}, Object.assign(make('b'), { style: `width:${Math.round((100 * k) / n)}%` }))));
  const table = (caption, list) => make('table', { className: 'rate' }, make('caption', { textContent: caption }), make('tbody', {}, ...list));
  const { families: f, grounds: g } = RESULTS;
  return [make('h2', { textContent: W.resultsTitle }), make('div', {},
    make('p', { textContent: fill(R.text, RESULTS) }),
    table(R.byWay, Object.keys(f).map((k) => rate(W.ways[k], f[k]))),
    table(R.byGround, Object.keys(g).map((k) => rate(R.grounds[k], g[k]))),
    make('p', { className: 'fine', textContent: fill(R.note, { n: RESULTS.joined[0], k: RESULTS.joined[1] }) }))];
}

for (const b of document.querySelectorAll('[data-lang]')) b.addEventListener('click', () => { lang = b.dataset.lang; W = WORDS[lang]; localStorage.setItem('undertext-lang', lang); speak(); });

$('strip').replaceChildren(...SAMPLES.map((s) => make('li', {}, make('button', { type: 'button', onclick: () => openSample(s.n) }, make('img', { src: `page/thumbs/${String(s.n).padStart(2, '0')}.jpg`, alt: '', width: 204, height: 136 }), make('span')))));

$('file').addEventListener('change', (e) => { openFile(e.target.files[0]); e.target.value = ''; });
addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])].find((q) => q.type.startsWith('image/')); if (f) { e.preventDefault(); openFile(f); } });
addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('veil').hidden = false; } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('veil').hidden = true; });
addEventListener('drop', (e) => { $('veil').hidden = true; if (e.dataTransfer.files.length) { e.preventDefault(); openFile(e.dataTransfer.files[0]); } });
let waiting = 0;
addEventListener('resize', () => { clearTimeout(waiting); waiting = setTimeout(() => { layout(); tell(); }, 120); });

speak();
openSample(Math.max(1, Math.min(SAMPLES.length, parseInt(location.hash.slice(1), 10) || 1)));

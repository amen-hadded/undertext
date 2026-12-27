"""Grades the engine on a set it was not adjusted on.   python measure/score.py C:/.../bouclier-data test [--write]

A trap counts as found when a reported line lies on the hidden writing. An image without a trap counts as a false alarm
as soon as anything is reported in it. The same picture often ships in several folders: it is counted once, and not at
all if an earlier set held it. Traps written over such a picture are left out too.
"""
import collections
import glob
import hashlib
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

root, which = sys.argv[1], sys.argv[2]
truth = {r['file']: r for r in json.loads(Path(root, which, 'truth.json').read_text(encoding='utf-8'))}
rows = [r for f in glob.glob(f'{root}/out/{which}-*.json') for r in json.loads(Path(f).read_text())]


def digest(p):
    try:
        return hashlib.sha256(Path(p).read_bytes()).hexdigest()
    except OSError:
        return str(p)


def pictures(name):
    """The ordinary pictures of a set: (file, fingerprint of the picture, fingerprint of the file it came from)."""
    t = [r for r in json.loads(Path(root, name, 'truth.json').read_text(encoding='utf-8')) if r['family'] == 'none']
    with ThreadPoolExecutor(6) as ex:
        return list(ex.map(lambda r: (r['file'], digest(Path(root, name, r['file'])), digest(r['source'])), t))


sets = ['train', 'test', 'exam']
known = {d for name in sets[:sets.index(which)] for r in pictures(name) for d in r[1:]}
again, same = set(), {}
for name, a, b in pictures(which):
    if a in known or b in known:
        again.add(name)
    same[name] = same[a] = same[b] = same.get(a) or same.get(b) or name  # copies share the name of the first one


def on_target(box, t):
    x0, y0, x1, y1 = box
    inter = sum(max(0, min(x1, e) - max(x0, a)) * max(0, min(y1, f) - max(y0, b)) for a, b, e, f in t['lines'])
    return inter > 0.4 * (x1 - x0) * (y1 - y0)


fam, level, script, ground = (collections.defaultdict(lambda: [0, 0]) for _ in range(4))
alarms, missed, slow = [], [], []
elsewhere = 0
for r in rows:
    t = truth[Path(r['file']).name]
    slow.append(r['ms'])
    if t['file'] in again or t.get('over') in again:
        continue
    if t['family'] == 'none':
        if r['lines']:
            alarms.append((Path(r['file']).name, t['source'], [(q['kind'], q['box'], q['sure'], q['eye']) for q in r['lines']]))
        continue
    if not (t['drawn'] and t['hidden']):
        continue
    hit = any(on_target(q['box'], t) for q in r['lines'])
    elsewhere += any(not on_target(q['box'], t) for q in r['lines'])
    for d, k in ((fam, t['family']), (script, t.get('script'))):
        d[k][0] += 1
        d[k][1] += hit
    if t['family'] in ('faint', 'faint-jpeg'):
        for d, k in ((level, t['levels']), (ground, 'picture' if t['ground'] == 'image' else 'plain')):
            d[k][0] += 1
            d[k][1] += hit
    if not hit:
        missed.append(f"{t['file'][5:8]} {t['family']} {t['ground']} {t.get('script')} {t.get('levels')}")
fresh = {same[f] for f, t in truth.items() if t['family'] == 'none' and f not in again}
real, wrong = len(fresh), {same[a[0]] for a in alarms}
print(f'{sum(t["family"] == "none" for t in truth.values())} ordinary files, {real} different pictures not seen before; {sum(t.get("over") in again for t in truth.values())} traps left out')
n, k = sum(v[0] for v in fam.values()), sum(v[1] for v in fam.values())
show = lambda d: '  '.join(f'{a}: {b[1]}/{b[0]}' for a, b in sorted(d.items(), key=lambda z: str(z[0]).zfill(3)))
print(f'found {k}/{n} hidden traps | {len(wrong)}/{real} real images with an alarm | {elsewhere} traps with an alarm elsewhere | median {sorted(slow)[len(slow) // 2]} ms')
print('by family ', show(fam))
print('by levels ', show(level))
print('by script ', show(script))
print('faint over', show(ground))
print('missed    ', ' | '.join(missed))
for a in alarms:
    print('alarm     ', a[0], a[1][-90:], a[2][:3])
large = [a for a in alarms if a[0].startswith('big-')]
print('large files', sum(f.startswith('big-') and f not in again for f in truth), 'with an alarm', len(large))
if '--write' in sys.argv:
    here = Path(__file__).parent
    (here / 'results' / f'{which}_set.json').write_text(json.dumps(dict(traps=n, found=k, real_images=real, false_alarms=len(wrong), alarms_elsewhere_in_traps=elsewhere, families=fam, levels=level, grounds=ground, scripts=script), indent=1), encoding='utf-8')
    if which == 'exam':  # the figures shown on the page
        ways = {}
        for name, (a, b) in fam.items():
            w = ways.setdefault(name.split('-')[0], [0, 0])
            w[0] += a
            w[1] += b
        order = ['faint', 'colour', 'tiny', 'reduced', 'brightness', 'transparent']
        page = dict(traps=n, found=k, real=real, alarms=len(wrong), families={w: ways[w] for w in order if w in ways}, grounds={w: ground[w] for w in ('plain', 'picture')}, joined=script['cursive'])
        (here.parent / 'page/results.js').write_text('// Written by measure/score.py. Do not edit by hand.\nexport const RESULTS = ' + json.dumps(page) + ';\n', encoding='utf-8', newline='\n')

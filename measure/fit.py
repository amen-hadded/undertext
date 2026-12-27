"""Adjusts the judge (engine/model.js) on the training set: which candidate lines are writing, which are texture?

    python measure/fit.py C:/Users/you/bouclier-data          prints cross-validated results and writes the weights
"""
import glob
import json
import sys
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold

KEYS = ['count', 'long', 'tall', 'density', 'evenStrength', 'flat', 'evenPen', 'pen', 'base', 'head', 'evenHeight', 'against', 'around', 'beat', 'masked', 'field', 'widths', 'inks']


def load(root, which):
    truth = {r['file']: r for r in json.loads(Path(root, which, 'truth.json').read_text(encoding='utf-8')) if r['family'] == 'none' or (r['drawn'] and r['hidden'])}
    rows = [r for f in sorted(glob.glob(f'{root}/cand/{which}-*.json')) for r in json.loads(Path(f).read_text())]
    return truth, [r for r in rows if r['file'] in truth]


def label(c, t):
    """1 writing we hid, 0 something else, None unclear (partly on the hidden line)."""
    if t['family'] == 'none':
        return 0
    x0, y0, x1, y1 = c['box']
    share = 0
    for a, b, e, f in t['lines']:
        inter = max(0, min(x1, e) - max(x0, a)) * max(0, min(y1, f) - max(y0, b)) / max(1, (x1 - x0) * (y1 - y0))
        if inter > 0.6 and (y1 - y0) > 0.35 * (f - b):
            return 1
        share += inter
    return 0 if share < 0.05 else None


def table(truth, rows):
    X, y, g, info = [], [], [], []
    for r in rows:
        for c in r['cand']:
            k = label(c, truth[r['file']])
            if k is None:
                continue
            X.append([c['m'][n] for n in KEYS])
            y.append(k)
            g.append(r['file'])
            info.append(c)
    return np.array(X), np.array(y), np.array(g), info


class Judge:
    """Additive judge: one broken-line curve per measure, whose points are added up."""

    def __init__(self, bends=4, c=0.5):
        self.bends, self.c = bends, c

    def spread(self, X):
        parts = []
        for k, at in enumerate(self.at):  # weight of each bend for each value (linear interpolation)
            v = np.clip(X[:, k], at[0], at[-1])
            i = np.clip(np.searchsorted(at, v, side='left'), 1, len(at) - 1)
            r = (v - at[i - 1]) / (at[i] - at[i - 1])
            m = np.zeros((len(v), len(at)))
            m[np.arange(len(v)), i - 1], m[np.arange(len(v)), i] = 1 - r, r
            parts.append(m)
        return np.hstack(parts)

    def fit(self, X, y, w):
        self.at = []
        for k in range(X.shape[1]):
            q = np.unique(np.round(np.quantile(X[:, k], np.linspace(0.01, 0.99, self.bends)), 4))
            self.at.append(q if len(q) > 1 else np.array([q[0], q[0] + 1]))
        self.lr = LogisticRegression(C=self.c, max_iter=6000).fit(self.spread(X), y, sample_weight=w)
        return self

    def p(self, X):
        return self.lr.predict_proba(self.spread(X))[:, 1]

    def curves(self):
        out, n = {}, 0
        bias = float(self.lr.intercept_[0])
        for k, at in zip(KEYS, self.at):
            c = self.lr.coef_[0][n:n + len(at)]
            n += len(at)
            bias += c.mean()
            out[k] = dict(at=[round(float(v), 4) for v in at], points=[round(float(v - c.mean()), 3) for v in c])
        return dict(bias=round(bias, 4), curves=out)


def weigh(y, g):
    """Every image counts the same, however many candidates it gives."""
    files, idx = np.unique(g, return_inverse=True)
    w = np.zeros(len(y))
    for k in (0, 1):
        n = np.bincount(idx[y == k], minlength=len(files))
        w[y == k] = 1 / np.sqrt(n[idx[y == k]])
    w[y == 1] *= w[y == 0].sum() / w[y == 1].sum()
    return w


def score(truth, rows, g, p, y, cut):
    best = {r['file']: [0.0, 0.0] for r in rows}  # best sure score: on the hidden line, elsewhere
    for f, q, k in zip(g, p, y):
        best[f][0 if k else 1] = max(best[f][0 if k else 1], q)
    fam = {}
    for f, (hit, wrong) in best.items():
        t = truth[f]
        a = fam.setdefault(t['family'], [0, 0, 0])
        a[0] += 1
        a[1] += hit >= cut
        a[2] += wrong >= cut
    return fam


if __name__ == '__main__':
    root = sys.argv[1]
    truth, rows = load(root, 'train')
    X, y, g, info = table(truth, rows)
    print('candidates', len(y), 'writing', int(y.sum()))
    p = np.zeros(len(y))
    for a, b in GroupKFold(5).split(X, y, g):
        p[b] = Judge().fit(X[a], y[a], weigh(y[a], g[a])).p(X[b])
    for cut in (0.5, 0.8, 0.9, 0.95, 0.98):
        fam = score(truth, rows, g, p, y, cut)
        print(cut, ' '.join(f'{k}: {v[1]}/{v[0]}' for k, v in fam.items() if k != 'none'), '| real images with an alarm', fam['none'][2], '/', fam['none'][0],
              '| traps with an alarm elsewhere', sum(v[2] for k, v in fam.items() if k != 'none'))
    model = Judge().fit(X, y, weigh(y, g)).curves()
    for k, c in sorted(model['curves'].items(), key=lambda z: min(z[1]['points']) - max(z[1]['points'])):
        print(f"   {k:13} {max(c['points']) - min(c['points']):.1f} points   {c['at']} -> {c['points']}")
    if '--dry' not in sys.argv:
        out = Path(__file__).parents[1] / 'engine/model.js'
        rows = ',\n'.join(f"    {k}: {{ at: {json.dumps(c['at'])}, points: {json.dumps(c['points'])} }}" for k, c in model['curves'].items())
        out.write_text('// The curves of the judge in lines.js, computed by measure/fit.py on the training set. Do not edit by hand.\n'
                       f"export const MODEL = {{\n  bias: {model['bias']},\n  curves: {{\n{rows},\n  }},\n}};\n", encoding='utf-8', newline='\n')
    np.savez(root + '/cand/fit.npz', p=p, y=y, g=g)

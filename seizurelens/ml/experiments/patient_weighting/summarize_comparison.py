"""Paired patient-bootstrap descriptive differences for the development audit."""
import json
from pathlib import Path
import numpy as np

root = Path(__file__).parent
data = json.loads((root / 'patient_weight_results.json').read_text())
old, new = [data['variants'][k]['per_patient'] for k in ('standard', 'patient_balanced')]
assert [r['patient'] for r in old] == [r['patient'] for r in new]
def rate(rows, indices, side):
    counts = [rows[i][side] for i in indices]
    return sum(c['present'] for c in counts) / sum(sum(c.values()) for c in counts)
rng = np.random.default_rng(739)
n = len(old)
diffs = {'postictal':[], 'interictal':[]}
for _ in range(10000):
    idx = rng.integers(0,n,n)
    for side in diffs:
        diffs[side].append(rate(new,idx,side) - rate(old,idx,side))
for side, values in diffs.items():
    point = rate(new,range(n),side) - rate(old,range(n),side)
    print(f'{side} rate difference: {point:+.4f}; paired patient-bootstrap 95%: {np.percentile(values,[2.5,97.5])}')
for a,b in zip(old,new):
    p=a['postictal']; q=b['postictal']; c=a['interictal']; e=b['interictal']
    print(a['patient'], 'post', f"{p['present']}/{sum(p.values())}", '->', f"{q['present']}/{sum(q.values())}", 'control', f"{c['present']}/{sum(c.values())}", '->', f"{e['present']}/{sum(e.values())}")

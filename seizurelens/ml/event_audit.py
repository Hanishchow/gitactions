"""Exploratory patient-separated postictal vs interictal event audit.

Run: python ml/event_audit.py path/to/autoresearch_dev.npz output.json
This evaluates refitted models, not the shipped model or PNES discrimination.
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_curve
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parent / 'autoresearch'))
import prepare

SPAN = 59
DELAYS = (0, 30, 60, 120, 180)
FEATURES = [
    'rel_delta', 'rel_theta', 'rel_alpha', 'rel_beta', 'slowing_index',
    'hjorth_mobility', 'hjorth_complexity', 'sef90', 'delta_asym',
]
STATES = ('present', 'borderline', 'absent')


def category(scores, threshold):
    fraction = np.mean(scores >= threshold)
    return 'present' if fraction >= .5 else 'absent' if fraction < .25 else 'borderline'


def contiguous(indices, centers, file_ids):
    return len(indices) == SPAN and len(set(file_ids[indices])) == 1 and np.allclose(np.diff(centers[indices]), 2.0)


def collect_spans(patient, data, delay):
    pat, lab, seg, fid, ctr, base = (data[k] for k in ('pat', 'lab', 'seg', 'fid', 'ctr', 'base'))
    pi = np.flatnonzero(pat == patient)
    positives, controls = [], []
    for k in sorted(set(seg[pi].tolist()) - {-1}):
        idx = pi[(seg[pi] == k) & (lab[pi] == prepare.POST)]
        idx = idx[delay // 2:delay // 2 + SPAN]
        if contiguous(idx, ctr, fid):
            positives.append(idx)
    for f in np.unique(fid[pi]):
        idx = pi[(fid[pi] == f) & (lab[pi] == prepare.INTER) & ~base[pi]]
        if not len(idx):
            continue
        breaks = np.flatnonzero(np.abs(np.diff(ctr[idx]) - 2.0) > 1e-6) + 1
        for run in np.split(idx, breaks):
            for start in range(0, len(run) - SPAN + 1, SPAN):
                span = run[start:start + SPAN]
                if contiguous(span, ctr, fid):
                    controls.append(span)
    return positives, controls


def likelihood(pos, controls, state):
    a = (pos[state] + .5) / (sum(pos.values()) + 1)
    b = (controls[state] + .5) / (sum(controls.values()) + 1)
    return a / b


def summarize(rows, seed=7, n_boot=4000):
    def aggregate(key, weights):
        return {s: int(sum(weights[i] * row[key][s] for i, row in enumerate(rows))) for s in STATES}
    ones = np.ones(len(rows), dtype=int)
    pos, ctrl = aggregate('postictal', ones), aggregate('interictal', ones)
    rng = np.random.default_rng(seed)
    bootstrap = {s: [] for s in STATES}
    for _ in range(n_boot):
        weights = np.bincount(rng.integers(0, len(rows), len(rows)), minlength=len(rows))
        p, c = aggregate('postictal', weights), aggregate('interictal', weights)
        if not sum(p.values()) or not sum(c.values()):
            continue
        for state in STATES:
            bootstrap[state].append(likelihood(p, c, state))
    return {
        'postictal': pos, 'interictal': ctrl,
        'ratios_vs_interictal': {s: {'estimate': likelihood(pos, ctrl, s),
            'patient_bootstrap_95_percentile': [float(v) for v in np.percentile(bootstrap[s], [2.5, 97.5])]} for s in STATES},
        'per_patient': rows,
    }


def run(path):
    data = prepare.load(path)
    required = ('X', 'pat', 'base', 'lab', 'seg', 'fid', 'ctr')
    if any(k not in data for k in required):
        raise ValueError('Cache is missing required arrays')
    n = len(data['X'])
    if any(len(data[k]) != n for k in required) or not np.isfinite(data['X']).all():
        raise ValueError('Inconsistent cache lengths or non-finite features')
    patients = sorted(set(data['pat'].tolist()))
    if len(patients) < 3 or any(not np.any((data['pat'] == p) & data['base']) for p in patients):
        raise ValueError('Need at least three patients, each with baseline windows')
    X = prepare.normalise(data['X'], data['pat'], data['base'])
    X = X[:, [prepare.FEATURES.index(f) for f in FEATURES]]
    rows = {delay: [] for delay in DELAYS}
    for patient in patients:
        train = (data['pat'] != patient) & np.isin(data['lab'], [prepare.POST, prepare.INTER]) & ~data['base']
        y = (data['lab'][train] == prepare.POST).astype(int)
        if len(np.unique(y)) != 2:
            raise ValueError(f'Training fold for {patient} lacks both classes')
        model = make_pipeline(StandardScaler(), LogisticRegression(C=1.0, class_weight='balanced', max_iter=2000))
        model.fit(X[train], y)
        scores = model.decision_function(X)
        fpr, tpr, thresholds = roc_curve(y, scores[train])
        threshold = thresholds[np.argmax(tpr - fpr)]
        for delay in DELAYS:
            positive, control = collect_spans(patient, data, delay)
            row = {'patient': patient}
            for name, spans in (('postictal', positive), ('interictal', control)):
                counts = dict.fromkeys(STATES, 0)
                for span in spans:
                    counts[category(scores[span], threshold)] += 1
                row[name] = counts
            rows[delay].append(row)
        print(f'Completed {patient}', flush=True)
    return {
        'description': 'LOPO refits: postictal vs interictal EEG in epilepsy patients; NOT epilepsy vs PNES.',
        'cache_sha256': hashlib.sha256(Path(path).read_bytes()).hexdigest(),
        'patients': len(patients), 'features': FEATURES, 'baseline_normalization': True,
        'span_windows': SPAN, 'window_step_s': 2, 'delays_s': list(DELAYS),
        'note': 'Exploratory; models refit per fold, window-level threshold selected on training patients. Not the shipped fixed model. Controls are repeated interictal spans, not PNES events.',
        'results': {str(delay): summarize(rows[delay]) for delay in DELAYS},
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    result = run(args.cache)
    args.output.write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
    print('Saved', args.output, flush=True)

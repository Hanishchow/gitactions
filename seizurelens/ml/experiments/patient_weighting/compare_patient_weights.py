"""Exploratory development-only LOPO comparison; not a clinical validation.

Uses the same baseline-normalized features and two-minute event definition as
event_audit.py. Compares its class-balanced fitting with a variant that gives
each training patient equal weight within each class, including threshold
selection. Four inspected final patients are not part of this development
cache. Do not deploy a variant based on these results.
"""
import argparse
import json
import sys
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_curve
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ap = argparse.ArgumentParser()
ap.add_argument('root', type=Path)
ap.add_argument('cache', type=Path)
ap.add_argument('output', type=Path)
args = ap.parse_args()
sys.path[:0] = [str(args.root / 'ml'), str(args.root / 'ml' / 'autoresearch')]
import prepare
import event_audit as audit

d = prepare.load(args.cache)
patients = sorted(set(d['pat'].tolist()))
X = prepare.normalise(d['X'], d['pat'], d['base'])[:, [prepare.FEATURES.index(f) for f in audit.FEATURES]]
results = {'standard': [], 'patient_balanced': []}
for patient in patients:
    tr = (d['pat'] != patient) & np.isin(d['lab'], [prepare.POST, prepare.INTER]) & ~d['base']
    y = (d['lab'][tr] == prepare.POST).astype(int)
    tpats = d['pat'][tr]
    weights = np.empty(len(y))
    # Equal weight per patient within each class. Missing classes in a patient
    # are handled by equal weighting among the patients who have that class.
    for cls in (0, 1):
        pclass = np.unique(tpats[y == cls])
        for p in pclass:
            mask = (tpats == p) & (y == cls)
            weights[mask] = 0.5 / len(pclass) / mask.sum()
    weights *= len(weights) / weights.sum()
    positive, control = audit.collect_spans(patient, d, 0)
    for name in results:
        clf = LogisticRegression(C=1, class_weight='balanced' if name == 'standard' else None, max_iter=2000)
        model = make_pipeline(StandardScaler(), clf)
        fitargs = {} if name == 'standard' else {'logisticregression__sample_weight': weights}
        model.fit(X[tr], y, **fitargs)
        scores = model.decision_function(X)
        fpr, tpr, thresholds = roc_curve(y, scores[tr], sample_weight=None if name == 'standard' else weights)
        threshold = thresholds[np.argmax(tpr - fpr)]
        row = {'patient':patient}
        for label, spans in [('postictal',positive), ('interictal',control)]:
            counts = dict.fromkeys(audit.STATES, 0)
            for span in spans:
                counts[audit.category(scores[span], threshold)] += 1
            row[label] = counts
        results[name].append(row)
    print('completed', patient, flush=True)
out = {'description':'Exploratory 19-patient development LOPO, postictal vs interictal; no PNES or external validation. Selection requires fresh external evaluation.', 'cache_sha256':__import__('hashlib').sha256(args.cache.read_bytes()).hexdigest(), 'variants':{k:audit.summarize(v) for k,v in results.items()}}
args.output.write_text(json.dumps(out, indent=2)+'\n')
print('saved', args.output, flush=True)

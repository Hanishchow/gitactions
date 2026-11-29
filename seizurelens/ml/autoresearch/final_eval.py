"""Once-only final check of an agent's best train.py on the two held-out patients (kept by the owner, not by the agent).

    python final_eval.py <path/to/train_best.py> <autoresearch_dev.npz> <heldout.npz>

Trains on all 6 dev patients, tests on each held-out patient. Report these numbers next to the dev numbers:
a large gap means the loop overfitted the dev patients.
"""
import importlib.util
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import prepare  # noqa: E402

spec = importlib.util.spec_from_file_location("agent_train", sys.argv[1])
mod = importlib.util.module_from_spec(spec)
sys.path.insert(0, str(Path(sys.argv[1]).resolve().parent))
spec.loader.exec_module(mod)

dev, held = prepare.load(sys.argv[2]), prepare.load(sys.argv[3])
d = {k: np.concatenate([dev[k], held[k]]) for k in dev}
X = prepare.normalise(d["X"], d["pat"], d["base"])
is_held = np.isin(d["pat"], sorted(set(held["pat"].tolist())))
train = prepare.subset(d, X, ~is_held)
rows = []
for p in sorted(set(held["pat"].tolist())):
    test = prepare.subset(d, X, d["pat"] == p)
    s_tr, s_te = mod.fit_predict(train, test)
    r = prepare.evaluate_patient(train, test, np.asarray(s_tr, float), np.asarray(s_te, float))
    r["patient"] = p
    rows.append(r)
    print(f"{p}: AUROC {r['auroc']:.3f}, post-seizure periods caught {r['caught']}/{r['events']}")
print(prepare.summarise(rows))

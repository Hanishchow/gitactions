# SeizureLens

From a family's phone video to a safe first epilepsy prescription. Hackathon project (clinical neuroscience).

**Agents: start with [`docs/COORDINATION.md`](docs/COORDINATION.md), then [`docs/TASKS.md`](docs/TASKS.md).**
Humans: start with [`docs/study/01-big-picture.md`](docs/study/01-big-picture.md).

## Layout

| Path | What | Status |
|---|---|---|
| `ml/` | EEG data fetch, features, training (Python, run on the celure server) | working |
| `engine/` | Evidence ledger (JavaScript, no dependencies), `node --test` | working |
| `models/` | Trained model JSON for the browser | written by `ml/train.py` |
| `reports/` | Training metrics and the model review | written by `ml/train.py` |
| `docs/study/` | Study notes: how each part works | in progress |
| `app/` | The web app (team) | not started |

## Run the tests

```
cd engine && node --test
cd ml && python -m pytest -q
```

## Reproduce the EEG model

```
python3 -m venv .venv && .venv/bin/pip install numpy scipy scikit-learn pytest
cd ml && ../.venv/bin/python fetch_data.py     # about 0.5 GB, 56 files, downloads from PhysioNet
../.venv/bin/python train.py                   # writes models/ and reports/
```

## Honest limits

The EEG model is trained on epileptic patients only (CHB-MIT). Video signs are rules with published weights. This supports a doctor and does not diagnose.

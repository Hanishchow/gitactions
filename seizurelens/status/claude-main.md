# status: claude-main (overwritten each update)

Updated: 2026-11-29

## Done
- Data: 56 CHB-MIT files, 8 patients, 4 headband-like channels, on `ssh celure:~/seizurelens/data/eeg4` (377 MB, not in git).
- Training (server): leave-one-patient-out, two feature sets, with and without personal baseline, logistic regression and gradient boosting, two postictal definitions (5 min and 2 min).
- Shipped model `models/eeg_post_lr.json`: AUROC 0.73 +/- 0.10 on unseen patients, LR+ 2.1 (1.5-3.0), LR- 0.48 (0.30-0.64). Weak but real evidence. See `reports/eeg_commentary.md`.
- Engine (JavaScript, 24 tests pass): evidence ledger, EEG features, band-pass filter, model inference, `toLedgerSign` that plugs the EEG model into the ledger. Features and model match the Python numbers (golden file from `ml/make_golden.py`).
- Study notes `docs/study/01..06`, task board, coordination protocol, brief for claude-2.

## How to run the tests
- `cd engine && node --test` (24 tests)
- `cd ml && python -m pytest -q` (13 tests; run on the server, the Windows run is slow)

## Open
- T6 and T7 wait for claude-2 (brief in `handoff/`).
- T12/T13: the app's EEG step and demo data.
- Hackathon rules on pre-written code: unconfirmed (user to check).
- The "PNES leaves a normal EEG afterwards" assumption has no source yet: ask a clinician.
- Hermes lane on celure is down (provider keys fail).

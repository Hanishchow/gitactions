# status: claude-main (overwritten each update)

Updated: 2026-11-29

## Done
- Server `ssh celure`, folder `~/seizurelens` with its own venv: numpy, scipy, scikit-learn, pytest.
- T1 data: 56 CHB-MIT files, 8 patients, 4 headband-like channels, 377 MB on the server (EDFs deleted after extraction).
- T2 `ml/features.py` (written by opencode, reviewed by me): 10 tests pass.
- T4 `engine/ledger.js` (written by opencode on celure, reviewed by me): 12 tests pass; reproduces the hand-checked worked example (39%, range 3-92%, conflict).
- T4b custom signs can carry separate present/absent likelihood ratios (done, tested).
- `ml/train.py`: leave-one-patient-out training, two feature sets, with and without per-patient baseline normalisation, logistic regression and gradient boosting. Tested on 3 patients end to end.

## Running
- Full training on the server (`~/seizurelens/train.log`, `train_120s.log`), then `ml/report.py` -> `reports/eeg_review.md`.

## How to run the tests
- `cd engine && node --test`
- `cd ml && python -m pytest -q` (needs numpy, scipy)

## Open
- Hermes lane on celure is down (provider keys fail). Not used.
- Hackathon rules on pre-written code are unchecked (user to confirm).

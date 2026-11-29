# Task board (edited by claude-main only)

Status: `open` / `queued` / `running` / `review` / `done` / `blocked`

| ID | Task | Owner | Status | Output |
|---|---|---|---|---|
| T1 | Download CHB-MIT subset, keep 4 channels (56 files, about 0.5 GB) on the celure server | claude-main | running | server `~/seizurelens/data/eeg4/` (not in git) |
| T2 | EEG feature extractor with synthetic-signal tests | oc-local | done, reviewed | `ml/features.py`, `ml/test_features.py` (10 tests pass) |
| T3 | Window labelling, leave-one-patient-out training, export to JSON | claude-main | running next | `ml/train.py`, `models/eeg_post_lr.json`, `reports/eeg_review.md` |
| T4 | Evidence-ledger engine in JS (spec: `docs/study/03-evidence-ledger.md`) | oc-celure | done, reviewed | `engine/ledger.js`, `engine/ledger.test.js` (11 tests pass; reproduces the hand-checked example) |
| T4b | Let `custom` signs carry separate present/absent likelihood ratios (the EEG model's LR+ and LR- are not mirror images) | claude-main | open | `engine/ledger.js` |
| T5 | Trace every likelihood ratio to a paper | claude-main | partly done | `engine/ledger.js` SIGNS table; sources in `docs/study/03-evidence-ledger.md` |
| T6 | Browser video-sign extractor (MediaPipe: eye state, rhythm, head motion, left-right sync, duration), spec: `docs/study/04-video-signs.md` | claude-2 | open | `app/src/signs/` + tests |
| T7 | Gene and drug table with a source per row, spec: `docs/study/05-genetics.md`. Only SCN1A/lamotrigine and HLA-B*15:02/carbamazepine are verified so far | claude-2 | open | `engine/genes.json` |
| T8 | Film 2-3 acted demo clips, tune sign thresholds on them | team + claude-2 | open | `clips/` (not in git), thresholds in `app/src/signs/config.ts` |
| T9 | App screens, report, pitch deck | team | open | `app/` |
| T10 | Parked: literature sweep for qualitative PNES signs (Hermes provider keys are failing) | hermes-celure | blocked | extra rows for the ledger |

## What the model is allowed to claim

- Trained on epileptic EEG only (CHB-MIT has no PNES recordings), so it can say "post-event slowing present or not", never "this is PNES".
- Video signs are rules, not a trained model: there is no public PNES video dataset.
- Every probability shows a range and the papers behind it.

## Infrastructure notes

- Heavy computation runs on the celure server (`ssh celure`, folder `~/seizurelens`, venv `.venv`). The server disk is 95% full (about 5 GB free), so data stays small: 4 channels only, EDF files are deleted after extraction.
- This repo is public: no secrets, patient data or EDF files.
- Hermes lane on celure is down (provider keys fail); the opencode lane works.

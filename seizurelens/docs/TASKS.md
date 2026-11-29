# Task board (edited by claude-main only)

Status: `open` / `queued` / `running` / `review` / `done` / `blocked`

| ID | Task | Owner | Status | Output |
|---|---|---|---|---|
| T1 | Download CHB-MIT subset, keep 4 channels (56 files, 377 MB) on the celure server | claude-main | done | server `~/seizurelens/data/eeg4/` (not in git) |
| T2 | EEG feature extractor with synthetic-signal tests | oc-local | done, reviewed | `ml/features.py`, `ml/test_features.py` |
| T3 | Window labelling, leave-one-patient-out training, export to JSON | claude-main | done | `ml/train.py`, `models/eeg_post_lr.json`, `reports/eeg_review.md`, `reports/eeg_commentary.md` |
| T4 | Evidence-ledger engine in JS (spec: `docs/study/03-evidence-ledger.md`) | oc-celure | done, reviewed | `engine/ledger.js`, `engine/ledger.test.js` |
| T4b | `custom` signs carry separate present/absent likelihood ratios | claude-main | done | `engine/ledger.js` |
| T5 | Trace every likelihood ratio to a paper | claude-main | partly done | `engine/ledger.js` SIGNS table; sources in `docs/study/03-evidence-ledger.md`; qualitative signs still have no LRs |
| T6 | Browser video-sign extractor (spec: `docs/study/04-video-signs.md`, brief: `handoff/claude-main-to-claude-2-signs-and-genes.md`) | claude-2 | received 2026-11-29, 32 tests pass; type-check not yet run (round 2 B) | `app/src/signs/` |
| T7 | Gene and drug table with a source per row (spec: `docs/study/05-genetics.md`) | claude-2 | received, 31 tests pass; **sources being re-verified** (round 2 A); do not show unverified rows | `engine/genes.json`, `engine/genes.js` |
| T14 | Round 2 for claude-2: verify every gene row, type-check, literature sweep for qualitative sign LRs. Brief sent over Taildrop (`ROUND2-TASKS-claude-2.md`) | claude-2 | sent | `verification-genes.md`, `lr_candidates.json` |
| T15 | Brain-preview page (transparent brain, neurons firing, sensors). Brief sent over Taildrop (`BRAIN-PREVIEW-TASK.md`) | claude-2 | sent | `brain-preview.zip` |
| T8 | Film 2-3 acted demo clips, tune sign thresholds on them | team + claude-2 | open | `clips/` (not in git), thresholds in `app/src/signs/config.ts` |
| T9 | App screens, report, pitch deck | team | open | `app/` |
| T10 | Parked: literature sweep for qualitative PNES signs (Hermes provider keys are failing) | hermes-celure | blocked | extra rows for the ledger |
| T11 | JavaScript port of the EEG features, band-pass filter and model, tested number for number against Python (`ml/make_golden.py` makes the reference data) | oc-local | done, reviewed | `engine/eeg_features.js`, `engine/eeg_filter.js`, `engine/eeg_model.js` + tests (24 engine tests pass) |
| T12 | EEG step in the app: calm-baseline recording (5 min) when the headband is fitted, then post-event windows -> `predictPost` -> `toLedgerSign` into the ledger. Count later evidence for less (signal fades after about 2 minutes) | team (+ claude-2 if free) | open | `app/` |
| T13 | Demo data for the EEG step: replay a CHB-MIT recording through the JS pipeline (needs a small exported sample; no raw EDF in git) | claude-main | open | `app/public/demo_eeg.json` |

## What the model is allowed to claim

- Trained on epileptic EEG only (CHB-MIT has no PNES recordings), so it can say "post-event slowing present or not", never "this is PNES".
- Video signs are rules, not a trained model: there is no public PNES video dataset.
- Every probability shows a range and the papers behind it.
- The EEG evidence is weak (LR+ about 2) and needs a personal baseline. See `reports/eeg_commentary.md`.

## Infrastructure notes

- Heavy computation runs on the celure server (`ssh celure`, folder `~/seizurelens`, venv `.venv`, Python 3.14). The server disk is 95% full (about 5 GB free), so data stays small: 4 channels only, EDF files are deleted after extraction.
- Python 3.14 starts worker processes with "forkserver": pass settings to workers as arguments, never through module globals (this caused a silent bug, now covered by a test).
- Do not wait on a process with `pgrep -f <name>` inside an `ssh "..."` string: the command line contains the name, so it matches itself and loops forever. Use `pgrep -f '[n]ame'`.
- Two local opencode runs at once fail with "database is locked": run them one after the other.
- This repo is public: no secrets, patient data or EDF files.
- Hermes lane on celure is down (provider keys fail); the opencode lane works.

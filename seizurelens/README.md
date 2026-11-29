# SeizureLens

From a family's phone video to a safer first epilepsy prescription. Hackathon project (clinical neuroscience). **It supports a doctor and does not diagnose. It is not a medical device and has not been validated in patients.**

What it does: measures published signs from a phone video in the browser, turns each sign's published likelihood ratio into a probability with a range (and says when the signs disagree), shows an experimental EEG screen from a four-sensor headband that is deliberately excluded from the probability, and checks a laboratory's genetic result against drug-safety rules. Every number shows its source (DOI) and its uncertainty. Nothing is uploaded.

**Agents: start with [`docs/COORDINATION.md`](docs/COORDINATION.md), then [`docs/TASKS.md`](docs/TASKS.md).**
**Humans: start with [`docs/study/01-big-picture.md`](docs/study/01-big-picture.md), then the app: [`app/README.md`](app/README.md).**

## Layout

| Path | What | Status |
|---|---|---|
| `app/` | The demo product: Vite + TypeScript, six steps (Case, Capture, Evidence, EEG, Genetics, Report), print-ready report, static build, offline | working; demo case runs with no camera; camera/upload path never run on a real video |
| `app/src/signs/` | Video-sign extractor (plain arrays in, plain object out), with its tests | working; thresholds are placeholders, not tuned on real clips |
| `app/tools/` | Threshold-tuning tool (`tune.html`), filming guide, MediaPipe file copier | working on synthetic data |
| `engine/` | Evidence ledger, EEG filter, features and model, drug-light checker (JavaScript, no dependencies) | working |
| `models/` | Trained EEG model JSON for the browser | written by `ml/train.py` |
| `ml/` | EEG data fetch, features, training (Python, run on the server, not needed to use the app) | working |
| `reports/` | Training metrics and the model review | written by `ml/train.py` |
| `docs/study/` | Study notes 01-06: how each part works, what it rests on, what judges will ask | updated for the final build |
| `pitch/` | Summary, 3-minute demo script, 8 slides with notes, extended Q&A | draft; no .pptx |
| `verification-genes.md`, `lr_candidates.md` | Re-check of the gene table; literature sweep for the nine qualitative signs | reviewed once; a clinician has not seen them |
| `handoff/`, `status/` | How the agents handed work to each other | history |

## Run it

```
cd app
npm install --ignore-scripts
npm run mediapipe:copy      # once; only needed for upload/camera
npm run dev                 # or: npm run build, then serve dist/ with any static server
```

The built-in demo case needs no camera, no model files and no internet. The video steps need two model files (`app/public/models/README.md`).

## Run the tests

```
cd engine && node --test                       # 59 tests
cd app && npm test                             # 49 app tests + 32 video-sign tests
cd app && npm run typecheck                    # TypeScript, strict
cd ml && python -m pytest -q                   # needs numpy, scipy (EEG training code)
```

Node 22.18 or newer. A GitHub Actions draft that runs the Node tests is in `docs/ci-workflow.yml` (a person has to install it).

## Reproduce the EEG model

```
python3 -m venv .venv && .venv/bin/pip install numpy scipy scikit-learn pytest
cd ml && ../.venv/bin/python fetch_data.py     # about 0.5 GB, 56 files, downloads from PhysioNet
../.venv/bin/python train.py                   # writes models/ and reports/
```

## Honest limits

- **EEG**: experimental and **excluded from the probability entirely**. The shipped replay model was trained on 8 children with epilepsy (CHB-MIT, four channels); it says "slowing after the event compared with this person's own baseline", never "this is PNES". The 8-patient leave-one-patient-out run gave a likelihood ratio of about 2 (LR+ 2.1, 95% 1.5-3.0), but the app does not use it. A larger 23-patient relative model reached AUROC 0.663 without normalization and 0.624 with baseline normalization: weak, and the baseline did not improve it. It has never been validated against PNES. That a PNES event leaves a normal EEG afterwards is an assumption a clinician must confirm. The replay needs a 5-minute calm baseline. On the replayed demo recording the result is **borderline** (44% of windows flagged against a 50% rule), and the app then uses nothing. That recording is from chb01, a patient the shipped model **was trained on**, so it is not a test: held out, chb01 scored AUROC 0.57 and 2 of 6 seizures were caught.
- **Video**: rules with published weights, not a trained model. Thresholds are placeholders and have not been tuned on real clips; tuning on acted clips would only show that the pipeline measures what was acted, nothing about clinical accuracy. "Long duration" is never reported: no cited cutoff.
- **Likelihood ratios**: only four signs enter the probability, each with a published likelihood ratio (eyes closed, bite on the side of the tongue, prolactin, heart-rate variability). The EEG is shown as an experimental screen but is not one of them. Nine other signs are listed for the clinician and change nothing; a literature sweep found no counts solid enough to add (`lr_candidates.md`).
- **Genes**: 19 rows, 16 verified against their papers, 3 hidden. The laboratory classifies variants; uncertain variants never flag; "no flag" never means safe. A clinician must review the table before patients see it.
- **Not tested on people**: nothing here has been validated in patients.

## Privacy and private assets

- Video is analysed in the browser; nothing is uploaded; no analytics; no network calls while the app runs (everything is bundled).
- The 3D brain used for the website illustration (`brain.glb` and friends) comes from a mesh **with no licence**: never commit it and never publish it. Binary files and anything over 2 MB are kept out of git.
- No patient data, no secrets and no EDF files belong in this repository.

## Credits and data

CHB-MIT Scalp EEG Database, PhysioNet (ODC-By 1.0), for the EEG model and the replayed example. MediaPipe Tasks Vision (Apache-2.0) for the video steps. Every clinical number is traced to a paper in the app and in `docs/study/`.

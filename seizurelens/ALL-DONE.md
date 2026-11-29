# ALL-DONE (claude-2, 2026-11-29)

Everything on the master list is either done or listed in `BLOCKED.md` with what is needed and from whom. Nothing was pushed to git. Nothing was uploaded anywhere.

## Checklist

- [x] 1. Round 2: **A** gene table re-verified (`verification-genes.md`, new `consider` level), **B** type-check clean, **C** literature sweep (`lr_candidates.json`, `lr_candidates.md`; partial: abstracts only)
- [x] 2. Brain preview page (batch b01; `brain-preview/`, README, screenshots, GIF)
- [x] 3. The SeizureLens app in `app/` (batches b03, b04, b07)
- [x] 4. Threshold-tuning tool `app/tools/tune.html` and `FILMING-GUIDE.md` (batch b05)
- [x] 5. Pitch pack in `pitch/` (summary 148 words, demo script, 8 slides with notes, Q&A). **No .pptx** (BLOCKED #2)
- [x] 6. Quality and documentation (docs/study 01-06, README, CI draft, sceptical review below)
- [x] 7. This file

## Test counts (all passing when last run, Node v24.22.3)

| Suite | Tests |
|---|---|
| `engine` (ledger, EEG filter/features/model, genes) | 59 |
| `app/src/signs` (video-sign extractor) | 32 |
| `app/tests` (ledger vectors, EEG replay, genetics, report, sampler, tuning) | 49 |
| `npm run typecheck` in `app/` (TypeScript 5.9.3, strict) | 0 errors |
| `npm run build` in `app/` | builds the app and the tuning tool |
| `ml/` Python tests | **not run** (no pytest or scipy here) |

## How to run everything

```
cd engine && node --test                       # 59
cd app && npm install --ignore-scripts
cd app && npm test                             # 49 + 32
cd app && npm run typecheck
cd app && npm run dev                          # then open the page; /tools/tune.html is the tuning tool
cd app && npm run build                        # static build in dist/
cd brain-preview && python -m http.server 8765 --bind 127.0.0.1     # the separate illustration
```

Needs Node 22.18 or newer. The demo case needs no camera and no model files.

## Decisions I made alone (so you can overrule them)

1. **Adopted claude-main's tree** as the base; my first files were identical to it apart from line endings.
2. **Gene table.** Fourth advice level `consider` (green, "worth considering") for the two tiny series; HLA-A*31:01 with carbamazepine raised to `avoid` (CPIC strong); an oxcarbazepine row added for HLA-B*15:02; vigabatrin's retinal toxicity added; the sodium-channel-blocker class cut to the four drugs a source names; three opinion-only rows kept in the file but `verified: false`, so the app never shows them.
3. **EEG decision rule.** Present at 50% or more of the windows in the 2 minutes after the headband goes on (the model's own event-level rule); **absent below 25%; borderline in between, and borderline adds nothing to the probability.** The 25% band was added after the demo recording came out at 44% (see risks). It is a design choice, not validated.
4. **`long_duration` is never reported.** No cited cutoff exists; the only quantitative data found chose its own cut-off.
5. **No likelihood ratios were added to the ledger** from the literature sweep.
6. **DOIs are shown as text**, not links, so the page has no outbound addresses.
7. **The brain preview** uses additive, order-independent blending instead of depth sorting; the models stay private.
8. **`npm install` only inside the project folders, with `--ignore-scripts`**, after the owner said yes in chat (typescript, @types/node, vite, @mediapipe/tasks-vision, three.js r187 as a vendored copy).

## Known risks (the sceptical read-through)

Problems found and **fixed**:
- `engine/ledger.js` read an unknown sign (`null`) as "absent": an unseen face became 95.4% epileptic. Fixed by claude-main; `toLedgerObservations` remains as a second guard.
- The gene table overreached (two tiny series as "preferred", HLA-A*31:01 understated, no oxcarbazepine row, unsourced class members, an unsourced vigabatrin caveat). Fixed; see `verification-genes.md`.
- A two-state EEG rule would have called the demo (44%) "absent" and pushed the probability the wrong way. Fixed with the borderline band.
- The Tatum 2020 result was quoted as "right diagnosis 89.1%": it is the accuracy of predicting the video-EEG diagnosis of epileptic seizures (specificity 93.3%). Fixed in the docs. NSGC citation year corrected (Smith 2023, online 2022).
- The HRV sign's source covers **temporal lobe epilepsy only** (26 patients, same data used to fit and test). The app's hint and the docs now say so; the ledger itself is unchanged.

Problems found and **not fixed** (someone should decide):
1. **The replayed EEG is in-sample.** It is from chb01, one of the 8 patients the shipped model was trained on. Held out, chb01 scored AUROC 0.57 (second-worst) and 2 of 6 seizures were caught. The EEG step, the report, the README and the Q&A say so; it still means the demo cannot show the model working on a new person.
2. **Eye closure**: the literature counts eyes that stay closed as seen by clinicians; the extractor measures blink scores above 0.5 in 70% of usable frames. The likelihood ratio (one centre, 50 of 52 and 4 of 156) transfers only roughly.
3. **The ledger applies prolactin and HRV to any event.** Prolactin evidence is for tonic-clonic and complex partial seizures (not fainting); HRV is for temporal lobe epilepsy. The app's hints say so; the maths does not restrict.
4. **Signs are treated as independent** except within a group. Eyes closed and a bite on the side of the tongue are combined as if independent, which nobody has tested.
5. **Prior and conflict threshold** (5x each way) are conventions, not measured.
6. The assumption that a PNES event leaves a normal EEG afterwards is unconfirmed.
7. The camera and upload path has never run on a real video; thresholds are placeholders; the tuning tool has only seen a synthetic example.
8. Two MediaPipe model download links in `app/public/models/README.md` are untested.
9. Gene rows depend on phenotype the tool cannot see (Dravet, onset age for SCN2A, loss versus gain of function for KCNQ2, infantile spasms for TSC): the notes say so, but a user could still misread a light.

## What a human must still do

1. **Film the demo clips** and tune the video thresholds (`app/tools/FILMING-GUIDE.md`); download the two MediaPipe model files; run the camera and upload path once on a real video.
2. **Ask a clinician** to confirm: the assumption that PNES events leave a normal EEG afterwards; every gene row (`verification-genes.md`, last section) and the drug-safety wording; the app's text.
3. **Confirm the hackathon rules** on pre-written code.
4. **Get permission for, or replace, the brain mesh** before publishing anything that contains it (`brain-preview/`, the website).
5. **Open the paywalled papers** listed in `lr_candidates.md` if you want likelihood ratios for the nine qualitative signs.
6. **Commit and push**, and install `docs/ci-workflow.yml` if you want continuous testing.
7. Say yes if you want a `.pptx`, and I (or anyone) can make it from `pitch/slides.md`.

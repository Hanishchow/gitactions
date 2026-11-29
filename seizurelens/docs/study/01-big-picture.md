# 1. Big picture: what runs where, and what each part makes happen

Read this first. Everything else in `docs/study/` zooms into one row of this table.

```
family films event ─► video signs ─► evidence ledger ─► probability + range ─► doctor report
clinician observations ────────────► evidence ledger      └─► next-best-test, alerts
variant file ─► gene table ─► separate drug guidance
headband (optional) ─► EEG model ─► experimental EEG screen (never in probability)
```

| Stage | Learned or rules? | Evidence it rests on | Runs where | What it actuates (what the user sees or does) |
|---|---|---|---|---|
| Coach | rules | clinical practice | browser | Prompts "film the face", starts the duration clock, starts a 10-20 min prolactin countdown when the event ends |
| Video signs | **rules** | Chung 2006, Avbersek 2010 | browser (MediaPipe) | Each sign becomes true / false / unknown with a timestamp; unknown never changes the probability |
| EEG model | **trained** | CHB-MIT (epileptic EEG only) | trained on the server, runs in the browser as 11 numbers and a logistic formula | "Post-event slowing present / absent" is shown on the EEG step and in the report as experimental; it never enters the probability |
| Evidence ledger | maths | each sign's published likelihood ratio | browser | Probability of epileptic with a range, a **conflict** banner, and a "do this next" suggestion |
| Gene table | rules | CPIC / published case series | browser | Green / amber / red light per anti-seizure drug |
| Report | templates | all of the above | browser | A printable page where every number links to its paper |

## The three honest limits (say these before a judge asks)

1. The EEG model has seen only epileptic patients and has **no PNES validation**. It can say "slowing after the event", never "this is PNES". The app excludes it from the probability: the 8-patient model gave a likelihood ratio of about 2, and a larger 23-patient relative model reached AUROC 0.663 without normalization and 0.624 with baseline normalization: weak, and the baseline did not improve it. "PNES looks like a normal EEG afterwards" is an assumption from the literature, not something we tested.
2. The video signs are rules with published weights, not a trained network. The thresholds are placeholders and have not been tuned on real clips; tuning on acted clips would prove the pipeline works, not that it is clinically accurate.
3. It supports a doctor. It does not diagnose, and the prior is the doctor's.
4. The gene table is a small, checked slice (19 rows, 16 verified against their papers), not a drug-safety system. The laboratory classifies variants; the tool never does, and "no flag" never means "safe".

## What exists today (final build)

- **App** (`app/`): six steps (Case, Capture, Evidence, EEG, Genetics, Report), static build, no network calls while it runs, 49 tests. `npm run dev`. It imports the engine; it does not copy it.
- **Engine** (`engine/`): evidence ledger, EEG filter, features and model, drug-light checker. 59 tests.
- **Video signs** (`app/src/signs/`): the extractor, with 32 tests, and a tuning tool (`app/tools/tune.html`). Thresholds are placeholders, not tuned on real clips; the camera and upload path has not yet been run on a real video.
- **Gene table** (`engine/genes.json`): 19 rows, 16 verified, 3 hidden (opinion only). Re-checked in `verification-genes.md`.
- **Literature sweep** (`lr_candidates.md`): the nine qualitative signs still have no likelihood ratio in the ledger; three have counts that can be derived from abstracts, and none is solid enough to adopt without reading the full papers.
- **Pitch pack** (`pitch/`) and a separate **brain preview** (an illustration; its mesh has no licence, so it is private-use only).

## How to study this

Order: 01 (this) -> 03 ledger (the maths everything feeds) -> 02 EEG -> 04 video -> 05 genetics -> 06 judge questions.
Each file ends with "check yourself" questions. If you can answer them without looking, you can defend that part.

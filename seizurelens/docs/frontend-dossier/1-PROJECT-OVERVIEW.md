# SeizureLens: project overview (file 1 of 3)

Dossier for the front-end developer. Files: **1 overview (this)**, **2 front-end map** (what to build and how it connects), **3 content and sources** (every number, sentence and citation you may put on screen).
Status date: 2026-11-29. Repo: https://github.com/Hanishchow/gitactions, branch `claude/clinical-neuro-hackathon-3543ad`, folder `seizurelens/`.

## What it is, in one paragraph
SeizureLens helps a general doctor with one decision: **was this seizure-like event epileptic, or was it a psychogenic non-epileptic event (PNES), and which anti-seizure drug is safe for this patient?** It combines (1) signs measured from a family's phone video and (2) the patient's lab-reported genetics into a probability with an honest range, a "what to test next" suggestion and a printable report. An optional 4-sensor headband EEG is shown as an experimental screen and is deliberately excluded from that probability. It supports the doctor. It never diagnoses.

## Why it matters (the pitch in 4 lines)
- People with PNES wait 7.2 years on average for the right diagnosis, often taking drugs they do not need.
- The gold-standard test (video-EEG) needs days in a specialist unit most hospitals do not have.
- Experts reviewing smartphone videos get it right 89% of the time, but there are too few experts.
- Some drugs are dangerous for some genes (for example lamotrigine in Dravet syndrome; carbamazepine with HLA-B*15:02), and nobody checks at the moment of prescribing.

## How it works (the pipeline)
```
phone video ──► video signs (rules, in the browser) ──┐
lab variants ─► gene table (rules) ──────────────────┼─► EVIDENCE LEDGER ─► probability + range
                                                     │        │                + conflict banner
                                                     │        ├─► next best test (prolactin timer, video-EEG)
                                                     │        └─► printable report with sources
headband EEG ─► EEG model (trained, runs in the browser) ─► experimental EEG screen (shown, never in the probability)
```
- **Evidence ledger:** starts from a prior (the doctor's) and multiplies the odds by each sign's published likelihood ratio. Shows the range, not just a number. If strong signs disagree it says "video-EEG needed" instead of averaging them.
- **Video signs:** eyes closed/open, side-to-side head movement, left-right limb asynchrony, duration, fluctuating course. Each can be `unknown`, and unknown never changes the result.
- **EEG model:** logistic regression on 9 features from 4 channels (4 s windows). Detects *post-event slowing compared with the person's own 5-minute calm baseline*. **Experimental and excluded from the probability.** The shipped replay model was trained on 8 patients; a larger 23-patient relative model reached AUROC 0.663 without normalization and 0.624 with baseline normalization: weak, and the baseline did not improve it. No PNES validation.
- **Genes:** a sourced table of gene/drug rows gives green/amber/red per drug. "No flag" never means "safe".
- **Privacy:** everything runs in the browser. No upload, no tracking.

## The honest limits (they are part of the product; show them)
1. The EEG model was trained on epileptic patients only (public CHB-MIT data, 8 children) and has no PNES validation; it is experimental and excluded from the probability. The larger 23-patient relative model is also weak (AUROC 0.663 without normalization, 0.624 with baseline).
2. The video step is rules with published weights, not a trained network. Its thresholds are placeholders and have not been tuned on real clips.
3. It is a prototype for a hackathon, not a medical device and not clinically validated.
4. Gene-table rows are being re-verified; only `verified: true` rows may be shown.

## What is done (tested unless noted)
| Part | State | Where |
|---|---|---|
| Evidence ledger (JavaScript) | done, 13 tests | `engine/ledger.js` |
| EEG features, band-pass filter, model inference (JavaScript, matches the Python numbers) | done, 12 tests | `engine/eeg_*.js`, `models/eeg_post_lr.json` |
| Gene/drug table + `drugLights` | done, 31 tests; **sources under re-verification** | `engine/genes.js`, `genes.json` |
| Video-sign extractor (plain data in/out, no camera needed to test) | done, 32 tests; thresholds are placeholders, not tuned on real clips | `app/src/signs/` |
| EEG model training and honest review | done | `ml/`, `reports/eeg_commentary.md` |
| Real EEG replay recording for the demo | done; from chb01, one of the 8 training patients, so **in-sample** | `app/public/demo_eeg.json` |
| Brain model (transparent cortex, GLB) | done, **private** (unlicensed source) | `assets/` (not in git) |
| Brain-preview page (neurons firing) | first version received, not yet reviewed | `brain-preview/` |
| Study notes for the team | done | `docs/study/01..06` |

## What is happening right now
- **claude-2** (a second AI agent on another PC) is working through a master list: verify every gene-table row, type-check its code, find sources for 9 more signs, build the **app in `app/`**, a threshold-tuning tool, and the pitch pack. Its files are placed and committed automatically by a script on the owner's PC. Do not edit `app/src/signs/`, `engine/` or `brain-preview/` without telling the owner: agents are writing there.
- **Manas** (another AI builder) is building the scroll-driven **marketing website** (hero: brain with neurons firing, then a genetics/protein-fold scene).
- **The owner** has not yet filmed demo clips, confirmed the hackathon rules on pre-written code, or had a clinician confirm that PNES events leave a normal EEG afterwards.
- Nothing from this work is on GitHub except the first two commits; later commits are local until the owner pushes.

## Who owns what
| Who | Owns |
|---|---|
| Owner | decisions, hackathon rules, clinician contact, filming clips, pushing to GitHub |
| claude-2 | `app/` logic, `engine/genes.*`, `app/src/signs/`, `brain-preview/`, `pitch/` |
| Manas | the marketing website |
| claude-main (this session) | the model, ledger, EEG engine, docs; limited budget, treat as finished |
| **You** | the front end: see file 2 (the owner will confirm whether you take the website, the app UI, or both) |

## Get started
1. Clone the repo and check out the branch (or ask the owner for a zip).
2. Node 22.18 or newer. Run `cd engine && node --test` (should show about 56 passing) to confirm your setup.
3. Read `docs/study/01-big-picture.md`, then file 2 and file 3 of this dossier.
4. Ask the owner for the private brain files (`assets/brain.glb`, `assets/brain_light.glb`) if you work on the hero.

# EEG model: what the numbers say (written by claude-main)

> Historical 8-patient analysis. A later 23-patient evaluation found AUROC 0.663 for relative features without baseline normalization and 0.624 with baseline normalization. Neither validates epilepsy-versus-PNES discrimination. The app no longer uses EEG in its probability; the older estimates below do not describe current app behavior.

Tables are in `eeg_review.md` (generated). Everything below is leave-one-patient-out on 8 CHB-MIT children, 4 forehead and temple channels, 56 one-hour files. Trained on the celure server.

## The headline, honestly

**Post-event slowing from a 4-channel headband is real but weak evidence.**
The model we ship to the browser (logistic regression, relative features, personal baseline) scores AUROC **0.73 +/- 0.10** on patients it never saw. Its likelihood ratios are **LR+ 2.1 (95% CI 1.5-3.0)** and **LR- 0.48 (0.30-0.64)**. In the ledger that is a nudge of about 2x, similar in size to the heart-rate-variability sign and far smaller than eyes closed (about 20-30x). The ledger already reflects this: it takes the LRs and their intervals straight from this run.

It flagged 31 of 42 post-seizure periods (at least half the windows above threshold).

## Findings worth knowing for the pitch

1. **A personal baseline roughly doubles the evidence.** Using 5 calm minutes per person to centre and scale the features lifts the likelihood ratio LR+ from about 1.0-1.6 to about 2.1-2.7 for the logistic regression, and the number of post-seizure periods caught from 18-23 to 29-37 of 42. Without a baseline the main-run logistic regression is a coin flip (AUROC 0.66-0.69, LR+ 1.0-1.1). Different people, and different headbands, have very different raw amplitudes. Product consequence: the app needs a "calm baseline" step when the headband is first fitted. (The AUROC alone does not always show the gain: in the 2-minute run, relative features without baseline score 0.79 against 0.78 with it, which is within noise; the ratios and detection rate do show it.)
1b. **The signal fades with time.** Using only the first 2 minutes after the seizure as "postictal" (corrected run, `eeg_review.md`, second section), the same model reaches AUROC 0.78, LR+ 2.5 and catches 36 of 42 periods; with the 5-minute definition it is 0.73, LR+ 2.1, 31 of 42. Product consequence: put the headband on as soon as possible after the event; evidence taken later should count for less.
2. **Spread between patients is large.** Best held-out patient 0.86 (chb02), worst 0.56 (chb11) and 0.57 (chb01). With 8 patients the interval on LR+ is wide. We should say "works for some people, not others, and we cannot yet say who".
3. **Simple beats fancy here.** Gradient boosting scores 0.76 vs 0.73 for logistic regression, but the gap is smaller than the patient-to-patient spread (sd 0.07-0.10). We keep logistic regression because it is a 9-number formula that runs in the browser and can be explained on a whiteboard.
4. **Seizure detection itself is easy and driven by amplitude.** Separating "during a seizure" from baseline gives AUROC 0.89-0.92 with raw-amplitude features, but only 0.54-0.72 when amplitude is removed. The app does not use this, but it explains why the post-event task is harder: after a seizure the signal is not large or distinctive, only subtly slower.
5. **Which features carry the post-event signal.** The model weights Hjorth mobility and complexity and the slowing index most (positive), and relative beta and delta negatively. Read the coefficients in `models/eeg_post_lr.json`.

## What this model must never be used to claim

- **It has never seen a PNES event.** CHB-MIT contains only epileptic patients. The ledger entry means "post-event slowing compared with this person's own baseline", and the step from there to "so it is epileptic, not PNES" rests on the assumption that PNES events leave the EEG looking normal. We could not find a source for that assumption in our searches, so it needs a clinician to confirm before the pitch.
- Children, hospital caps, 256 Hz clinical amplifiers, not a consumer headband. The result shows the method works on real clinical EEG; it does not validate a consumer device.
- The window labels come from the clock (0-5 minutes after the seizure end), not from reading the EEG, so some "postictal" windows look normal. That adds noise, which is why the numbers are modest.

## A bug found and fixed along the way

The first "2-minute postictal window" run silently reused the 5-minute definition, because Python 3.14 starts worker processes differently ("forkserver") and a setting changed in `main()` did not reach them. It showed up as two runs with identical numbers. The setting now travels in the arguments to each worker, and a regression test (`test_post_seconds_reaches_the_workers`) covers it. The main run was never affected (it uses the default).

## Reproduce

`cd ml && python fetch_data.py && python train.py && python report.py` (on the server: `~/seizurelens`, venv `.venv`). Needs about 0.4 GB of disk and 2-3 minutes of compute per run.

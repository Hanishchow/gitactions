# 2. The EEG model: how it works and how to read its results

This is the one part of SeizureLens that is **trained**. Everything it does fits in one formula you can explain on a whiteboard.

## What we are trying to detect, and why after the event

A seizure-like event is noisy: during convulsions, muscle activity swamps a scalp EEG. After the event the person lies still and the signal is clean. After epileptic seizures the brain's rhythm often changes for minutes: the EEG slows or, after convulsive seizures, can go briefly flat (postictal generalized EEG suppression, a recognised phenomenon; see Bauer 2017, doi:10.1093/brain/aww322 and Vlachou 2022, doi:10.1111/epi.17434).

So the question for a cheap 4-sensor headband is: **is the brain in a post-event slowed state right now?**

Assumption we cannot test with our data (say it out loud, do not hide it): after a PNES event the EEG should look like a normal awake EEG. We have no PNES recordings, so we use ordinary baseline (interictal) EEG as the stand-in for "no slowing". The ledger entry is therefore "slowing vs baseline", not "epileptic vs PNES". Ask a clinician mentor to confirm the assumption.

## The data

CHB-MIT Scalp EEG (PhysioNet, open licence): children with epilepsy recorded for days at 256 Hz, with seizure start and end times marked by experts. We use 8 patients, only 4 of the 23 channels (FP1-F7, F7-T7, FP2-F8, F8-T8: forehead and temples, where a headband sits), at most 6 seizure files and 2 seizure-free files per patient.

## The pipeline, step by step

1. **Band-pass 0.5-40 Hz** (zero-phase). Removes drift and mains noise.
2. **Windows**: 4 seconds, sliding every 2 seconds. Each window is described by 11 numbers.
3. **Features** (all from `ml/features.py`):

| Feature | Meaning | What we expect after a seizure |
|---|---|---|
| `rel_delta`, `rel_theta`, `rel_alpha`, `rel_beta` | share of power in 0.5-4, 4-8, 8-13, 13-30 Hz | delta/theta up, alpha/beta down |
| `slowing_index` | (delta + theta) / (alpha + beta) | up |
| `sef90` | frequency below which 90% of the power lies | down |
| `hjorth_mobility`, `hjorth_complexity` | how fast and how irregular the wave is | down / varies |
| `line_length` | average size of the sample-to-sample jumps | amplitude changes |
| `log_var` | log of the signal variance (raw amplitude) | amplitude changes |
| `delta_asym` | left versus right delta power | rises if the seizure was one-sided |

4. **Labels** from the expert seizure times: ictal (during), postictal (0-5 minutes after), interictal (more than 30 min after and more than 5 min before any seizure). Windows in the grey zones are thrown away so the classes are clean.
5. **Model**: logistic regression on standardised features. `p = sigmoid(intercept + sum(coef x z-score))`. Chosen because it is interpretable, tiny, and runs in the browser from a 1 KB JSON file. A gradient-boosted tree model is trained alongside as a check: if the trees do not beat the logistic regression by much, we keep the simple one.
6. **Two feature sets compared**: `all` and `relative` (drops raw amplitude, which differs between patients and between headbands). If `relative` is nearly as good, it is the better choice for a different device.

## How we test it honestly

**Leave-one-patient-out (LOPO).** Train on 7 patients, test on the 8th, repeat 8 times. Windows from one seizure look alike, so a random split would let the model "recognise the patient" and report fantasy accuracy. LOPO asks the real question: does it work on someone it has never seen?

Metrics, in plain words:
- **AUROC**: if you pick one postictal window and one baseline window at random, how often does the model score the postictal one higher? 0.5 = coin flip, 1.0 = perfect. Reported per held-out patient, so you see the worst case too.
- **Sensitivity / specificity** at a threshold picked on the training patients only.
- **Likelihood ratios** LR+ = sens / (1 - spec) and LR- = (1 - sens) / spec, with a 95% interval from re-sampling patients. These are the numbers the ledger uses.
- **Event detection**: of all post-seizure periods, in how many did at least half the windows get flagged?

## Results

Full tables: `reports/eeg_review.md`. Interpretation: `reports/eeg_commentary.md`. The numbers to remember (8 held-out patients, postictal = 0-5 min after the seizure):

| Question | Answer |
|---|---|
| Shipped model | logistic regression, 9 relative features, personal baseline |
| AUROC on unseen patients | **0.73 +/- 0.10** (best patient 0.86, worst 0.56) |
| Sensitivity / specificity | 0.67 / 0.68 |
| Likelihood ratios | **LR+ 2.1 (1.5-3.0), LR- 0.48 (0.30-0.64)**: a nudge of about 2x, not a verdict |
| Post-seizure periods flagged | 31 of 42 |
| Without a personal baseline | AUROC 0.66-0.69, LR+ about 1.0-1.1: **no better than chance** in the main run. This is why the app needs a calm-baseline step |
| Only the first 2 minutes after the seizure | the signal is stronger (AUROC 0.78, LR+ 2.5, 36 of 42 periods caught): put the headband on quickly |
| Fancier model (gradient boosting) | 0.76: within the patient-to-patient spread, so we keep the explainable one |

Read it like this: the EEG sign is a real but weak piece of evidence. In the ledger it moves the probability about as much as the heart-rate sign, and far less than eye closure.

## How the app turns windows into one sign (final build)

The ledger needs one answer for the whole recording, not 199 window scores. The rule (`app/src/eegPipeline.ts`, tested in `app/tests/eeg.test.ts`):

- Use the 4-second windows that start after the headband went on and end within 120 seconds of that moment.
- **Present** if at least 50% of them are flagged (the model's own event-level rule), **absent** if fewer than 25%, **borderline** in between. Borderline, and fewer than 10 windows, add nothing to the probability.
- Headband on more than 5 minutes after the event: a warning, because the model was trained on the first 5 minutes.
- Present uses LR+ 2.08 and absent LR- 0.48 from the leave-one-patient-out result, through `toLedgerSign`.

The 25% band was added after the replayed demo recording came out at 44%; without it that would have been called "absent" and would have pushed the probability the wrong way. It is a design choice, not a validated threshold.

What the replayed recording (event `chb01_03`, baseline `chb01_01`, seizure 96-136 s) gives, all deterministic:

| Period | Windows flagged |
|---|---|
| before the seizure, 0-90 s | 0 of 44 |
| during the seizure, 96-136 s | 10 of 19 |
| the 2 minutes after it, 136-256 s | 26 of 59 (44%): borderline |
| 256-400 s | 0 of 71 |

Every window from 120 to 160 s is flagged and none from 200 s on, so the recording **does** show slowing after the seizure that fades within about a minute, but not enough of the two minutes to pass the 50% rule. With the headband put on 30 seconds late the share falls to 19% ("absent"). One replayed example shows that the pipeline runs; it says nothing about accuracy.

**Say this next to the replay: it is in-sample.** The recording is from patient `chb01`, one of the eight patients the shipped model was trained on (`ml/fetch_data.py`). So the clear slowing it shows is not a test of the model. When chb01 was held out, the model scored an AUROC of 0.57 (second-worst of the 8) and caught 2 of 6 seizures (`reports/eeg_review.md`). The app shows this sentence on the EEG step and in the report.

## Limits (all of these go in the pitch)

- Children's data, hospital EEG caps, not a consumer headband. A different device has different noise, so the model is a demonstration, not a validated product.
- Only 8 patients and few seizures each: wide error bars.
- Only epileptic patients: it cannot learn what PNES looks like.
- Window labels come from the clock (0-5 minutes after the seizure end), not from looking at the EEG, so some "postictal" windows may look normal. That makes the task harder, not easier.

## Check yourself

1. Why is random splitting of windows wrong, and what does LOPO fix?
2. What does AUROC 0.5 mean? What would 0.9 on one patient and 0.55 on another tell you?
3. Why use logistic regression when a bigger model might score higher?
4. Why throw away the windows 5-30 minutes after a seizure?
5. What claim can the ledger make from this model, and what claim must it never make?

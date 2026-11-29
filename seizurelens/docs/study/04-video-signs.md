# 4. Video signs: what we measure and how

The video step is **rules, not a trained network**. We measure signs that clinicians already use and give some of them weights from published studies. Our own contribution is the measuring, not the weights.

## Why video at all

Epilepsy experts watching smartphone videos predicted the video-EEG diagnosis of epileptic seizures correctly 89.1% of the time (95% CI 84.2-92.9, specificity 93.3%), and adding the video to history and examination raised correct diagnoses from 78.6% to 95.2% (Tatum 2020, JAMA Neurology, doi:10.1001/jamaneurol.2019.4785). 44 patients: 11 epileptic, 30 PNES, 3 physiological. That study used human experts; we are automating the first look, not claiming expert accuracy.

## The signs, and how each is measured (MediaPipe, in the browser)

| Sign | Measured from | Output | Goes into the ledger as |
|---|---|---|---|
| Eyes closed / open | FaceLandmarker blendshapes `eyeBlinkLeft`, `eyeBlinkRight`: fraction of event time with both above ~0.5 | true if closed for most of the event, false if open for most, **unknown** if the face is hidden or turned away | `eyes_closed` (quantitative, Chung 2006) |
| Side-to-side head movement | head yaw from the face transformation matrix; count sign changes of yaw velocity | true / false / unknown | qualitative `side_to_side_head_movement` |
| Rhythmic jerking | speed of wrists and ankles from PoseLandmarker; strength of the autocorrelation peak between 1 and 8 Hz | rhythm score 0-1 | shown in the report; not in the ledger (no LR) |
| Asynchronous movements | cross-correlation between left and right limb speed; low and unsteady correlation = asynchronous | true / false / unknown | qualitative `asynchronous_movements` |
| Duration | first to last frame with motion above a threshold | seconds | qualitative `long_duration`: **not reported** while `longDurationSeconds` is null (no cited cutoff; the only quantitative data found chose its own cut-off, see `lr_candidates.md`). The 5-minute emergency banner uses the event clock instead (ILAE 2015) |
| Fluctuating course | motion energy rising and falling in bursts | true / false | qualitative `fluctuating_course` |

Rule for every sign: **unknown is a valid answer.** If tracking confidence is low the sign is `unknown` and contributes nothing. The app must never guess.

## What is built, and where it differs from the literature

- `extractSigns` (`app/src/signs/`) takes plain arrays and returns the five signs, a duration, a rhythm score and a note for every unknown. 32 tests with synthetic series. `toLedgerObservations` drops the unknowns before the ledger sees them.
- **Eye closure.** Chung 2006 counts eyes that stay closed during the seizure, as seen by clinicians on video-EEG. The extractor says "closed" when both blink scores are above 0.5 in at least 70% of the frames that have a usable face, and "unknown" when the face is usable in fewer than half the frames. That approximates the same idea, so the likelihood ratio transfers only roughly.
- **Head movement.** A turn-back counts once the head has swung back 5 degrees; 6 or more per 10 seconds is "yes", 2 or fewer "no", in between "unknown".
- **Limbs.** Left-right speed correlation at zero lag, on frames where at least one side moves; below 0.3 asynchronous, 0.6 or above in step, in between unknown.
- The camera and upload path (MediaPipe) is type-checked and its conversions are unit-tested, but it has never run on a real video. Every threshold is a placeholder; none has been tuned on real clips.

## Thresholds: placeholders, and how we would tune them honestly

None of this has been done yet: the shipped thresholds are placeholders, and no real clips have been used.

1. The plan is to film 2-3 acted clips (see `app/tools/FILMING-GUIDE.md`; one epileptic-like, one PNES-like, with a teammate acting from the published descriptions).
2. Set thresholds on those clips so the signs match what was acted, with `app/tools/tune.html` (plots, sliders, JSON export). This would prove the pipeline measures what we think it measures.
3. Say plainly that these are acted clips, not patients, so they would show the machinery works and nothing about clinical accuracy.

## Check yourself

1. Why is `unknown` safer than a best guess for a sign that can change the diagnosis?
2. Why do we put eye closure in the ledger as a number but head movement only as a note?
3. What does the Tatum result say, and what does it not say about our app?
4. Name two ways the camera angle could break the eye-closure measurement.

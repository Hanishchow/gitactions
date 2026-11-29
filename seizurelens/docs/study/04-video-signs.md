# 4. Video signs: what we measure and how

The video step is **rules, not a trained network**. No public dataset of labelled PNES videos exists, so we measure signs that clinicians already use and give each the weight a paper measured. Our own contribution is the measuring, not the weights.

## Why video at all

Smartphone videos reviewed by epilepsy experts gave the right diagnosis 89.1% of the time (95% CI 84.2-92.9), and adding the video to history and examination raised correct diagnoses from 78.6% to 95.2% (Tatum 2020, JAMA Neurology, doi:10.1001/jamaneurol.2019.4785). 44 patients: 11 epileptic, 30 PNES, 3 physiological. That study used human experts; we are automating the first look, not claiming expert accuracy.

## The signs, and how each is measured (MediaPipe, in the browser)

| Sign | Measured from | Output | Goes into the ledger as |
|---|---|---|---|
| Eyes closed / open | FaceLandmarker blendshapes `eyeBlinkLeft`, `eyeBlinkRight`: fraction of event time with both above ~0.5 | true if closed for most of the event, false if open for most, **unknown** if the face is hidden or turned away | `eyes_closed` (quantitative, Chung 2006) |
| Side-to-side head movement | head yaw from the face transformation matrix; count sign changes of yaw velocity | true / false / unknown | qualitative `side_to_side_head_movement` |
| Rhythmic jerking | speed of wrists and ankles from PoseLandmarker; strength of the autocorrelation peak between 1 and 8 Hz | rhythm score 0-1 | shown in the report; not in the ledger (no LR) |
| Asynchronous movements | cross-correlation between left and right limb speed; low and unsteady correlation = asynchronous | true / false / unknown | qualitative `asynchronous_movements` |
| Duration | first to last frame with motion above a threshold | seconds | qualitative `long_duration` (the threshold comes from the literature, to confirm); also drives the 5-minute emergency banner |
| Fluctuating course | motion energy rising and falling in bursts | true / false | qualitative `fluctuating_course` |

Rule for every sign: **unknown is a valid answer.** If tracking confidence is low the sign is `unknown` and contributes nothing. The app must never guess.

## Thresholds: how we tune them honestly

1. Film 2-3 acted clips (one epileptic-like, one PNES-like, with a teammate acting from the published descriptions).
2. Set thresholds so the signs match what we acted. This proves the pipeline measures what we think it measures.
3. Say plainly that these are acted clips, not patients, so they show the machinery works and nothing about clinical accuracy.

## Check yourself

1. Why is `unknown` safer than a best guess for a sign that can change the diagnosis?
2. Why do we put eye closure in the ledger as a number but head movement only as a note?
3. What does the Tatum result say, and what does it not say about our app?
4. Name two ways the camera angle could break the eye-closure measurement.

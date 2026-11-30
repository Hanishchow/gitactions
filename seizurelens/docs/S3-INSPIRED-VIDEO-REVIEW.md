# Structured video review: research prompt

This is an independently written review template inspired by the one-feature-per-question and structured-answer layout in the [Seizure-Semiology-Suite repository](https://github.com/LinaZhangUCLA/SeizureSemiologySuite). It does not use its pretrained weights or reproduce its training data. The current website does not automatically run this review.

## Instructions for a future reviewer or vision model

Review only footage the user is authorized to use. Treat the footage as an experimental observation, not a diagnosis. First identify the human-supplied event start and end times. If they are unavailable or unclear, mark event-specific observations unknown. Do not infer a sign from before or after the event, a still frame alone when motion is required, or an obscured body part. Say unknown when evidence is insufficient; do not force a yes/no answer.

Consider each question independently within the annotated event:

1. **Eyes closed:** Are both eyes visibly closed during the event? If the eyes are obscured, only intermittently visible, or the interval is unclear, answer unknown.
2. **Head movement:** Is repeated side-to-side head movement visible? A single turn is not enough; mark unknown when motion cannot be assessed.
3. **Limb timing:** Are movements of the left and right limbs visibly out of step? If both sides cannot be seen, answer unknown.
4. **Fluctuating movement:** Does visible movement occur in distinct bursts with pauses during the event? If a clip is partial or too short to judge, answer unknown.

For each feature return JSON in this shape, using seconds relative to the beginning of the clip. Evidence should be a brief factual observation, not a diagnosis or invented confidence percentage.

```json
{
  "event_window": {"start_seconds": null, "end_seconds": null, "source": "not supplied"},
  "observations": [
    {"feature": "eyes_closed", "answer": "unknown", "start_seconds": null, "end_seconds": null, "evidence": "Event boundaries not supplied."},
    {"feature": "side_to_side_head_movement", "answer": "unknown", "start_seconds": null, "end_seconds": null, "evidence": "Not assessed."},
    {"feature": "asynchronous_movements", "answer": "unknown", "start_seconds": null, "end_seconds": null, "evidence": "Not assessed."},
    {"feature": "fluctuating_course", "answer": "unknown", "start_seconds": null, "end_seconds": null, "evidence": "Not assessed."}
  ],
  "limitations": ["Experimental observation; not validated for clinical decisions."]
}
```

Allowed answers: `yes`, `no`, `unknown`. Do not diagnose epilepsy or PNES, choose medication, or insert observations into the probability automatically. A clinician should review any research observations. Temporal resolution and frame sampling can miss brief or rapidly evolving movements.

## Evaluation before integration

Compare both the rule-based extractor and the future model reviewer against independent labels for the same event-windowed videos. Report per-feature sensitivity, specificity, unknown rate, patient-clustered uncertainty, and error examples. Keep participants separated across any development and evaluation sets. No real-video performance claim follows from this template alone.

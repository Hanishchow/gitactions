# One-minute judge walkthrough

**Open on the example case.** “A seizure-like event ends. A family has a video, but the clinician has incomplete and sometimes conflicting information. SeizureLens puts those observations in one place.”

**Select Explore the evidence.** “In this synthetic example, sustained eye closure and a reported side-of-tongue bite point in different directions. The ledger shows each source and a wide range; it explicitly flags the conflict and recommends video-EEG. The estimate depends on the clinician's chosen starting probability and simplifying assumptions, so it isn't a diagnosis.”

**Open Genetics, then Report.** “A lab-reported variant can be checked against a small, sourced set of gene–drug rules. The report brings the evidence and limitations together. No flag does not mean a drug is safe.”

**If asked about EEG:** “The replay is experimental and is excluded from the probability. It uses an in-sample recording from a model trained on epilepsy EEG, and it has not been validated against PNES.”

**Close:** “Our next step is clinician review and validation using consented, appropriately labelled recordings. This is a prototype, not a medical device.”

## Before presenting

- Use the built-in synthetic example; the camera and upload paths have not been validated on real video.
- Start with the example already loaded. The header displays the current estimate and marks disagreements.
- Avoid claiming that the range is a validated patient-specific confidence interval, that the model diagnoses, or that the gene table makes prescribing decisions.
- If the replay or network is unavailable, skip EEG: the evidence and genetics example can be shown without it.

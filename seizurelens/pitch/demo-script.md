# Demo script: 3 minutes, one case, start to finish

> Historical draft: not a validated clinical workflow. Numerical outputs are illustrative, genetics rules have not received independent clinical sign-off, and the real video and hardware paths are unvalidated. Check `docs/VALIDATION-AND-HOSTILE-QA.md` for current limitations before presenting.

One case, the **conflict example**, run through the app's built-in **demo case**. No camera, no internet, no model files needed. Practise it twice with a timer.

**Before you start** (30 seconds, off stage): open the built app (`npm run dev`, or `dist/` on any static server) at the first step, prior at 50%. Check the header says "Example case, not patient data". Screen at normal zoom, dark theme. Have the Report step's print preview ready only if asked.

Everything on the screen is made up or replayed. Say so out loud, once, early.

| Time | On screen | Say (about) |
|---|---|---|
| **0:00-0:20** | Step 1 **Case**. Point at the badge "Example case, not patient data", then the prior slider at 50%. | "A person has had a seizure-like event. Was it epileptic, or a psychogenic non-epileptic event? People with the second kind wait on average seven years for the right answer. This case is made up. The 50% is the doctor's starting estimate, not ours. The app never diagnoses." |
| **0:20-0:50** | Step 2 **Capture**. The demo case is selected. Show the sign table: eyes closed, head shaking, limbs out of step, bursts. Point at "Long duration: Unknown". | "A family would film this on a phone. The video is analysed inside this browser: nothing is uploaded. We measure signs doctors already use. Four are measured here. One says **Unknown**, because we have no cited cutoff for 'long', and an unknown sign adds nothing. The app never guesses." |
| **0:50-1:40** | Step 3 **Evidence**. The probability reads **39%, range 3.3% to 92.3%**. Point at the red banner "The signs disagree: video-EEG is needed." Point at the two rows: eyes closed (x0.03), bite on the side of the tongue (x21). Point at the DOI under each. | "Eyes closed pushes strongly toward non-epileptic: about thirty-fold (a likelihood ratio of 0.03), from one study. A bite on the side of the tongue pushes strongly toward epileptic, but its range is huge, from 1.3 to 345. The honest answer is not 'it is X'. It is 39%, with a range from 3 to 92, and a red banner: **the signs disagree, get a video-EEG**. Every number has its paper. The chips below are signs doctors use but nobody has a likelihood ratio for yet, so they do not change the number." |
| **1:40-2:20** | Step 4 **EEG**. Press "Run the baseline and the event replay". Waveforms appear, the seizure shaded, the copper flag strip. Point at the result card: **borderline (not used)**, 26 of 59. | "A headband with four sensors could add one clue, but this part is experimental and never enters the probability. This is a replayed public recording, not live; the label says so. The model compares the person with their own calm five minutes. After the seizure it flags windows: none before, none from about a minute after the end on, but only 44% in the two minutes the rule looks at, under our 50% bar. So the app says **borderline, not used**. It does not round it up to please us. The larger 23-patient check gives AUROC 0.663 without a baseline and 0.624 with one, so the signal is weak, and no PNES recordings have been tested. One more thing the page says: this recording is from a patient the model was trained on, so it shows the pipeline, not the accuracy." |
| **2:20-2:50** | Step 5 **Genetics**. The example "SCN1A pathogenic + HLA-B*15:02" is filled in. Point at **lamotrigine RED**, then carbamazepine RED and oxcarbazepine RED, phenytoin amber. Point at "No flag does not mean safe." | "Last, drug safety. The lab reports an SCN1A variant, the one behind Dravet syndrome. Lamotrigine is **red**: in 17 of 21 young patients it made seizures worse. This person also carries HLA-B*15:02: carbamazepine and oxcarbazepine are red, phenytoin amber, from the CPIC guideline. Every light has its paper. A variant of uncertain significance never turns a light. And no flag never means safe." |
| **2:50-3:00** | Step 6 **Report** (scroll once). | "One printable page: the number, the range, every source, and a box of what this tool will never claim. It supports a doctor. It does not diagnose. Thank you." |

## If something goes wrong

- **The page is blank or the EEG button does nothing**: reload; the EEG replay needs the bundled `demo_eeg.json` (it is part of the build). Say "this part replays a file", and carry on to genetics.
- **A judge interrupts with a question**: answer in one sentence from `qa.md`, then say "I will show that on the next screen" and keep the clock.
- **You are over time**: drop the EEG step (1:40-2:20). The story still works: conflict, then genes. Say "there is also an experimental EEG clue, not in the probability, in the report".

## What you must not say

- Not "it detects PNES" or "it detects epilepsy". Say "it organises evidence".
- Not "accurate to X%" about anything. The EEG is experimental, excluded from the probability; its larger 23-patient AUROC is 0.663 (0.624 with baseline), with no PNES validation. Video thresholds are not tuned on real clips.
- Not "approved" or "validated". It is a prototype that has not seen a patient.

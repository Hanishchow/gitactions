# SeizureLens app (the demo product)

One page with six steps: **Case, Capture, Evidence, EEG, Genetics, Report**. It supports a doctor; it does not diagnose. Vite + TypeScript, no framework, one runtime dependency (MediaPipe Tasks Vision, loaded only when someone picks "upload a clip" or "live camera"). Offline: nothing is fetched from the internet while it runs.

## Run it

```
cd app
npm install --ignore-scripts      # first time only
npm run mediapipe:copy            # first time only: copies MediaPipe's wasm files into public/
npm run dev                       # development server
npm run build                     # type-check, then a static build in dist/ (open dist/ with any static server)
npm test                          # 49 app tests + 32 sign-extractor tests
npm run dev, then open /tools/tune.html   # threshold-tuning tool (see tools/FILMING-GUIDE.md)
npm run typecheck
```

The demo case needs nothing else: no camera, no model files. The video steps need two model files described in `public/models/README.md` (binary, not in git).

## It reuses the engine, it does not copy it

| What | Imported from |
|---|---|
| probability, range, conflict, next test | `../engine/ledger.js` (`posterior`, `nextBestTest`) |
| band-pass, windows, features, baseline, model | `../engine/eeg_filter.js`, `eeg_features.js`, `eeg_model.js`, `../models/eeg_post_lr.json` |
| drug lights | `../engine/genes.js` (`drugLights`, `unusedVariants`) |
| video signs | `./src/signs/` (`extractSigns`, `toLedgerObservations`) |

`vite.config.ts` lets the dev server read the parent folder. `src/ledgerState.ts`, `eegPipeline.ts` and `genetics.ts` are thin wiring with no clinical numbers of their own.

## The steps

1. **Case.** Labelled "Example case, not patient data" for the demo. Prior slider (default 50%) with a one-line explanation; the prior is the doctor's. Privacy statement.
2. **Capture.** Coaching card. Three sources: the **demo case** (default; a made-up 90-second event run through the real sign extractor), an **uploaded clip**, or the **live camera**; the last two run MediaPipe in the browser (FaceLandmarker blendshapes and transformation matrix, PoseLandmarker) and feed `extractSigns`. An event clock shows the **5-minute emergency banner** (ILAE 2015, doi:10.1111/epi.13121) and starts the **prolactin countdown** (blood drawn 10 to 20 minutes after the event).
3. **Evidence.** Probability with its range drawn as a bar, contributions sorted by weight with their sources and uncertainty, a conflict banner ("the signs disagree: video-EEG is needed"), qualitative signs as chips, the next-best-test box, and hand entry (yes, no, unknown) for the other signs.
4. **EEG.** Labelled "Replayed example recording (CHB-MIT, PhysioNet), not live." The 300-second calm baseline and the 400-second event recording are decoded, band-passed, cut into 4-second windows every 2 seconds, scaled against the baseline, and scored by the model. Waveforms, the seizure, the flagged windows and the 2 minutes the rule looks at are drawn. The result is shown with its caveat as an experimental screen; it is **not** entered into the probability (the ledger code deliberately skips `eeg_post_slowing`). A slider sets when the headband went on; later than 5 minutes shows a warning, because the model was trained on the first 5 minutes.
5. **Genetics.** Paste lab-called variants and HLA results, or press an example button. Only `verified: true` rows count. Always shows "No flag does not mean safe". Variants of uncertain significance never flag.
6. **Report.** A print-ready page: case, probability and range, every contribution with its DOI, the EEG step with its caveat, genetics, a "what this tool will never claim" box, the sources list, "not a medical device". Use the browser's print.

## The EEG decision rule (experimental; it never changes the probability)

The rule only decides what the EEG step displays. No EEG state — present, absent, borderline or unknown — enters the probability.

- Windows that start after the headband went on and end within 120 seconds of it are used (59 windows when the headband goes on at the end of the event).
- **Present** if at least 50% of them are flagged by the model (the model's own event-level rule from `docs/study/02-eeg-model.md`).
- **Absent** if fewer than 25% are flagged.
- **Borderline** in between: shown, but **adds nothing** to the probability. The 25% band was added after the demo recording came out at 44%; it is a design choice, not a validated one. Without it, 44% would have been called "absent".
- Fewer than 10 windows: no result.

What the demo recording shows (all deterministic, asserted in `tests/eeg.test.ts`): 0 of 44 windows flagged before the seizure, 10 of 19 during it, 26 of 59 (44%) in the first 2 minutes after it, 0 of 71 from 256 s on. The flags are concentrated in the first minute after the seizure (windows from 120 to 160 s are all flagged, none from 200 s on). So the recording **does** show a difference between after-event and calm windows, but at the rule's threshold of 50% it is **borderline**, not "present". If the headband goes on 30 seconds after the end the share drops to 19% ("absent"): the signal fades quickly in this example. This is the point of "put the headband on fast", and also a reminder that one replayed example proves the pipeline runs, nothing about accuracy.

## Honest limits

- The replayed recording is from patient chb01, one of the 8 patients the shipped model was trained on: **in-sample, not a test**. Held out, chb01 scored AUROC 0.57 (second-worst) and 2 of 6 seizures were caught. The EEG step and the report say so.
- The EEG model has seen only epileptic patients (CHB-MIT) and has **no PNES validation**. Its output is "post-event slowing versus this person's own calm baseline"; the 8-patient run gave a likelihood ratio of about 2 (1.5 to 3.0), but it is excluded from the probability. A larger 23-patient relative model reached AUROC 0.663 without normalization and 0.624 with baseline normalization: weak, and the baseline did not improve it. It never says "this is PNES". It assumes a PNES event leaves a normal EEG afterwards, which a clinician must confirm.
- Video signs are rules with placeholder thresholds; they have not been tuned on real clips (see `tools/tune.html`).
- The MediaPipe code path (upload, camera) was **type-checked and unit-tested for its conversions, but never run on a real video here**: no camera, no clips and no model files were available.
- Not a medical device; not validated in patients.

## Layout

```
index.html  vite.config.ts  tsconfig.json  package.json
src/        main.ts (page shell, stepper, clocks)  views.ts (the six steps)  ledgerState.ts  eegPipeline.ts  eegDraw.ts
            genetics.ts  report.ts  sampler.ts  demoCase.ts  clock.ts  texts.ts  dom.ts  styles.css
            signs/ (video-sign extractor, with its own tests)
public/     demo_eeg.json (replayed recording)   models/ (put the .task files here)
tests/      ledger  eeg  genetics  report  sampler  inspect
tools/      copy-mediapipe.mjs  tune.html + tune.ts (threshold tuning)  FILMING-GUIDE.md
```

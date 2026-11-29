# SeizureLens site

The marketing and demo site: a scroll-driven transparent brain with neurons firing, a genetics scene, the evidence ledger as an interactive workbench with a **video-upload and outcomes** area, the experimental EEG replay, drug-safety lights, an honest progress timeline, limits and sources. Static, offline, no build step, no network calls at runtime. It supports a doctor; it never diagnoses.

## Run it

```
cd site
npm install            # installs three@0.187.0 (dev only)
npm run setup          # copies the engine files, the EEG replay and three.js into the site folder
npm start              # http://127.0.0.1:8790/
npm test               # 27 tests
```

It cannot run from `file://` (browsers block ES modules and fetches there). Any static server works: the folder is the site.

## The brain model is private: do not publish it

`assets/models/brain.glb` and `brain_light.glb` come from a source mesh **with no licence**. They are git-ignored and must not be committed, uploaded or deployed without the owner's go-ahead. **The site works without them**: if the file is missing, a schematic two-lobe shape is drawn instead (the neurons, sensors and EEG are unchanged). So a public build can simply leave `assets/models/` empty. To use the real mesh locally, copy the two files from `brain-preview/assets/` into `site/assets/models/`.

## What is on the page

| Section | What it is | Where the numbers come from |
|---|---|---|
| Hero | Scroll scrubs one number (progress 0..1): neurons fade in and fire, two sensor pads dock on the temples, EEG traces stream, the result chip says the EEG is experimental and not used. Labelled "Illustration". | Procedural; traces are made up (`js/hero/`) |
| Gene scene | The picture dissolves into DNA letters, a bracket reads codons, the amino-acid chain folds. Labelled "Illustration", with the required caption. | `js/lib/gene-fold.js`; the sequence is made up |
| Problem | Four statistics, each with its DOI | `js/content.js` (from the front-end dossier) |
| How it works | The pipeline, with the EEG drawn as a dashed "shown, never counted" input | |
| **Try it** | Example case, **your clip** (upload placeholder), live camera (placeholder). Signs as Yes / No / Unknown, a prior slider, the outcome (probability, range bar, conflict banner, contributions with DOIs, next best test), the event clock (5-minute emergency, prolactin window), a print report | `vendor/engine/ledger.js` = `engine/ledger.js` |
| EEG | The real CHB-MIT recording through the engine pipeline in the browser; headband-delay slider; decision card. **Experimental, not used in the probability, in-sample.** | `vendor/engine/eeg_*.js`, `data/demo_eeg.json` |
| Genetics | Presets for a lab report, drug lights with reasons and DOIs | `vendor/engine/genes.js` + `genes.json` |
| Progress, Limits, Sources | What is done and what needs a person; what it will never claim; every DOI | `js/content.js` |

## The upload placeholder and how to make it real

Choosing a clip previews it through an object URL. **Nothing is uploaded**; there is no network call. The four pipeline steps (clip, landmarks, signs, ledger) show their state. Until an analyser is connected, a person watches the clip and marks the signs; the ledger answers exactly as it would for measured signs.

To connect the real analyser (the app's MediaPipe sign extractor), define this before the page script runs, or from the app bundle:

```js
window.SeizureLensAnalyzer = {
  // file: the File the person chose. Returns the signs it measured; null means unknown (unknown changes nothing).
  async analyse(file, { onProgress }) {
    return { observations: { eyes_closed: true, side_to_side_head_movement: true, asynchronous_movements: null,
                             long_duration: null, fluctuating_course: true }, notes: ['...'] };
  },
};
```

When it exists, "Analyse in this browser" is enabled; its result is shown as **measured** and a hand entry still overrides it. Ids the ledger does not know, and the EEG, are ignored (tested). The camera and upload paths have **never been run on a real video**; do not claim otherwise.

## Rules the code enforces (see `tests/site.test.js`)

- The five ledger fixtures of the front-end dossier (39.1%, 95.4%, 2.9%, 99.7%, 52.3%) are reproduced through the workbench's own state.
- **The EEG can never move the probability**, whatever is passed in.
- Every statistic carries a DOI that links to doi.org; no duplicate DOIs; required sentences are present exactly; forbidden claims ("AI-powered", "FDA cleared", "detects PNES", "is safe") never appear.
- No network calls and no third-party URLs: only doi.org, the repository link and XML namespaces. System fonts only.
- The vendored engine files are exactly what `engine/` gives today (`npm run sync` after the engine changes).

## Design

Editorial black-and-white with one copper signal colour: a large serif for headlines, a quiet sans for text, mono for data, hairlines instead of shadows, alternating ink and bone sections. The palette is the dossier's ("clinical observatory": ink `#0b0f14`, bone-white text, copper `#c0764a` for signal, dusty red only for conflict and emergency). Uncertainty is a designed object: every number is drawn with its range. The reference was the editorial black-and-white portfolio style of the Kai Marlow Framer template (chosen over the colourful, playful Creatie, which does not suit a clinical tool). It was reworked from scratch: no template code, copy or assets are used.

Accessibility: skip link, keyboard-operable tabs and radio groups, real labels, visible focus, `prefers-reduced-motion` freezes the scenes at a readable still and shows the content statically. Layout checked at 375 px with no horizontal scroll.

## Files

```
index.html  css/site.css
js/main.js  render.js  content.js (all the copy)  hero.js  gene-scene.js  workbench.js  eeg-replay.js  genes-ui.js
js/hero/    voxel.js neurons.js shaders.js eeg.js timeline.js   (from brain-preview)
js/lib/     pure logic with tests: workbench-model, upload-rules, clock, gene-fold, eeg-decision, eeg-pipeline, report, format, dom
vendor/engine/  copies of engine/*.js (committed)      vendor/three/  three.js r187, MIT (git-ignored, from npm)
data/       demo_eeg.json (git-ignored, copied by setup)      assets/models/  private brain meshes (git-ignored)
tools/      serve.mjs  sync-engine.mjs  vendor-three.mjs        tests/  site.test.js
```

## Known limits

- The video analyser is a plug-in point, not part of this build; the camera is a placeholder.
- The hero needs WebGL; without it the rest of the page works and says so.
- The first load fetches the module graph plus the brain mesh (about 1.2 MB, 0.5 MB on phones); the replay file (1.9 MB) loads only when its button is pressed.
- Nothing here is clinically validated. The page says so.

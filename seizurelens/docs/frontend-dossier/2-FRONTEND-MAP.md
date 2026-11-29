# SeizureLens: front-end map (file 2 of 3)

What to build, how the pieces connect, and which existing code to call. Rule: **import the logic from `engine/` and `app/src/signs/`; never re-implement the maths in the UI.**

## 1. Two surfaces (confirm your part with the owner)
| Surface | Purpose | Built by | Notes |
|---|---|---|---|
| **Website** (story) | cinematic scroll page for judges: hero brain + neurons, EEG sensors, genetics scene, then the problem/how/limits/sources | Manas (AI builder) draft; you polish or take over | static, no backend |
| **App** (working demo) | the real tool: ledger, EEG replay, genetics, report | claude-2 (logic and a first UI in `app/`); you can own the UI layer | must work offline in "demo mode" with no camera |

Suggested split: you own the website and the visual layer (brain, motion, report print styling); claude-2 owns app logic. Agree it with the owner before you start; both write into the repo.

## 2. Screen / section map
### Website (single page, scroll-driven)
```
S1 HERO        sticky stage, scroll scrubs an animation: transparent brain, neurons firing in a cascade,
               2 sensor pads dock on the temples, EEG traces stream, result chip "Post-event slowing:
               experimental result. Not used in the probability." (labelled "replayed example")
S2 GENETICS    brain dissolves into A/C/G/T, codon scan, amino-acid chain folds, badge
               "Variant matched: SCN1A -> avoid lamotrigine (example)". Caption: "Illustrative fold;
               SeizureLens does not predict protein structure."
S3 PROBLEM     4 numbers with sources (file 3)
S4 HOW IT WORKS  the pipeline diagram (file 1)
S5 LEDGER DEMO interactive: toggle signs, watch probability + range + conflict banner (uses engine/ledger.js)
S6 EEG HONESTY experimental, excluded from probability; 8-patient replay in-sample; 23-patient AUROC 0.663 (0.624 with baseline; weak, baseline did not help); never saw PNES
S7 GENETICS    gene/drug examples, "no flag is not safe"
S8 LIMITS      "what SeizureLens will never claim"
S9 SOURCES     DOI list, repo link, credits and licences, footer "not a medical device"
```
Hero starting point: `brain-preview/` (Three.js: neurons, shaders, timeline, `setProgress(t)`), received from claude-2 and unreviewed; a design plan from Manas exists (palette "clinical observatory").

### App (stepper)
```
0 CASE        banner "Example case, not patient data"; prior slider (default 50%); privacy line
1 CAPTURE     coaching card; source = Demo case (default) | upload clip | live camera;
              5-minute emergency banner while an event timer runs
2 LEDGER      probability + range bar; contributions (sorted by weight, DOI links, uncertainty);
              conflict banner; qualitative chips; next-best-test box; prolactin countdown 10-20 min
3 EEG         "calm baseline" replay (300 s) -> "event" replay -> slowing decision -> shown as experimental (not added to the probability)
4 GENETICS    paste/select lab-called variants -> drug table with green/amber/red + reasons + DOIs
5 REPORT      print-ready page: everything above + sources + "not a medical device"
```

## 3. Components (suggested names)
`LedgerPanel` (inputs: prior, observations → posterior), `ProbabilityBar` (value + interval), `ContributionRow` (label, LR, uncertainty, DOI), `ConflictBanner`, `QualitativeChips`, `NextTestCard` (+ `Countdown`), `EmergencyBanner`, `SignToggle` (tri-state: yes / no / unknown), `WaveformCanvas` (4 channels), `SlowingMeter`, `BaselineStage`, `VariantInput`, `DrugTable`, `LightBadge`, `ReportView`, `SourceLink`, `ExampleBadge` ("Example data" label, used everywhere), `BrainStage` (WebGL, `setProgress(t)`).

## 4. Module map: what to import
All plain ES modules, no dependencies, Node 22.18+ or any bundler.

| Module | Call | Returns |
|---|---|---|
| `engine/ledger.js` | `posterior({prior=0.5, observations, custom})` | `{probEpileptic, interval:[lo,hi], logOdds, contributions:[{id,label,group,logLR,lr,sd,source,ci}], qualitative:[{id,label,favours,source}], conflict, warnings}` |
| | `nextBestTest(result, done=[])` | `[{test:'video_eeg'\|'prolactin', reason, expectedInfoGain?}]` |
| | `SIGNS` | the sign table (labels, sources) |
| `engine/eeg_filter.js` | `bandpass(x4)` | 0.5-40 Hz zero-phase filter of 4 channels |
| `engine/eeg_features.js` | `windows(x, fs, winS=4, stepS=2)` -> `windowFeatures(w, fs)` | `{start, window}` / 11 features |
| `engine/eeg_model.js` | `baselineStats(featureObjects)`, `predictPost(model, features, stats)` | `{median, iqr}` / `{probability, flag}` |
| | `toLedgerSign(model)` | a `custom` sign for `posterior()` (id `eeg_post_slowing`); exported, but the app filters it out of the probability |
| `models/eeg_post_lr.json` | the trained 8-patient replay model | threshold 0.47, LR+ 2.1 (CI 1.5-3.0), LR- 0.48 (0.30-0.64); experimental, not used in the probability |
| `engine/genes.js` | `drugLights([{gene, classification, zygosity?}])` | `{[drug]: {light:'green'\|'amber'\|'red', favoured, conflict, matched, reasons}}` |
| | `engine/genes.json` rows | show only `verified: true`; see `engine/genes.test.js` for example inputs |
| `app/src/signs/` | `extractSigns(FrameSample[], config?)` -> `toLedgerObservations(report)` | `{observations, durationSeconds, rhythmScore, notes}` |

**Observations** passed to `posterior`: `true` / `false` / `undefined` or `null` = not observed. Ledger sign ids: `eyes_closed`, `lateral_tongue_bite`, `prolactin_raised`, `hrv_csi_high`, plus the EEG custom sign (exported for the engine, but the app deliberately excludes `eeg_post_slowing`). Qualitative ids (chips only, never scored): `long_duration`, `fluctuating_course`, `asynchronous_movements`, `pelvic_thrusting`, `side_to_side_head_movement`, `ictal_crying`, `memory_of_event`, `no_postictal_confusion`, `postictal_stertorous_breathing`. The video extractor produces five of them: `eyes_closed`, `side_to_side_head_movement`, `asynchronous_movements`, `long_duration`, `fluctuating_course`.

## 5. Data flow and state
```
store = { prior, observations{...}, eeg:{ baselineStats, windows[], slowing:true|false|null },
          variants[], example:true }
signs/genes producers  ──►  store  ──►  posterior(store)  ──►  UI   (pure function: recompute on every change)
EEG producer ──► store.eeg ──► EEG screen only (excluded from posterior)
```
Keep `posterior` and `drugLights` calls pure and cheap (microseconds); recompute on each change. Highlight changed outputs briefly; no bouncing or celebratory motion.

## 6. Test fixtures you must reproduce (prior 50% unless stated)
EEG is excluded from the probability, so the app's fixtures below ignore it; `app/tests/ledger.test.ts` also asserts that EEG present or absent does not change these numbers.

| Input | Result |
|---|---|
| eyes closed + side-of-tongue bite | **39.1%** (range 3.3-92.3), conflict banner on |
| eyes open alone | 95.4% (86.0-98.6) |
| eyes closed alone | 2.9% (1.2-7.0) |
| eyes open + prolactin raised (EEG ignored) | 99.7% (98.5-99.9) |
| prior 30%, tongue bite absent, HRV high (EEG ignored) | 52.3% (25.2-78.1) |
Sample code: `import { posterior } from './engine/ledger.js'; posterior({observations:{eyes_closed:true, lateral_tongue_bite:true}})`.

## 7. The demo EEG file (`app/public/demo_eeg.json`)
JSON with `fs` 256, `channels` [FP1-F7, F7-T7, FP2-F8, F8-T8], `baseline` (300 s, seizure-free) and `event` (400 s; seizure at 96-136 s). Each `data` entry is a base64 string per channel of **int16 little-endian**, multiply by `scale_uv_per_unit` (0.1) for microvolts. Replay at real time or faster. Label it everywhere: "Replayed example recording (CHB-MIT, PhysioNet), not live". Pipeline: decode -> `bandpass` -> `windows` -> `windowFeatures` -> `baselineStats` (from the baseline windows) -> `predictPost` on event windows. This result is displayed only; it is never passed to `posterior`. Model rule: evidence applies to windows up to 5 minutes after the event; show a warning outside that.

## 8. Assets
| Asset | Where | Rule |
|---|---|---|
| `brain.glb` (48k triangles), `brain_light.glb` (20k, phones) | `assets/` **not in git** | **private**: source mesh is unlicensed. Do not commit, upload or ship in a public build without the owner's OK. Y up, front +Z, centred, 2 units long, objects `cortex_left`, `cortex_right`, bounds x ±0.8, y ±0.75, z ±1 |
| MediaPipe `.task` files | download from Google (Apache-2.0) | binary, keep out of git, load locally, never from a CDN |
| `demo_eeg.json` | in repo | public dataset, credit it |

## 9. Design and quality rules
- Palette suggestion: ink `#0b0f14`, bone-white text, copper `#c0764a` for active signal, dusty red only for conflict/emergency. No neon gradients; soft glow on firing pulses only. System font stack, tabular numerals for data.
- Uncertainty is a designed object: always draw the range with the number.
- Static site: no backend, no analytics, no CDN or network calls at runtime; bundle everything.
- Accessibility: keyboard operable (tri-state toggles as segmented controls), real labels, contrast, `prefers-reduced-motion` freezes the scene to a readable still, content stays fully available.
- Performance: 60 fps on a mid laptop; use `brain_light.glb` below about 768 px; first load under about 10 MB; lazy-load the 3D stage.
- Every statistic links to its DOI (file 3).

## 10. Commands and layout
```
engine/   ledger.js genes.js eeg_*.js + tests        cd engine && node --test   (about 56 pass)
app/      src/signs/ (done) + the UI (claude-2 building)   cd app/src/signs && node --test signs.test.ts
brain-preview/   Three.js hero prototype              see its README
models/ reports/ docs/study/ docs/frontend-dossier/ (this)
```
`ml/` is the Python training code: not your concern.

## 11. Your first tasks, in order
1. Run the engine tests; open `brain-preview/` and run it; note what looks good or flat.
2. Build **S5 Ledger demo** first (pure UI over `posterior`; fixtures in section 6 are your acceptance test). It is the most convincing piece for judges.
3. Build the **hero** (S1) on the brain GLB and `brain-preview/` code; wire `setProgress(t)` to scroll.
4. S2 genetics scene, then S3, S4, S6, S7, S8, S9 using the copy in file 3.
5. Print stylesheet for the report; accessibility and reduced-motion pass; performance pass.
6. Check with the owner before changing anything under `engine/`.

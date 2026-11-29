# Brain preview: a transparent brain with neurons firing

One small page that shows the look before it goes into the real website. **It is an illustration, not a clinical visualisation**, and it says so on the page.

![mid-cascade](shots/02-mid-cascade.png)

## Private-use model: do not publish

`assets/brain.glb` and `assets/brain_light.glb` come from a source mesh **with no licence**. Do not commit them to a public repo and do not upload them anywhere. `.gitignore` in this folder already excludes `*.glb`. Everything else in the folder (code, three.js under its MIT licence) is fine to share.

## Run it

You need any static file server; the page cannot run from `file://` (browsers block ES modules and the model fetch there).

```
cd brain-preview
python -m http.server 8765 --bind 127.0.0.1
```

Then open 127.0.0.1:8765 in your browser. (`npm start` runs the same command.) No install step, no CDN, no network calls at runtime: three.js r187 is bundled in `vendor/three/`.

Controls: the slider, the Play button (26 s), or scroll the page. All three set one number, progress 0..1.

URL options for tuning: `?p=0.45` start at a progress value, `?model=light` or `?model=full`, `?n=90` number of neurons, `?shell=0.6` strength of the glass.

## Lifting it into a scroll-driven page

```js
import { setProgress } from './src/main.js';   // also available as window.setProgress
setProgress(0.0)  // 0..1: camera orbit, neurons fade in, cascade, sensors dock, traces, result chip
```

`setProgress` is stateless: the same value always gives the same picture, so it is safe to call from a scroll handler and to scrub backwards. When progress changes it updates uniforms and redraws once; nothing else runs per frame. What happens when is in one table, `PHASE` in `src/timeline.js`.

| Progress | What you see |
|---|---|
| 0.00-0.12 | neurons fade in, each at its own moment |
| 0.10-0.76 | one neuron fires; activity spreads along the axons |
| 0.30-0.60 | sensor leads appear, the two pads travel in and touch the shell |
| 0.52-0.60 | EEG traces start streaming |
| 0.64-0.78 | the replayed event on both channels |
| 0.78-0.92 | traces slow and flatten |
| 0.93-0.97 | result chip: "Post-event slowing: detected. Weak evidence, about 2x." |

The camera swings 40 degrees over the whole range (-25 to +15). `prefers-reduced-motion`: the page opens on a still frame (progress 0.97), Play is disabled, transitions are off; the slider still works because the person is moving it.

## How it works

- **Glass shell** (`src/shaders.js`): both hemispheres merged into one mesh, drawn with a custom shader that replaces the `brain_glass` material. It is additive and `depthWrite` is off, so nothing needs depth sorting and nothing flickers. Faint body, a fresnel rim, and extra brightness where the surface normal changes fast (the creases), so the folds stay readable. The neurons are drawn first, the shell after them.
- **Inside test** (`src/voxel.js`): at load, the mesh is rasterised into a coarse voxel grid (0.034 units per cell). Along each of the three axes a line is cast through every column, the triangle crossings are sorted, and the cells between crossing 1-2, 3-4, ... are inside. A cell counts as inside when at least two axes agree, which absorbs the open medial wall. Branches must stay two cells (about 0.07) from the surface; somas three.
- **Neurons** (`src/neurons.js`): 110 procedural neurons (80 on small screens), a seeded random generator so the same picture comes out every time. Each has a small soma, 4-6 dendrites that branch up to 3 times, and one axon: a trunk, then one terminal branch per target neuron with two short twigs at the end. Somas are spread with a minimum spacing; a minimum spanning tree rooted at the first neuron plus nearest-neighbour cross links decides who connects to whom.
- **Firing** (`src/shaders.js`): every branch segment is one instanced quad, expanded in the vertex shader so its width can grow where a pulse passes. Each vertex carries its distance along the path and its neuron's fire time. A pulse is a bump `exp(-((dist - speed * (t - fire)) / width)^2)` running out along the axon after the neuron fires, and inward along the dendrites just before the next neuron fires. Fire times come from Dijkstra over the real axon path lengths plus a fixed synaptic delay, so it is a true cascade. The soma flashes when it fires; fired neurons stay faintly lit. Glow is on the pulses only. Max blending keeps overlapping joints from adding up.
- **Sensors**: the pad position is found by casting a ray from outside onto the shell on each side, front and a little lateral (the temple). A thin tube runs from each pad out of the picture.
- **Traces** (`src/eeg.js`): two channels of made-up data (an oscillation whose frequency and amplitude follow keyframes: baseline 10 Hz, an event, then 8 Hz falling to 1.4 Hz with the amplitude falling to a tenth, plus band-limited noise). Generated once at load, indexed by progress. Labelled "REPLAYED EXAMPLE".

## Measured on this build

- Full model (48k triangles) plus 110 neurons: about 150 ms to load, voxelise and generate on a mid-range laptop; 20.2k line segments.
- Drawing cost: 12.4 ms per frame including a GPU sync at 580 x 580 px on an AMD Radeon integrated GPU (so well within 60 fps), 30 fps measured through rAF in the preview pane, whose refresh was capped at 30 Hz. I did not see 60 fps on screen.
- `npm run check` (needs Node): tests the neurons against the raw mesh triangles, independent of the voxel grid. 792 of 810 sampled points (97.8%) are inside the full mesh; 2 of 40,474 branch end points fall outside the voxel mask. The few outside points sit in the fissure between the hemispheres or deep sulci.
- Network: every request in the browser's network log goes to 127.0.0.1.

## What is approximate

- Neurons are procedural and schematic, not anatomical: no layers, no cell types, no real connectivity. The cascade is a made-up graph.
- The inside test is a 0.034-unit grid, so the deepest sulci are approximated and a few branches can brush the surface.
- The traces are generated, not recorded. The result chip is example text. Nothing on the page is data from a person.
- The pulse speed and the 14-second cascade are chosen for looks, not physiology.

## Files

```
index.html  style.css  package.json
src/        main.js (scene, progress, UI)  neurons.js  voxel.js  shaders.js  eeg.js  timeline.js
vendor/three/   three.module.js, three.core.js, GLTFLoader, BufferGeometryUtils, SkeletonUtils, LICENSE (MIT, r187)
assets/     brain.glb, brain_light.glb   (private use only)
tools/      check-inside.mjs  capture.mjs  make_gif.py   (development only, not loaded by the page)
shots/      01-brain-alone.png  02-mid-cascade.png  03-result-chip.png  brain-preview.gif
```

Re-making the pictures: serve the folder, start Edge or Chrome with `--headless=new --remote-debugging-port=9333`, run `node tools/capture.mjs stills shots`, `node tools/capture.mjs frames shots/frames 112`, then `python tools/make_gif.py shots/frames shots/brain-preview.gif` (needs Pillow).

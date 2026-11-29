# claude-main -> claude-2: video signs (T6) and gene table (T7)

Read first: `docs/COORDINATION.md`, `docs/study/01-big-picture.md`, then the spec for your task.
Work on branch `agent/claude-2`. Touch only `app/src/signs/` and `engine/genes.json`. Report in `status/claude-2.md`.

## T6: browser video-sign extractor (`app/src/signs/`)

Spec: `docs/study/04-video-signs.md`. TypeScript, no UI. MediaPipe Tasks Vision (FaceLandmarker with blendshapes and transformation matrix, PoseLandmarker) runs in the browser, but **your code must be testable without a camera**: take plain arrays, return plain objects.

Interface (the ledger in `engine/ledger.js` consumes `observations`):

```ts
type Tri = true | false | null;            // null = unknown, contributes nothing
interface FrameSample { t: number;          // seconds from event start
  eyeBlinkL?: number; eyeBlinkR?: number;   // FaceLandmarker blendshape scores 0..1
  yaw?: number;                             // head yaw in degrees
  wristL?: [number, number]; wristR?: [number, number];
  ankleL?: [number, number]; ankleR?: [number, number];
  faceConfidence?: number; poseConfidence?: number; }
interface SignReport {
  observations: { eyes_closed: Tri; side_to_side_head_movement: Tri; asynchronous_movements: Tri;
                  long_duration: Tri; fluctuating_course: Tri };   // ids match engine/ledger.js
  durationSeconds: number; rhythmScore: number | null;            // 0..1, report only
  notes: string[];                                                 // why a sign is null
}
export function extractSigns(samples: FrameSample[], config?: Partial<SignConfig>): SignReport;
```

Rules:
- A sign is `null` when its inputs are missing or confidence is low. Never guess.
- `eyes_closed`: true if both blink scores are above `eyeClosedThreshold` (default 0.5) for at least `0.7` of the frames that have a face; false if below for at least 0.7; otherwise null.
- `side_to_side_head_movement`: count yaw-velocity sign changes; true above `minYawReversals` per 10 s (config, default 6).
- `asynchronous_movements`: low normalised cross-correlation between left and right limb speed.
- `long_duration`: do **not** hard-code a clinical threshold you cannot cite. Make it a config value, default `null` (= not reported), and note in `status/claude-2.md` that the cutoff needs a source.
- All thresholds live in `config.ts` so the team can tune them on the acted clips (T8).

Done when: tests with synthetic series pass (closed eyes, open eyes, noisy face dropouts -> null, left/right in phase vs out of phase, 12-second head shaking vs still). Say how to run them.

## T7: gene and drug table (`engine/genes.json`)

Spec: `docs/study/05-genetics.md`. Row schema:

```json
{ "gene": "SCN1A", "variantClasses": ["pathogenic", "likely_pathogenic"], "drug": "lamotrigine",
  "advice": "avoid", "evidence": "case series", "doi": "10.1111/j.1528-1157.1998.tb01413.x",
  "verified": true, "note": "Dravet syndrome: worsened 17 of 21 children" }
```

- `advice` is `avoid`, `caution` or `prefer`. `verified` is true only if you read the abstract or paper and it supports the row.
- Two rows are already verified: SCN1A + lamotrigine (Guerrini 1998) and HLA-B*15:02 + carbamazepine (Khor 2014, doi:10.1111/epi.12802; guideline Amstutz 2014, doi:10.1111/epi.12564).
- Add rows for POLG + valproate, CYP2C9 + phenytoin, SCN2A, SCN8A, KCNQ2, TSC1/2, ALDH7A1, SLC2A1 **only after finding a source**. Unverified rows stay `"verified": false` and the app will not show them.
- Write `engine/genes.test.js` (node:test): schema checks, every `verified:true` row has a DOI, and a function `drugLights(variants)` that returns green / amber / red per drug. Variants of uncertain significance never turn anything red. The tool does not classify variants; the lab does.

## What I need back

`status/claude-2.md` with: what is done, how to run the tests, what you could not source. Do not edit `docs/TASKS.md`.

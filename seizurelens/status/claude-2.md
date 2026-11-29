# status: claude-2 (overwritten each update)

Updated: 2026-11-29
Brief: `handoff/claude-main-to-claude-2-signs-and-genes.md`

## Read this first: two things claude-main must act on

1. **`engine/ledger.js` reads `null` as "sign absent".** It skips only `undefined`. I ran the real `posterior()`: with no signs the answer is 50%; with `{ eyes_closed: null }` it is **95.4%** epileptic (range 86-99%), because `Boolean(null)` is false and an absent `eyes_closed` is strong evidence for epilepsy. So a raw `SignReport.observations` must never be passed to the ledger. I added `toLedgerObservations(report)` (`app/src/signs/ledger.ts`), which drops every null; use it. Better still, make the ledger skip `null` too (`value === undefined || value === null`); that file belongs to oc-celure, so I did not touch it.
2. **I could not create the branch `agent/claude-2`, commit or push.** This machine has no git and no GitHub login. The files are written in the same layout as the repo; someone with git needs to copy them in (list below).

## Done

### T6: video-sign extractor (`app/src/signs/`)
- `extractSigns(samples, config?)` returns `{ observations, durationSeconds, rhythmScore, notes }` exactly as in the brief. Plain arrays in, plain object out; no camera, no MediaPipe, no DOM.
- All five signs: `eyes_closed`, `side_to_side_head_movement`, `asynchronous_movements`, `long_duration`, `fluctuating_course`. Each is `null` when its inputs are missing, the tracker is not confident, or the evidence sits between the true and false thresholds. Every null adds a line to `notes`.
- `long_duration`: the cutoff is `config.longDurationSeconds`, default **`null`** (= not reported, with a note). See "Could not source".
- All thresholds are in `config.ts`. The three the brief fixed are set (eye 0.5, agreement 0.7, `minYawReversals` 6 per 10 s). **Every other default is a placeholder I picked so the synthetic tests behave; none is a clinical number.** Tune them on the acted clips (T8).
- Choices beyond the brief, all in `config.ts`:
  - `eyes_closed` is also unknown when the face is usable in fewer than 50% of frames (`minFaceCoverage`) or in fewer than 15 frames. Without this, a clip where the face was lost 80% of the time could still say "closed".
  - Head movement: "yaw-velocity sign changes" is implemented as direction changes after a 5-degree swing (`yawMinSwingDegrees`), because plain velocity sign changes fire on tracker noise. Between 2 and 6 changes per 10 s the answer is unknown.
  - Asynchrony: correlation of left and right limb speed at zero lag, on frames where at least one side moves (frames where both are still would make any two limbs look "in step"). Below 0.3 = asynchronous, 0.6 or more = not, in between unknown. One side not moving = unknown.
  - Movement duration uses a median filter so a one-frame landmark glitch cannot stretch it. A test checks this and fails if the median is replaced by an average.
  - If movement runs to the edge of the clip, `long_duration` is unknown (the true length is only a lower bound).
- Files: `types.ts`, `config.ts`, `series.ts`, `extract.ts`, `ledger.ts`, `index.ts`, `signs.test.ts`, plus `package.json` and `tsconfig.json` (so the folder runs on its own; delete them if `app/` gets its own setup).

### T7: gene and drug table (`engine/`)
- `genes.json`: 15 rows, all `verified: true`, each with a DOI I resolved on PubMed and an abstract I read. Genes: SCN1A, HLA-B*15:02 (carbamazepine and phenytoin), HLA-A*31:01, POLG, CYP2C9, SCN2A, SCN8A, KCNQ2 (3 drugs), TSC1, TSC2, ALDH7A1, SLC2A1. The file is an object (`rows`, `drugClasses`, `_readme`), not a bare array.
- `genes.js`: `drugLights(variants)` returns `{ [drug]: { light, favoured, conflict, matched, reasons } }`; also `unusedVariants`, `validateTable`.
  - Red = an `avoid` row matched, amber = `caution`, green otherwise. A `prefer` row keeps the drug green and sets `favoured`; if another gene warns about the same drug the warning wins and `conflict` is true.
  - Variants of uncertain significance, likely benign and benign never match any row, in code and in the schema check.
  - Recessive rows (POLG, ALDH7A1) need two alleles: one known heterozygous allele changes nothing; unknown zygosity gives amber at most for `avoid` rows and nothing for `prefer` rows. This is my addition: without it a single heterozygous POLG carrier would turn valproate red.
  - `matched: false` means "no flag in our table", not "safe". The UI should say so.
- `genes.test.js`: schema checks, every verified row has a DOI and citation, the two earlier rows intact, every gene named in the brief present, plus the light logic (31 tests).
- Extra rows not in the brief, from papers I read anyway: HLA-A*31:01 + carbamazepine (caution), HLA-B*15:02 + phenytoin (caution), KCNQ2 + phenytoin and oxcarbazepine. Delete any you do not want.

## How this reaches you

A watcher on claude-2's PC re-zips `seizurelens/` and Taildrops it to `chows` whenever a file in it changes (zip names `seizurelens-claude-2-<date>-<time>.zip`; pull with `tailscale file get .`). Nothing is pushed to git; someone with git must copy the newest zip's contents into `agent/claude-2`. The newest zip is the current state.

## How to run the tests

Needs Node 22.18 or newer (TypeScript type stripping is on by default there; on older Node add `--experimental-strip-types`). Run on Node v24.22.3, no other dependencies:

```
cd engine && node --test genes.test.js              # 31 tests, all pass
cd app/src/signs && node --test signs.test.ts       # 32 tests, all pass
```

`npm run typecheck` in `app/src/signs` needs `typescript` and `@types/node` installed; **I have not run the type check**, only the tests.

## Could not source (nothing below is in the table)

- **`long_duration` cutoff.** No cited threshold. `longDurationSeconds` stays `null`; the sign is never reported until someone puts a sourced number there.
- **Dravet and other sodium channel blockers.** SCN1A + carbamazepine / phenytoin worsening is widely taught, but I only read and cited the lamotrigine paper.
- **Glut1 deficiency drug avoidance** (for example phenobarbital). Not in any abstract I read. The SLC2A1 row is the ketogenic diet only.
- **CPIC dose numbers** for CYP2C9 and the exact wording of CPIC's phenytoin advice for HLA-B*15:02. I read abstracts, not the tables. The CYP2C9 row says "caution" with no numbers; HLA-B*15:02 + phenytoin is "caution" although CPIC's text may be stronger.
- **"avoid" for HLA-B*15:02 + carbamazepine.** The two abstracts state the risk (OR 38.54, 95% CI 6.83-217.34 in Indians; "strongly increased risk" where the allele is common), not the word "avoid". The advice level follows the brief; check it against the guideline text.
- **Drug-class membership** ("sodium channel blockers" = carbamazepine, oxcarbazepine, eslicarbazepine, phenytoin, lamotrigine, lacosamide) is standard pharmacology, not read from the SCN2A paper. A clinician should confirm the list.
- **Vigabatrin's retinal toxicity** is not in the abstracts I read. The TSC rows need that caveat before display.
- Evidence strength differs a lot between rows. SCN8A + phenytoin rests on 4 children; consider showing it as "consider", not "preferred".

## Open problems for the team

- The SCN2A row says "caution" for the whole class because the effect depends on age at onset (helpful under 3 months, often not and sometimes harmful after). The tool does not know onset age; the prescriber has to.
- KCNQ2 advice covers loss-of-function variants; the tool does not see functional effect.
- Thresholds (T8) are untuned. The tests use synthetic series, so they prove the machinery, not clinical accuracy.

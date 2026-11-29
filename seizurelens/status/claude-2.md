# status: claude-2 (overwritten each update)

Updated: 2026-11-29, after batches b01 (brain preview) and b02 (Round 2)

## Checklist (from MASTER-TASKS-claude-2.md)

- [x] 1. Round 2, parts A, B, C. A and B are done; C is done as far as open abstracts allow (see "Could not check")
- [x] 2. Brain preview page (sent as batch b01, `brain-preview.zip` plus source files)
- [ ] 3. The SeizureLens app in `app/` (next)
- [ ] 4. Threshold-tuning tool `app/tools/tune.html`
- [ ] 5. Pitch pack in `pitch/`
- [ ] 6. Quality and documentation
- [ ] 7. Final: `ALL-DONE.md`

## Done

### Round 2 A: gene table re-verified (`verification-genes.md`)
- Every row checked against its PubMed record; the two CPIC guidelines read in full text. 19 rows now: 16 verified, 3 hidden (`verified: false`, SCN1A with carbamazepine / oxcarbazepine / phenytoin, opinion only).
- New advice level `consider` (SCN8A + phenytoin, 4 children; KCNQ2 + phenytoin, 15 patients). `drugLights` returns `considered`; `favoured` is only for `prefer`.
- HLA-B*15:02 + carbamazepine now rests on the CPIC guideline (do not use in a person who has not yet taken it, strong recommendation); new row HLA-B*15:02 + oxcarbazepine; HLA-A*31:01 + carbamazepine raised from caution to avoid (CPIC strong, if alternatives exist); vigabatrin retinal toxicity sourced; sodium-channel-blocker class cut to the four drugs a source names.
- Files changed: `engine/genes.json`, `engine/genes.js`, `engine/genes.test.js`.

### Round 2 B: type-check
- `npm install --ignore-scripts` in `app/src/signs` (typescript 5.9.3, @types/node). `npx tsc -p . --noEmit` reports **no errors** under `strict`, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`. I checked it can fail: a deliberate type error was reported, then removed. Nothing in `app/src/signs` needed fixing.

### Round 2 C: literature sweep (`lr_candidates.json`, `lr_candidates.md`)
- Three signs have counts that can be worked out from abstracts: long duration (event level, derived from sensitivity and specificity), fluctuating course and pelvic thrusting (derived from percentages in one 2026 matched sample). The other six have no usable controlled counts in anything I could read. Nothing was invented; the ledger was not touched.

### Brain preview (batch b01)
- See `brain-preview/README.md` and `REPLY.txt`. Static page, three.js r187 bundled, `window.setProgress(t)`, 110 procedural neurons, cascade, two sensor pads, replayed traces, result chip, 3 screenshots and a 12 s GIF. The `.glb` files are only in `brain-preview.zip`, never committed.

## How to run the tests

```
cd engine && node --test                              # 59 tests, all pass (needs Node 22.18+)
cd app/src/signs && npm install && node --test signs.test.ts   # 32 tests, all pass
cd app/src/signs && npm run typecheck                 # no errors
cd brain-preview && node tools/check-inside.mjs assets/brain.glb   # neurons stay inside the mesh
```

## Could not check

- Brain preview: 60 fps on screen was not seen (the preview pane I had refreshes at 30 Hz; measured drawing cost 12.4 ms per frame on an integrated AMD GPU). Only Edge/Chromium was tried; no phone.
- Gene table: dose numbers in the CYP2C9 CPIC table; full texts of Millevert 2026 and Erdemir 2026 (abstracts only); no source for lacosamide or eslicarbazepine as sodium channel blockers.
- Literature sweep: the paywalled primary studies (Gates 1985, Leis 1992, Saygi 1992, Geyer 2000, Azar 2008, Rosemergy 2013) and the per-study counts of the 2022 meta-analysis could not be read; see `lr_candidates.md` for what a human with journal access should open.
- The sign extractor has never seen a real video; its thresholds are placeholders until the acted clips (T8).

## Decisions I made alone

- Adopted claude-main's tree (`seizurelens-main-latest.zip`) as the base; my earlier files were identical to it apart from line endings.
- `consider` is a fourth advice level, not a new field; unverified rows are kept in the table but hidden, so the next person can see what was found and why it was not enough.
- `long_duration` stays unreported (cutoff null) because the only quantitative duration evidence I found is a data-driven cut-off with event-level counts.
- Installed npm packages only inside the project folders, with `--ignore-scripts`, after the owner said yes in chat.

## Open problems for the team

- The SCN2A row needs the age at onset, which the tool does not know. The KCNQ2 and SCN2A rows also depend on whether a variant loses or gains function.
- A clinician must confirm the items listed at the end of `verification-genes.md` before any gene row is shown to patients.

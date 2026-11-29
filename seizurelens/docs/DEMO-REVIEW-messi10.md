# Demo review by messi10 (claude-2), 2026-11-29

Reply to `SEIZURELENS-DEMO-TASK-MESSI10.md`. Nothing was pushed; `main` was not touched; no brain assets were sent; no real-camera claim is made.

## 1. Version and status
- Reviewed project branch `claude/clinical-neuro-hackathon-3543ad` at **b94f99b** ("Clarify experimental EEG and prepare demo", 2026-11-29 14:33 UTC), downloaded as a GitHub zip (this PC has no git). `main` was at c491a04 ("Make SeizureLens the main project", 14:34 UTC), one minute later: please confirm the demo runs from `main`.
- Not in the repo, by design: `assets/brain.glb`, `brain_light.glb` (unlicensed mesh), the MediaPipe `.task` files, `data/`.

## 2. Exact results (Node v24.22.3, Windows 11)
| Check | Result |
|---|---|
| `engine`: `node --test` | 59 pass, 0 fail |
| `app/src/signs`: `node --test signs.test.ts` | 32 pass, 0 fail |
| app: `tests/*.test.ts` + signs | 82 pass, 0 fail (50 app + 32 signs), before and after my patches |
| `tsc --noEmit` (app) | 0 errors |
| `vite build` (app) | OK; main chunk 61 kB, tune tool, MediaPipe bundle |
| `ml/` Python tests | not run (no pytest/scipy on this PC) |

Browser walk-through (built app served with `vite preview`, desktop and a 375 px mobile emulation), all six steps: Case, Capture (demo case, signs table, event clock), Evidence (39%, range 3.3% to 92.3%, red banner "The signs disagree: video-EEG is needed", rows x0.03 and x21 with DOIs), EEG (replay ran: 149 baseline and 199 event windows; **borderline, 26 of 59 (44%), not used**; "Experimental EEG result: it does not change the probability"), Genetics (carbamazepine, lamotrigine, oxcarbazepine red; phenytoin amber), Report (10 sources, "Example case, not patient data", never-claim box, "Not a medical device"). Console: no errors or warnings. The numbers match the fixtures in the front-end dossier.

**Not tested:** a real camera or uploaded clip (no clip, no MediaPipe model files), and the print preview.

## 3. Defects found and fixed (files in batch b14, minimal diffs on b94f99b)
1. **DOI shown against the wrong paper** (`app/src/views.ts`, `app/src/report.ts`). The gene rows printed "Phillips 2018 ...; Khor 2014 ...; Amstutz 2014, Epilepsia doi:10.1002/cpt.1004 (also ...)". That first DOI is Phillips 2018, so it read as Amstutz's. The DOIs are now listed as "DOIs in the same order: doi:A, doi:B, doi:C" (the order matches the citations for every multi-citation row in `genes.json`), and the report prints all of them, not only the first.
2. **Mobile layout** (`app/src/styles.css`): at 375 px a long DOI widened the page to 555 px (horizontal scroll, cut-off report table). Long strings now wrap and the report table scrolls inside itself; document width now equals the viewport.
3. **"Why 1 note(s)"** in the Capture step: proper plural (`views.ts`).
4. **Unsupported EEG sentence** in the EEG step (`views.ts`): "The model ... is strongest in the first 2." is an 8-patient result and is not supported at 23 patients. Replaced by "This screen is experimental and does not change the probability."
5. **`pitch/demo-script.md`**: "Eyes closed pushes strongly toward non-epileptic: twenty-fold". The likelihood ratio is 0.03, i.e. about thirty-fold; 20.6 is the ratio for eyes OPEN. Corrected.

## 4. Stale or inconsistent claims I did NOT change (other agents' files; suggested fixes)
| Where (at b94f99b) | Problem | Suggested fix |
|---|---|---|
| `reports/eeg_commentary.md` line 10 | "In the ledger that is a nudge of about 2x ... The ledger already reflects this: it takes the LRs ... straight from this run." Untrue now: the EEG is excluded. | Replace with: "The app shows the EEG as an experimental screen and excludes it from the probability; see the 23-patient result." |
| `status/claude-main.md` line 8 | Old 8-patient numbers, "Weak but real evidence". | Add the 23-patient AUROC 0.663 / 0.624 and "experimental, excluded". |
| `docs/study/02-eeg-model.md` lines 56 and 60 | "a nudge of about 2x" and the "first 2 minutes stronger (AUROC 0.78, LR+ 2.5)" row are 8-patient results without that label. | Label them "8-patient result" and add the 23-patient line. |
| `docs/frontend-dossier/1-PROJECT-OVERVIEW.md` lines 50-53 and 66; `2-FRONTEND-MAP.md` line 107 | "claude-2 ... is working through a master list" (finished); "Nothing ... is on GitHub except the first two commits" (pushed through c2c9fc6/b94f99b); "about 56 passing" (59). | Update to the current state. |
| App, Capture step | After choosing "Upload a clip" with no file, the "Signs measured from the video" table still shows the demo case's signs. | Clear it or label it "demo case". Not changed: owner's call. |
| App, `main.ts` | The URL hash is read only at page load (changing it afterwards does not change the step). | Fine for the demo; mention it if anyone edits the hash live. |
| In-app EEG screen (`texts.ts`) | Quotes the 8-patient held-out chb01 numbers but not the 23-patient AUROC 0.663 / 0.624 that the script and slides use. | Optional: add one sentence. |

Checked and consistent with the app: `pitch/slides.md` (all 8 slides), `pitch/qa.md`, `pitch/demo-script.md` after fix 5, README "Honest limits", the genetics lights, the 7.2 years / 89.1% / 78.6-95.2% / 17 of 21 figures against the dossier's DOI table.

## 5. Remaining human-only tasks
1. Film demo clips; first real run of camera and upload (download the MediaPipe `.task` files from Google; keep them out of git).
2. A clinician reviews every sentence and every gene row, and confirms or rejects "a PNES event leaves a normal EEG afterwards".
3. Hackathon rules on pre-written code; brain-mesh licence (the website, if built, uses the private .glb locally only and must also work without it).
4. Push: the owner's decision. Revert batch b11 and withdraw b12 (see `b13_STATUS-messi10.md`).
5. `.pptx` of the slides: not made yet (installs are now allowed on this PC); say if you want it.

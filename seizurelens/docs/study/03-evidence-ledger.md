# 3. The evidence ledger (spec and maths)

This file is both the study note and the spec for `engine/ledger.js`.

## The idea in one line

Start with how likely the event is to be epileptic *before* seeing anything (the prior). Each sign you observe multiplies the **odds** by that sign's **likelihood ratio** (LR). That is Bayes' rule in odds form:

    posterior odds = prior odds x LR1 x LR2 x ...        probability = odds / (1 + odds)

In logs it becomes a sum, which is why the code adds `log LR` values: `logit(p) = logit(prior) + sum(log LR)`.

## What a likelihood ratio is

For a sign S: `LR(S present) = P(S | epileptic) / P(S | PNES)`, and `LR(S absent) = P(not S | epileptic) / P(not S | PNES)`.
- LR = 1: the sign tells you nothing. LR = 20: twenty times more likely in epileptic events. LR = 0.05: twenty times more likely in PNES.
- From sensitivity and specificity (with "positive" meaning "points to epileptic"): `LR+ = sens / (1 - spec)`, `LR- = (1 - sens) / spec`.
- From raw counts we add 0.5 to each cell (Haldane-Anscombe) so a zero cell cannot give infinity.

## The sign table (every number is traced to a paper)

| Sign | LR if present | LR if absent | Source | Caveat |
|---|---|---|---|---|
| Eyes closed during event | 0.030 (-> PNES) | 20.6 (-> epileptic) | Chung 2006, doi:10.1212/01.wnl.0000218160.31537.87 | Counts: PNES closed 50, open 2; epileptic closed 4, open 152. One centre |
| Bite on the side of the tongue | 21.4 (CI 1.3 to 345) | 0.785 (CI 0.705 to 0.875) | Brigo 2012, doi:10.1016/j.yebeh.2012.06.020 | Huge CI. Biting anywhere on the tongue is useless (LR 1.5) |
| Prolactin raised, drawn 10-20 min after | 15 | 0.417 | Chen 2005 (AAN), doi:10.1212/01.wnl.0000178391.96957.d0 | Pooled sensitivity 60.0% for generalized tonic-clonic (46.1% for complex partial), specificity about 96%. Cannot separate seizure from fainting. No CI published, we assume sd 0.5 |
| High cardiosympathetic index (heart-rate variability) | 3.3 | 0.16 | Ponnusamy 2012, doi:10.1111/j.1528-1167.2012.03518.x | 26 patients with temporal lobe epilepsy vs 24 with PNES, one seizure each, tested on the same patients it was fitted on (88% and 73% classified correctly): optimistic, and temporal lobe epilepsy only |

Qualitative signs favour PNES but have **no usable LR**, so they are listed in the report and never change the number: long duration, fluctuating course, asynchronous movements, pelvic thrusting, side-to-side head movement, ictal crying, memory of the event, no confusion afterwards (Avbersek 2010, doi:10.1136/jnnp.2009.197996). Snoring-like breathing afterwards favours a generalized epileptic seizure (Rosemergy 2013, doi:10.1016/j.yebeh.2012.12.024; convulsive events only: 59 generalized tonic-clonic versus 13 PNES events).

A literature sweep for counts that could turn these signs into likelihood ratios is in `lr_candidates.md`. Result: three signs (long duration, fluctuating course, pelvic thrusting) have counts that can be derived from abstracts, with serious caveats; for the other six none could be read. **None has been added to the ledger.**

## Four safeguards that make it honest

1. **Correlation guard.** Signs in the same group (for example two eye signs) are not independent. Multiplying both double-counts. Keep only the strongest per group.
2. **Range, not a point.** Each LR has an uncertainty (sd of log LR). Add the variances of the kept signs; range = `logOdds +/- 1.96 x sqrt(sum of variances)`, mapped back to a probability. A wide range is a message: "evidence is thin".
3. **Conflict flag.** If one sign pushes at least 5x toward epileptic and another at least 5x toward PNES, show "signs disagree: video-EEG needed" instead of a confident average.
4. **Unknown counts for nothing.** A sign that is `null` or `undefined` is skipped. (A bug where `null` was read as "absent" was found and fixed: it turned an unseen face into a 95% epileptic reading.)

## Worked example (hand-checked: the code's tests must reproduce these)

Prior 0.5. Observe: eyes closed, and a side-of-tongue bite.
- Eyes closed: `P(closed|PNES) = 50.5/53 = 0.953`, `P(closed|epileptic) = 4.5/157 = 0.0287`, so LR = 0.0301, `log LR = -3.50`.
- Tongue bite present: LR 21.386, `log LR = +3.06`.
- Odds = 0.0301 x 21.386 = 0.643, probability = **39%**.
- Spread: eye sd = 0.47, tongue sd = (ln 345.169 - ln 1.325) / 3.92 = 1.42, combined 1.49. Range = `exp(-0.441 +/- 2.93)` -> **3% to 92%**.
- Both are at least 5x in opposite directions, so the **conflict** banner fires: "signs disagree, video-EEG needed".

The lesson for judges: the screen does not hide that the evidence is split, and it says what to do about it.

## Next best test

For a test with sensitivity `se` and specificity `sp`, at current probability `p`, the expected information gain (bits) is
`H(p) - [P(+) H(p|+) + P(-) H(p|-)]` with `H` the binary entropy. Suggest prolactin if it is not yet done (and still inside its 10-20 min window), and suggest video-EEG if signs conflict or the range is wider than 50 points.

## Check yourself

1. Why do we add log LRs instead of multiplying probabilities?
2. A sign has LR 1. What does that mean about its usefulness?
3. Why is the "eyes open" LR (20.6) so different from 1 / 0.030?  (Hint: they are not reciprocals. Why?)
4. Two signs both come from "how the eyes look". Why must the ledger not use both?
5. Why does the range get *wider* when we add the tongue-bite sign even though its LR is large?

# Experimental EEG: evaluating the event-level decision (does NOT feed the probability)

Written by claude-2 (messi10). This answers priority 1 of `SeizureLens-model-improvement-notes.md`: evaluate the complete event-level decision, not just window AUROC, and consider the realistic delay before a headband is fitted. It replaces the version sent in batch b11, which wrongly proposed using these numbers in the ledger. **The EEG stays out of the epilepsy-versus-PNES probability.**

## What was evaluated
The app's one decision per recording: take the 4-second windows that start after the headband went on and end within 120 seconds of that moment (59 windows); "present" if at least 50% are flagged, "absent" if under 25%, "borderline" in between (reported, never used).

Data: the 6 development patients of the autoresearch kit (chb01, chb02, chb05, chb08, chb11, chb20), leave-one-patient-out: for each patient the model and its threshold (the usual window-level Youden threshold) are fitted on the other five. Positives: the 59 windows starting `delay` seconds after the end of each of 30 seizures. Controls: 743 non-overlapping 2-minute stretches of calm interictal EEG. Likelihood ratios: P(decision | post-seizure) / P(decision | calm), counts corrected by 0.5; 95% intervals by re-sampling patients (4000 draws). Scripts: `ml/autoresearch/results/eventlevel.py` and `eventdelay.py` (they need the autoresearch kit folder and run on a numpy stand-in for scikit-learn; re-run with real scikit-learn). Data: `eeg_event_level.json` next to this file.

## Result by headband delay (experimental)
| Headband on within | seizures | "present": LR (95%) | "absent": LR (95%) |
|---|---|---|---|
| 0 s | 30 | 2.80 (1.57-6.78) | 0.096 (0.022-0.276) |
| 30 s | 30 | 2.92 (1.55-8.91) | 0.096 (0.022-0.276) |
| 60 s | 30 | 2.68 (1.42-8.26) | 0.29 (0.10-0.45) |
| 120 s | 29 | 2.77 (1.42-8.69) | 0.36 (0.04-0.81) |
| 180 s | 29 | 2.28 (1.05-7.91) | 0.43 (0.12-0.85) |

At 0 s: "present" in 23 of 30 post-seizure sets and 201 of 743 calm ones (27%); "absent" in 1 of 30 and 375 of 743 (50%). The "absent" ratio weakens with delay because the slowing fades.

## How to read it (important)
- **Not PNES validation.** The comparison is slowing after a seizure versus calm interictal EEG in people with epilepsy. Better numbers here say nothing about epileptic versus PNES.
- **This is a 6-patient development result, probably optimistic.** The better estimate is the 23-patient leave-one-patient-out run (AUROC 0.663 without normalization, 0.624 with baseline normalization). Do not quote the table above as the model's performance.
- **Very few events:** 30 seizures from 6 children. The "absent" ratio at 0 and 30 s rests on a single missed seizure.
- **The shipped replay model disagrees on the demo recording:** run on the replayed recording (chb01, in-sample) with the headband 30 s late it already says "absent" (11 of 59 windows flagged). A 1-in-30 miss rate would not predict that.
- Thresholds (50%, 25%) were not tuned on these results; the 25% band was added after one demo recording.

## Autoresearch model, re-evaluated as deployed (headband at the end of the event)
| Variant | present: seizures / calm | LR present (95%) | LR absent (95%) | span-mean-score AUROC | worst patient |
|---|---|---|---|---|---|
| current model (9 relative features), no smoothing | 24 / 193 | 3.04 (1.62-7.88) | 0.09 (0.02-0.27) | 0.823 | chb11 0.74 |
| autoresearch model, smoothing K=30 | 23 / 136 | 4.13 (1.66-16.2) | 0.18 (0.02-0.44) | 0.819 | chb05 0.69, chb11 0.69 |
| autoresearch features, no smoothing | 25 / 154 | 3.96 (1.84-14.9) | 0.07 (0.02-0.20) | 0.831 | chb11 0.72 |
| current features + smoothing K=30 | 23 / 181 | 3.11 (1.59-10.1) | 0.16 (0.02-0.34) | 0.791 | chb05 0.51 |

(The first row used a slightly different threshold from the delay table, hence 3.04 / 0.09 against 2.80 / 0.096.) The window-level gain from smoothing disappears at the event level, because the decision rule already pools 59 windows; it is slightly worse and much worse for chb05. The autoresearch model is therefore not recommended for shipping. Per the notes, the older autoresearch program describes obsolete figures and should be updated before reuse.

## Next steps (from the notes, not done here)
Signal-quality checks and an "insufficient signal" outcome; investigate poor patients and events; nested patient-separated selection with untouched external data; EEG with both epileptic and PNES events recorded on the intended hardware and confirmed by video-EEG.

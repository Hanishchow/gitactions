# Questions judges will ask, and honest answers (extended with the final results)

> Historical draft. Some answers below overstate the evidence, treat genetics rules as clinically verified, or describe the old interface. Use `docs/HOSTILE-CLINICAL-QUESTIONS.md` and `docs/VALIDATION-AND-HOSTILE-QA.md` as the current judge briefing.

This extends `docs/study/06-judge-questions.md`. Answers 1-11 there still stand; where this file corrects or sharpens one, it says so. Short answers beat long ones: say the first sentence, stop, and let them ask.

## Corrections and sharpening of questions 1-11

**5 (updated). Where does 89% / 95% come from?**
Tatum 2020 (doi:10.1001/jamaneurol.2019.4785), 44 outpatients. Experts reading a phone video predicted the video-EEG diagnosis of epileptic seizures correctly 89.1% of the time (95% CI 84.2-92.9, specificity 93.3%); adding the video to history and examination raised correct diagnoses from 78.6% to 95.2%. It is evidence that the video has value, from experts and a small convenience sample. It is **not** our app's accuracy.

**9 (updated). Does the genetics part work for Indian patients?**
HLA-B*15:02 is associated with carbamazepine skin reactions in Indians: odds ratio 38.54 (95% CI 6.83-217.34) in a pooled analysis (Khor 2014, doi:10.1111/epi.12802), though samples are small and one small southern series found few carriers. The CPIC guideline (Phillips 2018, doi:10.1002/cpt.1004) says: in someone not yet on the drug, do not use carbamazepine or oxcarbazepine if the allele is present (strong recommendation). Most carriers do not react (about 7.7% for carbamazepine), so we say "associated", never "predicts", and the rule does not apply to someone who has taken it for months without a reaction.

## Questions about the final build

**12. Your own EEG demo says "borderline, not used". Does the EEG part work?**
It is experimental, and the demo shows that honestly. The EEG is excluded from the probability: it appears as a clue on its own page, never as evidence in the ledger. On the replayed recording the model flags none of the 44 windows before the seizure, 10 of 19 during it, 26 of 59 (44%) in the two minutes after it, and none from about a minute after the end on. That is a clear difference between after-event and calm windows. But our rule needs 50% of the windows, so the app calls it borderline and adds nothing to the probability. We would rather show a result that does not flatter us than round it up. It is one recording, and an in-sample one: it is from patient chb01, one of the 8 patients the shipped model was trained on, so it shows the pipeline runs, not that the model is accurate. The page says so. Held out, chb01 was the second-worst patient (AUROC 0.57, 2 of 6 seizures caught). A larger 23-patient evaluation gives AUROC 0.663 without a baseline and 0.624 with one, so the signal is weak and the baseline does not improve it. No PNES recordings have been tested.

**13. Did you pick the 25% / 50% thresholds to make the demo look good?**
The 50% is the model's own event-level rule from training. The "absent below 25%" band was added after we saw the demo at 44%, to stop a result like that being called "absent", which would have pushed the probability the wrong way. We say so in the README. It is a design choice, not a validated one, and it makes the app **more** cautious, not less: borderline adds nothing, and the EEG is excluded from the probability in any case.

**14. If the headband goes on 30 seconds late, what happens?**
On the demo recording the flagged share falls from 44% to 19% and the app says "absent". The signal fades quickly, which is why the page tells people to put the headband on fast. It also shows why a single "absent" is weak: the app does not treat it as proof of anything, and the EEG never enters the probability.

**15. The EEG is experimental and excluded. Why include it?**
As a research direction, not as evidence. It is cheap and it is the clue a headband could add, but it stays out of the probability until it is validated. The shipped replay is in-sample and the model was trained on 8 children; a larger 23-patient evaluation reached AUROC 0.663 without a baseline and 0.624 with one; and there is no PNES validation.

**16. How did you make sure the drug table is right?**
We did not trust the first version. In a second pass each of the 19 rows was re-checked against its paper (title, design, the numbers in the note, and whether the advice level is supported), and both CPIC guidelines were read in full. 16 rows are verified; 3 rest on an opinion piece and are hidden from the app. Several things changed: two small series (4 and 15 patients) went from "preferred" to "worth considering", HLA-A*31:01 with carbamazepine went from caution to avoid after reading the CPIC table, a missing oxcarbazepine row was added, and vigabatrin's retinal toxicity was added to the tuberous sclerosis rows. A clinician still has to confirm the list before patients see it; `verification-genes.md` says what.

**17. What stops it recommending a dangerous drug?**
It never recommends a drug. It only shows red, amber, green and why. A green light means no verified row flags it, which is not safety: the screen says "No flag does not mean safe" every time. Variants of uncertain significance never change a light, a recessive gene needs two alleles, and the lab, not the tool, classifies variants.

**18. Why is "long duration" shown as Unknown?**
Because there is no cited cutoff. The only quantitative duration data we found (Seneviratne 2017: 341 PNES and 441 epileptic events, best cut-off 123.5 seconds with 65% sensitivity and 93% specificity) chose its cut-off on the same data and counted events, not patients; a 45-study review says no single cut-off reliably separates the groups. So the sign stays unreported until a sourced number is set.

**19. You have nine signs with no likelihood ratio. Why not just add them?**
We searched for controlled video-EEG studies with counts in both groups. For three signs we could work out counts from abstracts, and none of them is solid enough to put in a medical ledger without reading the full papers (small matched samples, event-level counts, optimistic cut-offs). The rest need paywalled full texts. We kept those signs as chips for the clinician and listed exactly which papers to open. Adding numbers we could not read would be inventing them.

**20. Is the video analysis tested on real patients or real clips?**
No. The measuring is tested on synthetic series (closed and open eyes, face dropouts, head shaking against still, limbs in and out of step, bursts) and on a made-up demo event. Thresholds are placeholders until they are tuned on real clips with our tuning tool. The camera and upload code was type-checked and its conversions unit-tested, but never run on a real video here: that is the first thing a human must do.

**21. What does the 5-minute banner rest on?**
The ILAE 2015 definition of status epilepticus: for a convulsive (tonic-clonic) seizure, t1 is 5 minutes (doi:10.1111/epi.13121). It is an emergency prompt ("call emergency services"), not a diagnosis. The prolactin countdown follows the 10-20 minute blood-draw window from the AAN guideline.

**22. Who owns the data and the brain picture?**
No patient data is in the project: the demo is made up, the EEG is a public recording (CHB-MIT, PhysioNet), and video never leaves the browser. The 3D brain used in the website preview comes from a mesh with no licence: it is private-use only and must not be published until the author gives permission or it is rebuilt from a licensed source.

**23. How is this different from a symptom checker?**
It does not collect symptoms into a score from a black box. Every number is a published likelihood ratio with its paper and its uncertainty; unknown signs count for nothing; disagreement is shown, not averaged away; and the starting estimate belongs to the doctor.

**24. What would you do first with a clinical partner?**
Film consented, labelled events and run the sign extractor against video-EEG; validate the EEG on PNES recordings; get a clinician to review every gene row and every sentence the app says; then a prospective study.

## Numbers to have ready (all checked against their abstracts)

- 7.2 years average delay to a PNES diagnosis, 313 patients (Reuber 2002, doi:10.1212/wnl.58.3.493).
- Experts on phone videos 89.1% (95% CI 84.2-92.9); with history and exam 78.6% to 95.2% (Tatum 2020).
- Eyes closed: 50 of 52 PNES, 4 of 156 epileptic (Chung 2006): likelihood ratio 0.03 if closed, 20.6 if open.
- Ledger worked example: closed eyes + bite on the side of the tongue = 39% (range 3.3% to 92.3%), conflict.
- EEG: experimental, excluded from the probability; shipped replay in-sample (chb01, 8 training patients); 23-patient AUROC 0.663 without baseline, 0.624 with; no PNES validation; demo recording 26 of 59 windows (44%): borderline.
- Exome 34.2% versus gene panels 24.0% in epilepsy (Chang 2025, doi:10.1186/s13643-025-02896-y).
- Lamotrigine worse in 17 of 21 young patients with Dravet-type epilepsy (Guerrini 1998).
- Tests: engine 59, video signs 32, app 49, all passing.

# 6. Questions judges will ask, and honest answers

Practise saying these out loud. Short answers beat long ones. The extended version, with answers based on the final results, is `pitch/qa.md`; where it sharpens a question below it says so (5 and 9 especially).

**1. Is this a diagnosis?**
No. It organises published evidence into a probability with a range, and tells the doctor what to do next. The doctor owns the prior and the decision.

**2. How accurate is it?**
Split the answer. The EEG model has measured leave-one-patient-out numbers (see `reports/eeg_review.md`), but it is experimental and excluded from the probability; the larger 23-patient relative model scored AUROC 0.663 without normalization and 0.624 with baseline normalization: weak, and the baseline did not improve it; it has no PNES validation. The video signs are rules with placeholder thresholds, not tuned on real clips, so we make no accuracy claim for them. The ledger's weights come from published studies, each linked.

**3. Did you train on PNES patients?**
No. We have not trained or validated against PNES recordings. The video step uses rules with published weights, and the experimental EEG result is excluded from the probability.

**4. Why not a deep-learning video classifier?**
No labelled data to train it on, no way to explain a result to a doctor, and it would not run privately in a phone browser. Explainable evidence beats an unverifiable score for a medical decision.

**5. Where does 89% / 95% come from?**
Tatum 2020 (doi:10.1001/jamaneurol.2019.4785): human experts watching phone videos of 44 outpatients predicted the video-EEG diagnosis of epileptic seizures correctly 89.1% of the time; adding the video to history and examination raised correct diagnoses from 78.6% to 95.2%. It shows the idea has clinical value. It is not our app's accuracy.

**6. What if the signs disagree?**
The screen says so ("conflict: signs disagree") and recommends video-EEG instead of averaging them into a confident number. Worked example: eyes closed plus a side-of-tongue bite gives 39%, range 3-92%, conflict flag.

**7. Why does the range get so wide?**
Because the tongue-bite likelihood ratio is itself uncertain (95% CI 1.3 to 345). We show the uncertainty instead of hiding it.

**8. Privacy?**
Video is analysed in the browser. It never leaves the phone. The genetics check takes lab-called variants, not raw DNA.

**9. Does the genetics part work for Indian patients?**
HLA-B*15:02 is associated with carbamazepine skin reactions in people of Indian origin (OR 38.5, Khor 2014), though numbers are small and a small Kerala series found few carriers. We say "associated", and we recommend testing rather than predicting.

**10. What would you do with more time or data?**
Partner with an epilepsy centre for consented, labelled PNES and epilepsy videos and EEG; replace placeholder thresholds with ones tuned and validated on real clips; prospective validation against video-EEG, the gold standard.

**11. What could go wrong?**
A wrong prior, a camera angle that hides the eyes (we return "unknown"), a headband that is noisier than hospital EEG, a variant misclassified by the lab. Each has a guard: unknown signs add nothing, ranges widen, conflicts are flagged, the lab owns variant calls.

## Facts to have ready

- Delay to the right PNES diagnosis: 7.2 years on average (Reuber 2002, doi:10.1212/wnl.58.3.493).
- EEG: 8-patient shipped replay model, in-sample chb01; larger 23-patient relative model AUROC 0.663 without normalization, 0.624 with baseline; no PNES validation; excluded from the probability.
- Video thresholds: placeholders, not tuned on real clips.
- Eyes closed: 50 of 52 PNES, 4 of 156 epileptic (Chung 2006).
- Status epilepticus time points for convulsive seizures: t1 = 5 min, t2 = 30 min (ILAE 2015, doi:10.1111/epi.13121). This is why the app raises an emergency banner at 5 minutes.
- Exome yield in epilepsy 34.2% vs panels 24.0% (Chang 2025).
- Lamotrigine worsened 17/21 Dravet-type patients (Guerrini 1998).

# Slides: SeizureLens (8 slides, with speaker notes)

> Historical draft. Review every claim against `docs/HOSTILE-CLINICAL-QUESTIONS.md` before use. The prototype is not clinically validated, and its probability and genetics outputs must not be used for patient decisions.

Style: ink background (#0b0f14), bone-white text, copper (#c0764a) for the one thing to look at on each slide, dusty red only for conflict and "avoid". One idea per slide, at most 25 words on the slide itself. Numbers on slides must match the table in `docs/study/` and the DOIs in `engine/`.

---

## 1. The problem

**On the slide:** "Seizure-like events are easy to confuse. The wrong answer takes years to fix."
Big number: **7.2 years** (average delay to a diagnosis of psychogenic non-epileptic seizures).

**Notes:** Two kinds of event look alike: epileptic seizures and psychogenic non-epileptic seizures, PNES. Treating the wrong one means the wrong drugs and years lost. In a series of 313 patients, PNES was diagnosed on average 7.2 years after the first event (Reuber 2002, Neurology, doi:10.1212/wnl.58.3.493). The gold standard, video-EEG in a hospital unit, is not available to many people.

---

## 2. The evidence: a phone video already helps

**On the slide:** "Experts watching phone videos: right 89.1% of the time. With history and exam: 78.6% to 95.2%."
Small print: "Tatum 2020, JAMA Neurology, 44 patients. Experts, not an app."

**Notes:** Tatum 2020 (doi:10.1001/jamaneurol.2019.4785), 44 outpatients (11 epileptic, 30 PNES, 3 physiological). Experts reading the video were right 89.1% of the time (95% CI 84.2-92.9) with specificity 93.3%; adding the video to history and examination raised correct diagnoses from 78.6% to 95.2%. Say clearly: this is evidence that **the video has value**. It is not our app's accuracy. We automate the first look, we do not replace the expert.

---

## 3. How it works

**On the slide:** video signs and clinician-entered observations feed the evidence ledger: "Probability + range + next step". Show experimental EEG and genetics as separate tracks.

**Notes:** Everything runs in the browser; nothing is uploaded. Video: rules that measure signs doctors already use (eye closure, head movement, limb synchrony, bursts), with MediaPipe in the browser. EEG: an experimental model, excluded from the probability, small enough to ship as a few numbers. Genes: a table of rules, each row sourced. The ledger multiplies published likelihood ratios onto the doctor's own starting estimate (Bayes' rule) and shows the range.

---

## 4. The ledger shows disagreement (the demo slide)

**On the slide:** "Eyes closed + bite on the side of the tongue = **39%**, range 3% to 92%. **The signs disagree: video-EEG needed.**"

**Notes:** Eyes closed: 50 of 52 PNES, 4 of 156 epileptic (Chung 2006, doi:10.1212/01.wnl.0000218160.31537.87), so a strong pull toward non-epileptic (likelihood ratio 0.03). A bite on the side of the tongue pulls the other way, likelihood ratio 21 but with a 95% range of 1.3 to 345 (Brigo 2012, doi:10.1016/j.yebeh.2012.06.020). The honest output is a wide range and a red banner, not a confident average. Unknown signs add nothing; signs in the same group are never counted twice.

---

## 5. The EEG clue: experimental, outside the probability

**On the slide:** "Slowing after the event, compared with this person's own calm EEG. **Experimental: not used in the probability.**"
Small print: "Trained on 8 children with epilepsy. Larger 23-patient AUROC 0.663 (0.624 with baseline). No PNES validation."

**Notes:** Trained on public hospital EEG from children with epilepsy (CHB-MIT, 8 patients, four forehead and temple channels). The shipped replay is in-sample: it is from patient chb01, one of the 8 the model was trained on, so it demonstrates the pipeline, not the accuracy; held out, chb01 was the second-worst patient (AUROC 0.57, 2 of 6 seizures caught). A larger 23-patient evaluation gives AUROC 0.663 without a baseline and 0.624 with one: weak, and the baseline does not improve it. There is no PNES validation; "a PNES event leaves a normal EEG" is an assumption a clinician must confirm. Because the evidence is experimental, the EEG is excluded from the probability. On our replayed example: 0 of 44 windows flagged before the seizure, 26 of 59 (44%) in the first two minutes after it, 0 of 71 after 256 seconds. The rule needs 50%, so the app says **borderline** and uses nothing. Show this: it is the honesty slide.

---

## 6. Genetics: green, amber, red, with a source for every row

**On the slide:** "SCN1A pathogenic: lamotrigine **red** (worse in 17 of 21 young patients). HLA-B*15:02: carbamazepine **red**."
Small print: "The lab classifies variants. Uncertain variants never flag. No flag does not mean safe."

**Notes:** Exome sequencing finds a cause in about a third of people with epilepsy (34.2% versus 24.0% for panels; Chang 2025, doi:10.1186/s13643-025-02896-y), but counsellors are scarce. The table has 19 rows; 16 verified against their paper, 3 held back because they rest on opinion. CPIC guideline (Phillips 2018, doi:10.1002/cpt.1004): HLA-B*15:02 carrier, not yet on the drug: do not use carbamazepine or oxcarbazepine (strong); most carriers do not react (positive predictive value about 7.7%), so we say "associated", not "predicts". Dravet: lamotrigine worsened seizures in 17 of 21 young patients (Guerrini 1998, doi:10.1111/j.1528-1157.1998.tb01413.x). Small series are shown as "worth considering", not "preferred".

---

## 7. Limits (say them before anyone asks)

**On the slide:** four lines: "Video: thresholds not tuned on real clips." "EEG: experimental, excluded; 8-patient training, 23-patient AUROC 0.663." "Genes: lab-called variants, 19 rows." "Nothing validated in patients."

**Notes:** We have not trained or validated against PNES recordings. Thresholds for the video rules are not tuned on real clips; synthetic tests do not establish clinical accuracy. The EEG is experimental and excluded from the probability: trained on children's hospital recordings, not a consumer headband; a larger 23-patient check reached AUROC 0.663 without a baseline and 0.624 with one. The gene table is a small, checked slice, not a drug-safety system. The prior is the doctor's. It supports a doctor; it is not a medical device.

---

## 8. Next steps

**On the slide:** "1. Consented videos and EEG with an epilepsy centre. 2. Replace placeholder thresholds. 3. Prospective test against video-EEG. 4. Clinician review of every gene row."

**Notes:** The ask: a clinical partner and consented, labelled data. With it: tune and then validate the video signs, validate the EEG on PNES recordings, and run a prospective study against video-EEG (the gold standard). Meanwhile every number in the app links to its paper, so a clinician can audit it today.

# SeizureLens: content and sources (file 3 of 3)

Everything you may put on screen, with where it comes from. **If a claim is not in this file, do not invent it; ask the owner.** Every statistic must show its source as a link to `https://doi.org/<DOI>`.

## 1. The numbers (all checked against the paper's abstract)
| Use on screen | Number | Source (DOI) |
|---|---|---|
| Delay to the right PNES diagnosis | **7.2 years** on average (313 patients) | Reuber 2002, Neurology: `10.1212/wnl.58.3.493` |
| Phone video reviewed by epilepsy experts | right diagnosis **89.1%** of the time (95% CI 84.2-92.9) | Tatum 2020, JAMA Neurology: `10.1001/jamaneurol.2019.4785` |
| Video added to history + exam | correct diagnoses rise from **78.6% to 95.2%** (44 patients: 11 epileptic, 30 PNES, 3 physiological) | same |
| Eyes closed during event | 50 of 52 PNES patients; 4 of 156 epileptic patients | Chung 2006, Neurology: `10.1212/01.wnl.0000218160.31537.87` |
| Bite on the side of the tongue | likelihood ratio 21.4 (CI 1.3-345) toward epileptic; a bite anywhere on the tongue is useless (1.5) | Brigo 2012, Epilepsy Behav: `10.1016/j.yebeh.2012.06.020` |
| Prolactin raised 10-20 min after | sensitivity 60%, specificity about 96% (generalized tonic-clonic); does not separate seizure from fainting | AAN, Chen 2005, Neurology: `10.1212/01.wnl.0000178391.96957.d0` |
| Heart-rate variability (CSI) | LR about 3.3; small in-sample study (26 vs 24 patients) | Ponnusamy 2012, Epilepsia: `10.1111/j.1528-1167.2012.03518.x` |
| Status epilepticus | convulsive seizure becomes an emergency at **5 minutes** (t1); 30 min (t2) | ILAE 2015, Trinka: `10.1111/epi.13121` |
| Exome sequencing in epilepsy | finds a genetic cause in about **34%** (34.2%); panels 24.0%; microarray 13.3% | Chang 2025, Syst Rev: `10.1186/s13643-025-02896-y` |
| Genetic testing guideline | strongly recommended for all unexplained epilepsy, with genetic counselling | NSGC 2022: `10.1002/jgc4.1646` |
| Lamotrigine in Dravet-type epilepsy | worsened **17 of 21** children (80%); stopping improved 18 of 19 | Guerrini 1998, Epilepsia: `10.1111/j.1528-1157.1998.tb01413.x` |
| HLA-B*15:02 and carbamazepine skin reactions | odds ratio **38.5** (95% CI 6.8-217) in Indian patients; "associated", never "predicts"; a small South Indian series found few carriers | Khor 2014, Epilepsia: `10.1111/epi.12802`; Amstutz 2014 guideline `10.1111/epi.12564`; Devi 2018 `10.1111/ijd.13812` |
| Post-event EEG suppression exists | a recognised phenomenon after convulsive seizures | Bauer 2017 `10.1093/brain/aww322`; Vlachou 2022 `10.1111/epi.17434` |
| PNES-vs-epilepsy signs (qualitative list) | long duration, fluctuating course, asynchronous movements, pelvic thrusting, side-to-side head movement, closed eyes, ictal crying, memory of event, no postictal confusion | Avbersek & Sisodiya 2010: `10.1136/jnnp.2009.197996` |
| Snoring-like breathing afterwards | favours a generalized epileptic seizure | Rosemergy 2013: `10.1016/j.yebeh.2012.12.024` |

## 2. Our own results (experimental; not in the probability)
The shipped replay model used EEG from 8 children in the public CHB-MIT set, 4 forehead/temple channels, tested on patients it never saw ("leave-one-patient-out"):
- **AUROC 0.73 ± 0.10** (best patient 0.86, worst 0.56). Likelihood ratios **LR+ 2.1 (1.5-3.0)** and **LR- 0.48 (0.30-0.64)**.
- It flagged 31 of 42 post-seizure periods. Stronger in the first 2 minutes (AUROC 0.78, LR+ 2.5, 36 of 42).
- In the 8-patient run a 5-minute personal baseline roughly doubled the evidence; the larger 23-patient run did not reproduce that gain.
- A larger 23-patient relative model reached **AUROC 0.663 without normalization and 0.624 with baseline normalization**: weak, and the baseline did not improve it.
- The demo replay is from patient chb01, one of the 8 training patients: **in-sample, not a test**; held out, chb01 scored AUROC 0.57 and caught 2 of 6 seizures.
- No PNES validation: CHB-MIT contains only epileptic patients.
- The app shows the EEG as an experimental screen and **excludes it from the probability**; the ledger weights below are video and hand-entered signs only.
- Honest summary line: **"Experimental and weak; not used in the probability."**

## 3. Ledger signs and weights (the interactive demo uses these)
| Sign | If present (LR) | If absent (LR) | Uncertainty |
|---|---|---|---|
| Eyes closed | 0.030 (-> PNES) | 20.6 (-> epileptic) | sd of log LR 0.47 / 0.62 |
| Side-of-tongue bite | 21.4 | 0.785 | sd 1.42 / 0.055 |
| Prolactin raised (10-20 min) | 15 | 0.42 | assumed sd 0.5 |
| Heart-rate variability high | 3.3 | 0.16 | assumed sd 0.6, small study |
| Post-event EEG slowing (our model) | — (not used) | — (not used) | Experimental; excluded from the probability |
Method: odds multiply; log LRs add; range = log-odds ± 1.96 × sqrt(sum of variances); only the strongest sign in each group counts; conflict banner when one sign is at least 5x toward epileptic and another at least 5x toward PNES. All of it is done by `engine/ledger.js`; the app passes video and hand-entered signs only.

## 4. Genetics claims: status
- **Verified by us:** SCN1A + lamotrigine (Guerrini 1998), HLA-B*15:02 + carbamazepine (Khor 2014, Amstutz 2014).
- **Written by claude-2, re-verification in progress:** 13 more rows (HLA-A*31:01, POLG, CYP2C9, SCN2A, SCN8A, KCNQ2, TSC1/2, ALDH7A1, SLC2A1, and others). **Show only rows with `verified: true`, and only after the owner says the re-check is finished.**
- Always show: "No flag does not mean safe." Variants of uncertain significance never flag anything. The tool does not classify variants: the lab does.

## 5. Microcopy you can use
- Banners: "Example case, not patient data." / "Replayed example recording (CHB-MIT, PhysioNet), not live." / "Illustration" (on animations) / "Signs disagree: video-EEG needed." / "Event longer than 5 minutes: emergency." / "Evidence, not a verdict."
- Unknown state: "Not observed. This changes nothing."
- Footer: "A hackathon prototype built with AI agents. Not a medical device. Supports a doctor; never diagnoses."
- Privacy: "Your video is analysed in this browser and never leaves your device."
- Protein-fold caption (required): "Illustrative fold. SeizureLens does not predict protein structure; it looks up lab-reported variants in a sourced table."
- EEG caption (required): "Experimental. Trained on epileptic EEG only; compares post-event slowing with this person's own baseline, not with PNES, and is not used in the probability."

## 6. Never say
- That it diagnoses, detects epilepsy or PNES, or is clinically validated, FDA/CE cleared, or "AI-powered diagnosis".
- Any accuracy beyond section 2. No invented patients, testimonials, hospital logos or partner names.
- That the EEG changes the probability, or that any EEG result has been validated against PNES.
- That the video thresholds have been tuned on real clips.
- That the protein animation predicts anything.
- "Safe" for a drug without a flag.

## 7. Plain-language glossary (for tooltips)
- **Epileptic seizure:** abnormal electrical activity in the brain. **PNES:** seizure-like events not caused by epileptic discharges; diagnosis and treatment require clinician assessment, including for coexisting epilepsy.
- **Likelihood ratio (LR):** how many times more likely a sign is in epileptic than in PNES events. 1 = no information; 20 = strong; 0.05 = strong the other way.
- **Prior:** the doctor's starting estimate before seeing any sign.
- **Range:** how uncertain the answer is. A wide range means thin evidence.
- **EEG slowing:** brain waves slow down after many epileptic seizures.
- **Baseline:** 5 calm minutes of EEG recorded from the same person first.
- **AUROC:** 0.5 is a coin flip, 1.0 is perfect.
- **Variant (genetics):** a spelling change in a gene. The lab says whether it is harmful; the tool only looks it up.

## 8. Credits and licences (put in the footer or an About page)
- EEG replay data: CHB-MIT Scalp EEG Database, PhysioNet, Open Data Commons Attribution 1.0. Cite: Shoeb 2009 (MIT thesis) and Goldberger et al. 2000 (PhysioNet).
- MediaPipe (Google): Apache-2.0. Three.js: MIT.
- The brain mesh is **private** until its licence is cleared (derived from the Colin 27 average brain; repository `alperbayram/3DBrainmodel` has no licence). Do not publish it without the owner's go-ahead.
- Source code of this project: the owner decides the licence.

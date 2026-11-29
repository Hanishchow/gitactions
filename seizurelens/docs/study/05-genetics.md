# 5. Genetics: the drug-safety check

Question it answers: before the first prescription, does this patient's genetic result make an anti-seizure drug unsafe or unlikely to work?

## Why genetics belongs in epilepsy

- Exome sequencing finds a genetic cause in about 34% of epilepsy patients, and in 34.7% of epileptic encephalopathy (Chang 2025 meta-analysis of 416 studies, doi:10.1186/s13643-025-02896-y). Exome beat panels (34.2% vs 24.0%) and microarray (13.3%).
- Guidelines strongly recommend testing everyone with unexplained epilepsy, with a genetic counsellor to interpret (NSGC practice guideline, Smith 2023, online 2022, doi:10.1002/jgc4.1646). Counsellors are scarce, which is the gap this fills.

## Two kinds of genetic information

1. **The disease gene.** Some results should change which drug is used.
   - Verified: in severe myoclonic epilepsy of infancy (Dravet syndrome; usually SCN1A), lamotrigine worsened 17 of 21 children, and stopping it improved 18 of 19 (Guerrini 1998, doi:10.1111/j.1528-1157.1998.tb01413.x).
2. **The drug-reaction gene.** Some people carry a variant that makes a drug dangerous for *them*.
   - Verified: HLA-B*15:02 and carbamazepine skin reactions (Stevens-Johnson syndrome). In Indians, OR 38.5 (95% CI 6.8-217) even though the allele is not common (Khor 2014, doi:10.1111/epi.12802). The guideline: strongly raised risk where the allele is common; HLA-A*31:01 relates to other hypersensitivity reactions; positive predictive value is low, so most carriers do not react (Amstutz 2014, doi:10.1111/epi.12564).
   - A small South Indian series (12 cases) found only one carrier, so the picture within India is not settled (Devi 2018, doi:10.1111/ijd.13812). Use the word "associated", never "predicts".

## How the check works

`engine/genes.json`: one row per gene or allele: the variant classes that count, the drug, the advice (avoid / caution / prefer), the evidence type, and the source DOI.
Input: a list of variants the lab already called as pathogenic or likely pathogenic, plus HLA results. We do not interpret raw DNA and we do not classify variants ourselves.
Output: per drug, green / amber / red, with the row's source. Variants of uncertain significance never turn anything red.

## Verification status (re-checked in Round 2: see `verification-genes.md`)

19 rows; 16 verified, 3 hidden. Advice levels: `avoid` (red), `caution` (amber), `prefer` (green, favoured), `consider` (green, "worth considering": tiny series).

| Row | Level | Basis |
|---|---|---|
| SCN1A + lamotrigine | avoid | worse in 17 of 21 young patients with Dravet-type epilepsy (Guerrini 1998); one uncontrolled series |
| HLA-B*15:02 + carbamazepine | avoid | CPIC strong recommendation for people not yet on the drug (Phillips 2018, doi:10.1002/cpt.1004); OR 38.54 (95% CI 6.83-217.34) in Indians (Khor 2014); positive predictive value about 7.7% |
| HLA-B*15:02 + oxcarbazepine | avoid | CPIC strong recommendation; positive predictive value about 0.73% |
| HLA-A*31:01 + carbamazepine | avoid | CPIC strong recommendation if alternatives exist; consider with closer monitoring if none |
| HLA-B*15:02 + phenytoin | caution | CPIC: consider another drug unless the benefit clearly outweighs the risk |
| CYP2C9 + phenytoin | caution | CPIC dosing guideline (dose numbers not copied) |
| POLG + valproate | avoid | 53 of 102 exposed patients with recessive variants died (Ratnaike 2024); needs two alleles |
| SCN2A + sodium channel blockers | caution | helpful under 3 months of age, rarely helpful and sometimes harmful after (Wolff 2017); the tool does not know the age at onset |
| KCNQ2 + carbamazepine, oxcarbazepine | prefer | cohort of 282, loss-of-function variants (Millevert 2026) |
| KCNQ2 + phenytoin | consider | 15 patients (Pisano 2015) |
| SCN8A + phenytoin | consider | 4 children (Boerma 2016) |
| TSC1 / TSC2 + vigabatrin | prefer | infantile spasms; first-line in 28 guidelines; retinal toxicity caveat (Chiron 2016) |
| ALDH7A1 + pyridoxine | prefer | consensus guideline; needs two alleles |
| SLC2A1 + ketogenic diet | prefer | international consensus (Klepper 2020) |
| SCN1A + carbamazepine / oxcarbazepine / phenytoin | hidden | opinion piece only (Delgado-Escueta 2008) |

A clinician must confirm the list (last section of `verification-genes.md`) before any gene row is shown to patients. Nothing is claimed about Glut1 deficiency drug avoidance, lacosamide, eslicarbazepine, or SCN1A with sodium channel blockers other than lamotrigine: no source was read.

## Check yourself

1. Why does a rare allele still justify testing everyone?
2. A patient carries HLA-B*15:02 and has epilepsy. What exactly does the app say, and what does it not say?
3. Why do variants of uncertain significance never turn a light red?
4. Why does the app never classify variants itself?

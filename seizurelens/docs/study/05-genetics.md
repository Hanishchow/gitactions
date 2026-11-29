# 5. Genetics: the drug-safety check

Question it answers: before the first prescription, does this patient's genetic result make an anti-seizure drug unsafe or unlikely to work?

## Why genetics belongs in epilepsy

- Exome sequencing finds a genetic cause in about 34% of epilepsy patients, and in 34.7% of epileptic encephalopathy (Chang 2025 meta-analysis of 416 studies, doi:10.1186/s13643-025-02896-y). Exome beat panels (34.2% vs 24.0%) and microarray (13.3%).
- Guidelines strongly recommend testing everyone with unexplained epilepsy, with a genetic counsellor to interpret (NSGC 2022, doi:10.1002/jgc4.1646). Counsellors are scarce, which is the gap this fills.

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

## Verification status (be honest about it)

| Row | Status |
|---|---|
| SCN1A: avoid lamotrigine | verified (Guerrini 1998) |
| HLA-B*15:02: carbamazepine | verified (Khor 2014, Amstutz 2014) |
| Other genes (POLG and valproate, CYP2C9 and phenytoin, SCN2A/SCN8A, TSC1/2, ...) | **to verify in task T7 before they appear in the app.** Do not demo a row without a source |

## Check yourself

1. Why does a rare allele still justify testing everyone?
2. A patient carries HLA-B*15:02 and has epilepsy. What exactly does the app say, and what does it not say?
3. Why do variants of uncertain significance never turn a light red?
4. Why does the app never classify variants itself?

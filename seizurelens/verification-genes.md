# Verification of `engine/genes.json` (Round 2, part A)

Checked on 2026-11-29 by claude-2, as a sceptic of its own table. For every row I re-read the PubMed record (title, journal, year, design, numbers in the abstract) and, where the abstract was not enough, the open full text of the guideline (PMC5847474 for the CPIC carbamazepine guideline, PMC7831382 for the CPIC phenytoin update). Everything below is in my own words; no long passages were copied.

**Result in one line:** the table now has 19 rows. 16 are supported at their stated level (2 of those lowered to `consider`, 1 raised to `avoid`, 1 new, vigabatrin caveat added); 3 rows (SCN1A with carbamazepine, oxcarbazepine, phenytoin) rest on opinion only and are `verified: false`, so the app will not show them.

## What changed in the table

- New advice level **`consider`**: the drug stays green and is marked "worth considering". Used for the two tiny series (SCN8A + phenytoin, 4 children; KCNQ2 + phenytoin, 15 patients). `drugLights` returns `considered: true` for it; `favoured` is only for `prefer`. A warning from another gene still wins and the result is flagged `conflict`.
- HLA-B*15:02 + carbamazepine: the CPIC guideline is now the primary source; the two earlier papers back it.
- New row HLA-B*15:02 + oxcarbazepine (avoid): without it the table would have shown oxcarbazepine as green for a carrier, and "favoured" for a KCNQ2 patient who is also a carrier.
- HLA-A*31:01 + carbamazepine raised from `caution` to `avoid` after reading CPIC's recommendation table.
- Vigabatrin retinal toxicity: sourced and added to the TSC rows.
- Sodium channel blocker class: now the four drugs a source names. Lacosamide and eslicarbazepine were dropped (no source read).
- Wording fix: the KCNQ2 + phenytoin note had mixed up two figures from the abstract.
- Tests added or updated in `engine/genes.test.js`; the whole engine suite passes (59 tests).

## Row by row

Columns: DOI resolves = the DOI leads to a PubMed record; title = matches the row's `citation`; design = matches the row's `evidence`; numbers = the figures in `note` appear in the abstract (or the full text where stated); advice supported = yes / partly / no.

| Row | DOI resolves | Title matches | Design matches | Numbers found | Advice supported | Change |
|---|---|---|---|---|---|---|
| SCN1A + lamotrigine, avoid | yes (10.1111/j.1528-1157.1998.tb01413.x) | yes, Guerrini 1998 | yes: 21 patients with severe myoclonic epilepsy, 20 add-on and 1 monotherapy | yes: worse in 17 (80%), unchanged 3, better 1 | **yes** for Dravet syndrome. One uncontrolled series, but the harm is large and clearly stated | `evidence` now says "case series (21 patients)"; note says the series was Dravet only |
| SCN1A + carbamazepine / oxcarbazepine / phenytoin, caution | yes (10.1111/j.1528-1167.2008.01922.x) | yes, Delgado-Escueta 2008 (debate article) | **no**: an invited opinion piece, not a study | none: it says sodium channel blockers "should be avoided" in SCN1A epilepsy | **no** | 3 hidden rows added, `verified: false`, evidence "expert opinion" |
| HLA-B*15:02 + carbamazepine, avoid | yes: cpt.1004, epi.12802, epi.12564 | yes: Phillips 2018 (CPIC), Khor 2014, Amstutz 2014 | yes: guideline plus meta-analysis | yes: OR 38.54 (95% CI 6.83-217.34) in Indians (Khor abstract). PPV about 7.7% for carbamazepine SJS/TEN (CPIC full text, not the abstract) | **yes**. CPIC full text: HLA-B*15:02 positive and carbamazepine-naive: do not use carbamazepine, strong recommendation. Not for people who took it more than 3 months without a reaction (extremely low risk, not zero). The Khor and Amstutz abstracts alone only say "strongly associated" and "strongly increased risk" | primary DOI changed to CPIC; note rewritten |
| HLA-B*15:02 + oxcarbazepine, avoid (new) | yes (cpt.1004) | yes | guideline | PPV about 0.73% (CPIC full text) | **yes**: oxcarbazepine-naive and positive: do not use, strong | row added |
| HLA-A*31:01 + carbamazepine | yes | yes | guideline | abstract: associated with hypersensitivity and SJS/TEN; full text: recommendation table | was caution; **now avoid**: CPIC, carbamazepine-naive and alternatives available: do not use (strong); if no alternative: consider with closer monitoring (optional) | raised to avoid; conditions written in the note |
| POLG + valproate, avoid | yes (10.1136/bmjno-2024-000650) | yes, Ratnaike 2024 | yes: systematic review of patient-level data (156 patients, 90 publications) | yes: fatal in 53 of 102 valproate-exposed patients with recessive POLG variants (52%) | **yes**: the authors recommend valproate is contraindicated for recessive POLG disease. Heterozygous common variants were not associated with toxicity in another cohort (Hynynen 2018, doi:10.1111/epi.14568) | none (the two-allele rule stays) |
| CYP2C9 + phenytoin, caution | yes (cpt.2008, clpt.2014.159) | yes, Karnes 2021 and Caudle 2014 | yes: guideline | abstract: narrow therapeutic index, large differences between patients, partly CYP2C9. No numbers copied | **yes** as caution: a stated risk, dosing recommendations in the guideline tables. Dose numbers were not read | none |
| HLA-B*15:02 + phenytoin, caution | yes (cpt.2008) | yes | guideline | abstract: associated with increased risk of SJS/TEN; full text: consider an anticonvulsant other than phenytoin unless the benefit clearly outweighs the risk; a negative test does not remove the risk | **yes** at caution. The guideline says "consider another drug", so `avoid` would overreach | note rewritten; the earlier note "consider raising to avoid" is withdrawn |
| SCN2A + sodium channel blockers, caution | yes (10.1093/brain/awx054) | yes, Wolff 2017 | yes: 71 new and 130 reviewed patients; treatment reviewed in 66 | yes: helpful under 3 months, rarely effective from 3 months, sometimes worse | **yes**, but only a prescriber who knows the onset age can use it | class list changed (see above) |
| SCN8A + phenytoin | yes (10.1007/s13311-015-0372-8) | yes, Boerma 2016 | yes: 4 children | yes: good response to high-dose phenytoin, relapse when reduced | `prefer` was **too strong** for 4 children | **lowered to consider** |
| KCNQ2 + carbamazepine, prefer | yes (10.1093/brain/awag277; epi.12984) | yes, Millevert 2026; Pisano 2015 | yes: 282 individuals, retrospective, loss-of-function variants | yes: sodium channel blockers, especially carbamazepine and oxcarbazepine, most effective; early start (up to 1 month) linked to earlier seizure offset | **yes** at prefer for loss-of-function variants; the tool cannot see functional effect | none |
| KCNQ2 + oxcarbazepine, prefer | yes | yes | yes | yes (named with carbamazepine) | **yes** | none |
| KCNQ2 + phenytoin | yes (epi.12984) | yes, Pisano 2015 | yes: 15 patients | abstract: 6 patients (40%) seizure control within 2 weeks of carbamazepine, 5 (33%) seizure-free with phenytoin | `prefer` **too strong** for 15 uncontrolled patients; note had mixed up the two figures | **lowered to consider**; note fixed |
| TSC1 / TSC2 + vigabatrin, prefer | yes (epi.70329; 10.1080/14737175.2023.2216385; 10.1517/14656566.2016.1161026; 10.1212/WNL.0b013e318259e2cf) | yes: Erdemir 2026, Prezioso 2023, Chiron 2016, Go 2012 | yes: guideline comparison, systematic review, review, retired US guideline | yes: 28 guidelines, vigabatrin universally first-line for spasms in TSC; 231/343 responders (67%); 29/33 spasm-free (88%) in the three trials | **yes** for infantile spasms in TSC. The caveat that was missing is now sourced: vigabatrin has a frequent and irreversible retinal toxicity (Chiron 2016); the 2012 US guideline preferred hormonal therapy except in TSC | caveat added to the note and `otherDois` |
| ALDH7A1 + pyridoxine, prefer | yes (10.1016/j.ymgme.2011.05.014; jimd.12332) | yes: Stockler 2011, Coughlin 2021 | yes: recommendations and consensus guideline | yes: respiratory arrest possible with the first dose; lysine-restricted diet and arginine as adjuncts | **yes** | none |
| SLC2A1 + ketogenic diet, prefer | yes (10.1002/epi4.12414) | yes, Klepper 2020 | yes: international consensus, 23 experts | yes (n = 23) | **yes**: ketogenic diet therapies are the standard treatment. It is a diet, not a drug | none |

## What I could not verify

- Only abstracts (and the two CPIC full texts) were read. Where a row depends on details inside a full text (the SCN2A drug list, the KCNQ2 subgroup results, the TSC trial designs), the row says so or I did not use the detail.
- The CPIC **dose numbers** for CYP2C9 were not read and are not in the table.
- No sodium-channel-blocker source covering lacosamide or eslicarbazepine was found; they are not in the class.
- No consensus statement on SCN1A and sodium channel blockers other than lamotrigine was found; those three rows stay hidden.
- Glut1 deficiency drug avoidance (for example phenobarbital) was not sourced and is not in the table.
- The 2026 papers (Millevert 2026, Erdemir 2026) were read as abstracts only and are recent; a clinician should look at them in full.

## What a clinician must confirm before this is shown to patients

1. That "avoid" for HLA-B*15:02 and HLA-A*31:01 applies as worded: **only to people who have not already taken the drug** (CPIC), and that "no flag" never means "safe".
2. The wording and monitoring plan for vigabatrin (retinal toxicity, who monitors, how) before any TSC row is shown.
3. Whether SCN1A + lamotrigine should read "avoid" for every SCN1A variant, or only in Dravet syndrome (the evidence is a Dravet series).
4. That showing the drug names at all is acceptable for this tool, and whether "consider" is the right word for the two small series.
5. The sodium channel blocker list for SCN2A, and the onset-age caveat (the tool does not know the age at onset).
6. The two recessive rows (POLG, ALDH7A1): that two alleles are needed before anything turns red or favoured, and how a lab report should show zygosity.
7. Any row that depends on a phenotype the tool cannot see (Dravet, loss-of-function versus gain-of-function in KCNQ2 and SCN2A, infantile spasms in TSC).

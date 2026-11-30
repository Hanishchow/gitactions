# ILAE references for the genetics research pipeline

Reviewed 30 November 2026. The present prototype handles entered genetic classifications and selected gene–drug research examples. It does not analyse DNA, measure epigenetic changes such as DNA methylation, or provide prescribing advice. The references below do not validate the software or authorize patient care.

## Sources and how to use them

1. [ILAE Genetic Literacy series](https://www.ilae.org/education/genetic-literacy): educational entry point. Use it to explain genetic terminology and link clinicians to the original articles; it is not a replacement for rule-specific evidence.
2. [Primer Part 1: The building blocks of epilepsy genetics](https://doi.org/10.1111/epi.13381) (2016): background for genes, variants and inheritance. Use in educational material and when designing the input data dictionary, not as an automated variant classifier.
3. [Primer Part 2: Paradigm shifts in epilepsy genetics](https://doi.org/10.1111/epi.14193) (2018): background reference for the educational review. The publisher page was not accessible during this review; no implementation or clinical recommendation is based on its full text.
4. [Clinical application of pharmacogenetics for adverse reactions to antiepileptic drugs](https://doi.org/10.1684/epd.2019.1087) (2019): background on drug adverse-reaction pharmacogenetics. Each gene–drug rule still requires its applicable, current guideline and clinical context; do not automatically turn the educational review into an individual drug recommendation.
5. [Current practice in diagnostic genetic testing of the epilepsies](https://pmc.ncbi.nlm.nih.gov/articles/PMC10752379/) (ILAE Genetics Commission, 2022): reference for genetic testing, pre- and post-test counselling and follow-up. Use for a clinician-reviewed workflow and to explain limitations of negative or uncertain findings.

## Gaps to resolve before clinical use

- A clinical pharmacogeneticist and epilepsy specialist must review each rule, exact variant, phenotype, inheritance, treatment history, sources and applicable current guidance.
- The existing gene-only SCN1A rule can overgeneralize evidence from Dravet syndrome; it needs phenotype and mechanism review. No flag is not proof of safety.
- Unsupported notation, missing information and variants of uncertain significance must not silently become reassuring results. The app withholds results for unrecognized entries; coverage is incomplete.
- Record the date, source version, reviewer and rationale for each verified rule; reassess when evidence or laboratory classifications change.
- Establish a lawful, consented research workflow and independent clinical evaluation before considering use in patient care.

No new gene–drug recommendation or model performance claim was derived from these educational references.

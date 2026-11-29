# Literature sweep for the nine qualitative signs (Round 2, part C)

Done 2026-11-29 by claude-2. **Nothing here is in the ledger; claude-main decides.** Machine-readable version: `lr_candidates.json` (one object per sign). The LR method is the ledger's `lrFromCounts` (0.5 added to every cell); `lrPresent` is the LR toward "epileptic" when the sign is present (below 1 for a PNES sign).

## What I could and could not do

I searched PubMed and read abstracts, plus the open full text where one exists. Most primary studies in the Avbersek and Sisodiya review (doi:10.1136/jnnp.2009.197996, 34 studies) are **paywalled and have no open full text**, and their 2x2 counts sit in the full text. So I could not read counts for most signs. I did **not** invent or back-fill any number. Where a count below is "derived", it is arithmetic on figures that are printed in the abstract (a percentage times a stated group size), and I say which.

## Result per sign

| Sign | Usable counts? | Best candidate | pnesYes / pnesNo / esYes / esNo | lrPresent / lrAbsent (sd of log) |
|---|---|---|---|---|
| Long duration | partly (derived, event level) | Seneviratne 2017, Epilepsy Behav, doi:10.1016/j.yebeh.2016.10.024; 341 PNES and 441 ES events, 138 patients | 222 / 119 / 31 / 410 | 0.110 / 2.66 (0.18 / 0.075) |
| Fluctuating course | partly (derived) | Kałużny 2026, Neurol Neurochir Pol, doi:10.5603/pjnns.109229; 51 versus 51 matched patients | 34 / 17 / 11 / 40 | 0.333 / 2.31 (0.28 / 0.21) |
| Asynchronous movements | no counts | pooled PLR 10.2 (95% CI 2.8-37.7, 3 studies) from Muthusamy 2022, Neurol Clin Pract, doi:10.1212/CPJ.0000000000001170 | none | none |
| Pelvic thrusting | partly (derived) | Kałużny 2026 (same sample) | 22 / 29 / 3 / 48 | 0.156 / 1.64 (0.54 / 0.13) |
| Side-to-side head movement | none | none controlled with figures | none | none |
| Ictal crying | none | studies report only the people who cried | none | none |
| Memory of the event | none | Syed 2011 measured awareness during the event, no counts | none | none |
| No postictal confusion | none | Syed 2011, no counts | none | none |
| Postictal stertorous breathing | none in the abstracts | Rosemergy 2013, doi:10.1016/j.yebeh.2012.12.024 (59 GTCS and 13 PNES events); Azar 2008, doi:10.1111/j.1528-1167.2007.01215.x | none | none |

## The three signs with numbers, and why to be careful

- **Long duration.** The counts come from a sensitivity of 65% and a specificity of 93% at a cut-off of 123.5 s, which the authors chose because it was best on the same data, so it flatters the sign. Events, not patients, were counted (138 patients), so the log-LR sd is too small. The same abstract gives OR 23.8 (95% CI 7.9-71.3) for 5 minutes or longer. A 45-study review (Xue 2026, doi:10.1016/j.seizure.2026.05.016) says no single cut-off reliably separates the groups and that measured duration depends on how onset and end are defined. **The ledger's `long_duration` is qualitative and the extractor's cut-off is still null: do not turn 123.5 s into a threshold on this evidence alone.**
- **Fluctuating course and pelvic thrusting.** One retrospective, matched, 2026 sample of 51 versus 51 patients, read from percentages in the abstract (66.7% versus 21.6%, and 43.1% versus 5.9%); the same abstract says sustained eye closure was 90.2% versus 31.4% (not needed, the ledger has Chung 2006). The definitions of the two signs are not in the abstract. Pelvic thrusting is also common in frontal lobe epilepsy (24% in Geyer 2000, doi:10.1212/wnl.54.1.227, group sizes not in the abstract), so the result depends on which epilepsies the control group contains.
- Both 2026 papers are very recent and I only saw the abstracts. Please read their methods before any number goes into the ledger.

## Studies rejected, and why

- **Syed 2011** (Annals of Neurology, doi:10.1002/ana.22345): prospective and well designed, but it tested 45 signs with a regression method and reports only six reliable ones (awareness preserved, eye flutter, bystanders can intensify or alleviate; abrupt onset, eye-opening, postictal confusion or sleep). None of the nine signs here appears with counts in the abstract.
- **Azman Iste 2023 (Hacettepe) and Asadi-Pooya 2016 (Jefferson), ictal crying**: they searched reports for crying and counted who cried (37 PNES and 6 ES of 1,983 patients; 27 PNES and 5 epilepsy of 5,133), but the abstracts do not give how many patients had PNES or epilepsy in total, so no 2x2 table can be built. Retrospective term searches also select the people who cried first.
- **Nežádal 2011** (asynchronous limb movement 37.8%, side-to-side head movement 32.4% of 111 PNES patients) and **Leis 1992** (47 PNES patients): PNES only, no epileptic group.
- **Pejanovic-Skobic 2026** (43 patients, duration over 2 minutes in 71.4% versus 10.3%): group sizes not stated and the sample is tiny.
- **Robin 2026** (101 versus 101 matched patients; pelvic thrusting, eye closure, back arching, ictal crying all "significantly more frequent" in functional seizures): the abstract has no counts. It is the most promising one to read in full.
- **Hopkins 2020** (postictal stertor, doi:10.1016/j.yebeh.2020.107103): only epileptic seizure types, no PNES group.

## What would settle the rest (for a human with journal access)

1. Full text of **Muthusamy 2022**: its forest plots give per-study counts for asynchronous movements and any other sign it pooled.
2. Full text of **Robin 2026** and **Kałużny 2026**: definitions and counts for pelvic thrusting, ictal crying and fluctuating course.
3. **Rosemergy 2013** and **Azar 2008** for stertorous breathing (convulsive events only).
4. The primary studies Avbersek 2010 lists for each sign: Gates 1985, Leis 1992, Saygi 1992 (doi:10.1212/wnl.42.7.1274), Geyer 2000.

## Cautions that apply to every candidate

- Video-EEG units see selected patients (those who failed treatment or were referred for diagnosis), not everyone who has an event at home. LRs measured there may not transfer to a family's phone video.
- Signs are not independent (the 2026 sample found eye closure, pelvic thrusting and opisthotonus co-occurring). The ledger multiplies signs; it should not multiply two that always arrive together. The ledger already keeps one sign per group; the new signs would need groups.
- Convulsive-only signs (stertorous breathing) must not be applied to non-convulsive events.

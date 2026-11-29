# 1. Big picture: what runs where, and what each part makes happen

Read this first. Everything else in `docs/study/` zooms into one row of this table.

```
family films event ─► video signs ─┐
headband (optional) ─► EEG model ──┼─► evidence ledger ─► probability + range ─► doctor report
variant file ────────► gene table ─┘                         │
                                                             └─► next-best-test, alerts
```

| Stage | Learned or rules? | Evidence it rests on | Runs where | What it actuates (what the user sees or does) |
|---|---|---|---|---|
| Coach | rules | clinical practice | browser | Prompts "film the face", starts the duration clock, starts a 10-20 min prolactin countdown when the event ends |
| Video signs | **rules** (no public PNES video dataset exists) | Chung 2006, Avbersek 2010 | browser (MediaPipe) | Each sign becomes true / false / unknown with a timestamp; unknown never changes the probability |
| EEG model | **trained** | CHB-MIT (epileptic EEG only) | trained on the server, runs in the browser as 11 numbers and a logistic formula | "Post-event slowing present / absent" enters the ledger as one more sign |
| Evidence ledger | maths | each sign's published likelihood ratio | browser | Probability of epileptic with a range, a **conflict** banner, and a "do this next" suggestion |
| Gene table | rules | CPIC / published case series | browser | Green / amber / red light per anti-seizure drug |
| Report | templates | all of the above | browser | A printable page where every number links to its paper |

## The three honest limits (say these before a judge asks)

1. The EEG model has seen only epileptic patients. It can say "slowing after the event", never "this is PNES". Its likelihood ratio in the ledger is against a normal baseline EEG, and "PNES looks like a normal EEG afterwards" is an assumption from the literature.
2. The video signs are rules with published weights, not a trained network. We will tune thresholds on a handful of acted clips, which proves the pipeline works, not that it is clinically accurate.
3. It supports a doctor. It does not diagnose, and the prior is the doctor's.

## How to study this

Order: 01 (this) -> 03 ledger (the maths everything feeds) -> 02 EEG -> 04 video -> 05 genetics -> 06 judge questions.
Each file ends with "check yourself" questions. If you can answer them without looking, you can defend that part.

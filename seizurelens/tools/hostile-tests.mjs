// Failure-example tests for the hostile review. Run against a checkout of the repository:
//   node hostile-tests.mjs <path/to/seizurelens>
// No patient data, no network: synthetic inputs only. Node 22.18+ (runs the app's .ts files directly).
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const root = process.argv[2];
const load = (p) => import(pathToFileURL(join(root, p)).href);
const { posterior } = await load('engine/ledger.js');
const { drugLights, unusedVariants } = await load('engine/genes.js');
const { parseVariants } = await load('app/src/genetics.ts');
const { extractSigns } = await load('app/src/signs/extract.ts');
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const logit = (p) => Math.log(p / (1 - p));
const pc = (p) => (p * 100).toFixed(1) + '%';
const out = {};

// ---- 1. the four scored signs sit in four different groups, so the "one sign per group" guard never applies ------
const groups = {};
{
  const { SIGNS } = await load('engine/ledger.js');
  for (const s of SIGNS.filter((x) => !x.qualitative)) (groups[s.group] ??= []).push(s.id);
}
out.groups = groups;

// ---- 2. dependence between signs: shrink the summed log-LR (a crude stand-in for conditional dependence) ---------
const scen = (name, prior, obs) => {
  const r = posterior({ prior, observations: obs });
  const sum = r.contributions.reduce((s, c) => s + c.logLR, 0);
  const row = { name, prior, naive: r.probEpileptic, interval: r.interval, product_LR: Math.exp(sum) };
  for (const s of [0.75, 0.5]) row['shrink_' + s] = sigmoid(logit(prior) + s * sum);
  return row;
};
out.dependence = [
  scen('tongue bite + prolactin + HRV (all three point to a convulsive epileptic event)', 0.5, { lateral_tongue_bite: true, prolactin_raised: true, hrv_csi_high: true }),
  scen('same, prior 20%', 0.2, { lateral_tongue_bite: true, prolactin_raised: true, hrv_csi_high: true }),
  scen('eyes open + prolactin raised (dossier fixture 4)', 0.5, { eyes_closed: false, prolactin_raised: true }),
];

// ---- 3. measurement error: the ledger takes an extractor's "eyes open" as if it were a clinician's observation -----
// Hypothetical misclassification rates (the extractor has never been run on real video, so the true ones are unknown).
const chung = { epiOpen: 152 / 156, epiClosed: 4 / 156, pnesOpen: 2 / 52, pnesClosed: 50 / 52 };
const lrOpen = (seOpen, falseOpen) => ((chung.epiOpen * seOpen + chung.epiClosed * falseOpen) / (chung.pnesOpen * seOpen + chung.pnesClosed * falseOpen));
out.measurement_error = [
  { reads_open_when_open: 1.0, reads_open_when_closed: 0.0, LR_open: lrOpen(1, 0), posterior_from_50: sigmoid(Math.log(lrOpen(1, 0))) },
  { reads_open_when_open: 0.9, reads_open_when_closed: 0.1, LR_open: lrOpen(0.9, 0.1), posterior_from_50: sigmoid(Math.log(lrOpen(0.9, 0.1))) },
  { reads_open_when_open: 0.9, reads_open_when_closed: 0.2, LR_open: lrOpen(0.9, 0.2), posterior_from_50: sigmoid(Math.log(lrOpen(0.9, 0.2))) },
];
// prolactin: specificity is the weak number; the ledger assumes sd 0.5 on log LR for LR+ = 0.6/0.04 = 15
out.prolactin = [0.9, 0.93, 0.96, 0.99].map((spec) => ({ specificity: spec, LR_plus: 0.6 / (1 - spec) }));

// ---- 4. genetics: realistic lab wording ---------------------------------------------------------------------------
const inputs = [
  'SCN1A pathogenic', 'SCN1A likely pathogenic', 'SCN1A pathogenic variant', 'SCN1A Pathogenic (class 5)', 'SCN1A P', 'SCN1A c.2589+2dupT pathogenic',
  'SCN1A not pathogenic', 'HLA-B*15:02 positive', 'HLA-B*1502 positive', 'HLA-B 15:02 positive', 'HLA-B*15:02 carrier heterozygous', 'HLA-B*15:02 negative',
  'POLG pathogenic heterozygous', 'POLG pathogenic homozygous', 'SCN1A VUS', 'SCN1a pathogenic',
];
out.genetics = inputs.map((text) => {
  const { variants, errors } = parseVariants(text);
  const lights = drugLights(variants);
  const flagged = Object.entries(lights).filter(([, v]) => v.light !== 'green').map(([d, v]) => `${d}:${v.light}`);
  const unused = unusedVariants(variants).map((u) => u.reason);
  return { input: text, parsed: variants.map((v) => `${v.gene} | ${v.classification}${v.zygosity ? ' | ' + v.zygosity : ''}`), errors, flagged, unused };
});

// ---- 5. video: what the eyes-closed rule actually measures --------------------------------------------------------
const frames = (spec) => { const f = []; for (const [from, to, blink] of spec) for (let t = from; t < to; t += 0.1) f.push({ t: +t.toFixed(2), eyeBlinkL: blink, eyeBlinkR: blink, yaw: 0, faceConfidence: 0.9 }); return f; };
const eyes = (spec) => { const r = extractSigns(frames(spec)); return { eyes_closed: r.observations.eyes_closed, notes: r.notes.filter((n) => n.startsWith('eyes_closed')) }; };
out.video = {
  'eyes OPEN for the 30 s event, then 90 s of post-event stillness with eyes closed (clip = 2 min)': eyes([[0, 30, 0.1], [30, 120, 0.9]]),
  'eyes open throughout, but a squint or ptosis gives a blink score of 0.55': eyes([[0, 60, 0.55]]),
  'eyes closed for the 60 s event, then 40 s open': eyes([[0, 60, 0.9], [60, 100, 0.1]]),
  'eyes closed 25 s of a 30 s event': eyes([[0, 25, 0.9], [25, 30, 0.1]]),
};

console.log(JSON.stringify(out, null, 1));

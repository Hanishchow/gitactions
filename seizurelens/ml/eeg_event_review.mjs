// Independent re-analysis of reports/eeg_event_audit_dev19.json (the aggregate counts from ml/event_audit.py).
// No raw EEG, no model fitting, no held-out data: it only re-computes statistics from the per-patient span counts.
//   node eeg-event-review.mjs <path/to/eeg_event_audit_dev19.json> [out.json]
import { readFileSync, writeFileSync } from 'node:fs';

const [, , inPath, outPath] = process.argv;
const audit = JSON.parse(readFileSync(inPath, 'utf8'));
const STATES = ['present', 'borderline', 'absent'];
const sum = (o) => STATES.reduce((s, k) => s + o[k], 0);
const add = (a, b) => Object.fromEntries(STATES.map((k) => [k, (a?.[k] ?? 0) + b[k]]));
const ratio = (pos, ctl, s) => ((pos[s] + 0.5) / (sum(pos) + 1)) / ((ctl[s] + 0.5) / (sum(ctl) + 1)); // same +0.5 correction as ml/event_audit.py

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pct = (arr, q) => { const s = [...arr].sort((x, y) => x - y); const p = (s.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p); return s[lo] + (s[hi] - s[lo]) * (p - lo); };
const pool = (rows, w) => {
  let pos = { present: 0, borderline: 0, absent: 0 }, ctl = { present: 0, borderline: 0, absent: 0 };
  rows.forEach((r, i) => { const k = w ? w[i] : 1; for (const s of STATES) { pos[s] += k * r.postictal[s]; ctl[s] += k * r.interictal[s]; } });
  return { pos, ctl };
};

/** exact two-sided sign test on the non-zero differences */
function signTest(d) {
  const nz = d.filter((x) => x !== 0), n = nz.length, k = nz.filter((x) => x > 0).length;
  let p = 0; const c = [1]; for (let i = 1; i <= n; i++) { c[i] = 1; for (let j = i - 1; j > 0; j--) c[j] += c[j - 1]; }
  const tot = 2 ** n, lo = Math.min(k, n - k);
  for (let i = 0; i <= lo; i++) p += c[i];
  return { n, positive: k, p: Math.min(1, (2 * p) / tot) };
}
/** exact Wilcoxon signed-rank by dynamic programming over doubled average ranks */
function wilcoxon(d) {
  const nz = d.filter((x) => x !== 0), n = nz.length;
  const idx = nz.map((x, i) => [Math.abs(x), i]).sort((a, b) => a[0] - b[0]);
  const rank = new Array(n); let i = 0;
  while (i < n) { let j = i; while (j + 1 < n && Math.abs(idx[j + 1][0] - idx[i][0]) < 1e-12) j++; const r = (i + j) / 2 + 1; for (let k = i; k <= j; k++) rank[idx[k][1]] = r; i = j + 1; }
  const r2 = rank.map((r) => Math.round(r * 2)), total = r2.reduce((a, b) => a + b, 0);
  let dp = new Map([[0, 1]]);
  for (const r of r2) { const nx = new Map(); for (const [s, c] of dp) { nx.set(s, (nx.get(s) ?? 0) + c); nx.set(s + r, (nx.get(s + r) ?? 0) + c); } dp = nx; }
  const wPlus = nz.reduce((s, x, k) => s + (x > 0 ? r2[k] : 0), 0);
  let le = 0, ge = 0; for (const [s, c] of dp) { if (s <= wPlus) le += c; if (s >= wPlus) ge += c; }
  return { n, wPlus: wPlus / 2, p: Math.min(1, (2 * Math.min(le, ge)) / 2 ** n), mean: total / 2 };
}

const out = { source: inPath, cache_sha256: audit.cache_sha256, patients: audit.patients, delays: {} };
const rand = rng(20261130);
for (const delay of audit.delays_s) {
  const rows = audit.results[String(delay)].per_patient;
  const { pos, ctl } = pool(rows);
  const ref = audit.results[String(delay)];
  const check = { pooled_matches_file: STATES.every((s) => pos[s] === ref.postictal[s] && ctl[s] === ref.interictal[s]) };
  const est = Object.fromEntries(STATES.map((s) => [s, ratio(pos, ctl, s)]));
  check.estimates_match_file = STATES.every((s) => Math.abs(est[s] - ref.ratios_vs_interictal[s].estimate) < 1e-9);
  // independent patient-cluster bootstrap (10,000 draws, different RNG from the numpy one in ml/event_audit.py)
  const boot = { present: [], borderline: [], absent: [] };
  for (let b = 0; b < 10000; b++) {
    const w = new Array(rows.length).fill(0); for (let i = 0; i < rows.length; i++) w[Math.floor(rand() * rows.length)]++;
    const { pos: p, ctl: c } = pool(rows, w);
    if (!sum(p) || !sum(c)) continue;
    for (const s of STATES) boot[s].push(ratio(p, c, s));
  }
  const ci = Object.fromEntries(STATES.map((s) => [s, [pct(boot[s], 0.025), pct(boot[s], 0.975)]]));
  // leave-one-patient-out (jackknife) on the pooled "present" and "absent" ratios
  const jack = rows.map((r, i) => { const rest = rows.filter((_, k) => k !== i); const { pos: p, ctl: c } = pool(rest); return { patient: r.patient, present: ratio(p, c, 'present'), absent: ratio(p, c, 'absent'), events: sum(r.postictal) }; });
  const jp = jack.map((j) => j.present);
  // per-patient paired comparison: P(present | post-event) - P(present | calm), patients with at least one post-event span
  const per = rows.filter((r) => sum(r.postictal) > 0 && sum(r.interictal) > 0).map((r) => ({
    patient: r.patient, events: sum(r.postictal), calm: sum(r.interictal),
    post_present: r.postictal.present / sum(r.postictal), calm_present: r.interictal.present / sum(r.interictal),
    post_absent: r.postictal.absent / sum(r.postictal), calm_absent: r.interictal.absent / sum(r.interictal),
  }));
  const dPresent = per.map((p) => p.post_present - p.calm_present), dAbsent = per.map((p) => p.calm_absent - p.post_absent);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const bm = []; for (let b = 0; b < 10000; b++) { const s = []; for (let i = 0; i < per.length; i++) s.push(dPresent[Math.floor(rand() * per.length)]); bm.push(mean(s)); }
  out.delays[delay] = {
    events: sum(pos), calm_spans: sum(ctl), postictal: pos, interictal: ctl, check,
    ratios: Object.fromEntries(STATES.map((s) => [s, { estimate: est[s], my_bootstrap_95: ci[s], file_bootstrap_95: ref.ratios_vs_interictal[s].patient_bootstrap_95_percentile }])),
    jackknife_present: { min: Math.min(...jp), max: Math.max(...jp), most_influential: jack.sort((a, b) => Math.abs(b.present - est.present) - Math.abs(a.present - est.present)).slice(0, 3).map((j) => ({ patient: j.patient, ratio_without: +j.present.toFixed(3), events: j.events })) },
    paired: { patients: per.length, mean_diff_present: mean(dPresent), mean_diff_present_95: [pct(bm, 0.025), pct(bm, 0.975)], mean_diff_calm_minus_post_absent: mean(dAbsent), sign_present: signTest(dPresent), wilcoxon_present: wilcoxon(dPresent), patients_post_higher: dPresent.filter((x) => x > 0).length, patients_tied: dPresent.filter((x) => x === 0).length, patients_post_lower: dPresent.filter((x) => x < 0).length },
    per_patient: per.map((p) => ({ ...p, diff: p.post_present - p.calm_present })),
  };
}
// the six patients of the earlier six-patient audit (b11 / b14), inside the 19-patient refit
const six = ['chb01', 'chb02', 'chb05', 'chb08', 'chb11', 'chb20'];
out.six_patient_subset = {};
for (const delay of [0, 30, 180]) { const rows = audit.results[String(delay)].per_patient.filter((r) => six.includes(r.patient)); const { pos, ctl } = pool(rows); out.six_patient_subset[delay] = { events: sum(pos), calm_spans: sum(ctl), postictal: pos, interictal: ctl, present_ratio: ratio(pos, ctl, 'present'), absent_ratio: ratio(pos, ctl, 'absent') }; }
if (outPath) writeFileSync(outPath, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));

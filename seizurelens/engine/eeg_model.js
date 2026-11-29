/** Post-event EEG slowing model: baseline normalisation and logistic prediction. */

const percentile = (sorted, p) => {
  const pos = p * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
};

const clip = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Median and interquartile range per feature, with numpy's linear interpolation. */
export function baselineStats(vectors) {
  if (!Array.isArray(vectors) || vectors.length === 0 || !vectors[0] || typeof vectors[0] !== 'object') {
    throw new TypeError('At least one baseline feature vector is required');
  }
  const median = {};
  const iqr = {};
  for (const name of Object.keys(vectors[0])) {
    if (vectors.some((v) => !v || !Number.isFinite(v[name]))) {
      throw new TypeError(`Baseline feature ${name} must be finite in every vector`);
    }
    const sorted = vectors.map((v) => v[name]).sort((a, b) => a - b);
    median[name] = percentile(sorted, 0.5);
    iqr[name] = percentile(sorted, 0.75) - percentile(sorted, 0.25);
  }
  return { median, iqr };
}

/** Centre and scale each feature by the baseline median and IQR, clipped to [-10, 10]. */
export function normalise(features, stats) {
  const out = {};
  for (const name of Object.keys(stats.median)) {
    out[name] = clip(
      (features[name] - stats.median[name]) / Math.max(stats.iqr[name], 1e-6),
      -10,
      10,
    );
  }
  return out;
}

/** Model score for a window; it is not a validated probability of epilepsy or PNES. */
export function predictPost(model, features, stats) {
  if (!model || !Array.isArray(model.features) || model.features.length === 0 ||
      !['baseline', 'none'].includes(model.normalisation?.mode) ||
      !Number.isFinite(model.intercept) || !Number.isFinite(model.threshold) ||
      model.threshold < 0 || model.threshold > 1 ||
      !['coef', 'mean', 'scale'].every((k) => Array.isArray(model[k]) &&
        model[k].length === model.features.length && model[k].every(Number.isFinite)) ||
      model.scale.some((v) => v <= 0) ||
      !features || model.features.some((name) => !Number.isFinite(features[name]))) {
    throw new TypeError('Invalid EEG model or feature vector');
  }
  if (model.normalisation.mode === 'baseline' && (!stats || !stats.median || !stats.iqr ||
      model.features.some((name) => !Number.isFinite(stats.median[name]) ||
        !Number.isFinite(stats.iqr[name]) || stats.iqr[name] < 0))) {
    throw new TypeError('Valid baseline statistics are required');
  }
  const z =
    model.normalisation.mode === 'baseline' ? normalise(features, stats) : features;
  let s = model.intercept;
  model.features.forEach((name, i) => {
    s += model.coef[i] * ((z[name] - model.mean[i]) / model.scale[i]);
  });
  const probability = 1 / (1 + Math.exp(-s));
  return { probability, flag: probability >= model.threshold };
}

/**
 * Legacy research descriptor. Its ratios compare postictal with interictal EEG
 * in epilepsy, not epilepsy with PNES; do not use it for diagnostic odds.
 * The demo app excludes it from the ledger.
 */
export function toLedgerSign(model) {
  const lopo = model.leave_one_patient_out;
  const sdFromCI = ([lo, hi]) => (Math.log(hi) - Math.log(lo)) / (2 * 1.96);
  return {
    id: 'eeg_post_slowing',
    label: 'Post-event EEG slowing (4-channel headband)',
    group: 'eeg',
    logLR: Math.log(lopo.lr_pos),
    sd: sdFromCI(lopo.lr_pos_ci),
    logLRAbsent: Math.log(lopo.lr_neg),
    sdAbsent: sdFromCI(lopo.lr_neg_ci),
    source: 'CHB-MIT leave-one-patient-out, 8 patients',
    caveat:
      'Research-only postictal versus interictal EEG in epilepsy, not with PNES; not validated for diagnostic probability',
  };
}

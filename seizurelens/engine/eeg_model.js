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
  const median = {};
  const iqr = {};
  for (const name of Object.keys(vectors[0])) {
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

/** Probability that the window shows post-event slowing. */
export function predictPost(model, features, stats) {
  const z =
    model.normalisation.mode === 'baseline' ? normalise(features, stats) : features;
  let s = model.intercept;
  model.features.forEach((name, i) => {
    s += model.coef[i] * ((z[name] - model.mean[i]) / model.scale[i]);
  });
  const probability = 1 / (1 + Math.exp(-s));
  return { probability, flag: probability >= model.threshold };
}

/** The sign descriptor expected by the evidence ledger's `custom` argument. */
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
      'Trained on epileptic EEG only; compares post-event slowing with a baseline EEG, not with PNES',
  };
}

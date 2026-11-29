import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  baselineStats,
  normalise,
  predictPost,
  toLedgerSign,
} from './eeg_model.js';
import { posterior } from './ledger.js';

const model = JSON.parse(
  readFileSync(new URL('../models/eeg_post_lr.json', import.meta.url)),
);
const golden = JSON.parse(
  readFileSync(new URL('./eeg_golden.json', import.meta.url)),
);

const close = (actual, expected, tolerance = 1e-9) =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${expected}, got ${actual}`,
  );

test('baselineStats matches numpy median and IQR', () => {
  const stats = baselineStats(golden.baseline.vectors);
  for (const name of golden.feature_names) {
    close(stats.median[name], golden.baseline.median[name]);
    close(stats.iqr[name], golden.baseline.iqr[name]);
  }
});

test('normalise centres, scales and clips', () => {
  const stats = { median: { a: 2 }, iqr: { a: 4 } };
  assert.equal(normalise({ a: 6 }, stats).a, 1);
  assert.equal(normalise({ a: 2 }, stats).a, 0);
  assert.equal(normalise({ a: 1000 }, stats).a, 10);
  assert.equal(normalise({ a: -1000 }, stats).a, -10);

  const degenerate = normalise({ a: 1 }, { median: { a: 0 }, iqr: { a: 0 } });
  assert.equal(degenerate.a, 10);
});

test('predictPost reproduces the golden model check', () => {
  const stats = { median: golden.baseline.median, iqr: golden.baseline.iqr };
  const result = predictPost(model, golden.model_check.features_in, stats);
  close(result.probability, golden.model_check.expected_probability);
  assert.equal(result.flag, golden.model_check.expected_flag);
});

test('invalid baseline and model inputs fail rather than produce a false flag', () => {
  assert.throws(() => baselineStats([]), TypeError);
  assert.throws(() => baselineStats([{a: 1}, {a: NaN}]), TypeError);
  const stats = { median: golden.baseline.median, iqr: golden.baseline.iqr };
  const features = golden.model_check.features_in;
  assert.throws(() => predictPost(model, { ...features, rel_delta: NaN }, stats), TypeError);
  assert.throws(() => predictPost({ ...model, normalisation: { mode: 'unknown' } }, features, stats), TypeError);
  assert.throws(() => predictPost({ ...model, scale: model.scale.map(() => 0) }, features, stats), TypeError);
  assert.throws(() => predictPost(model, features, null), TypeError);
});

test('toLedgerSign carries the leave-one-patient-out likelihood ratios', () => {
  const lopo = model.leave_one_patient_out;
  const sign = toLedgerSign(model);
  assert.equal(sign.id, 'eeg_post_slowing');
  assert.equal(sign.group, 'eeg');
  close(sign.logLR, Math.log(lopo.lr_pos));
  close(sign.logLRAbsent, Math.log(lopo.lr_neg));
  close(sign.sd, (Math.log(lopo.lr_pos_ci[1]) - Math.log(lopo.lr_pos_ci[0])) / (2 * 1.96));
  close(sign.sdAbsent, (Math.log(lopo.lr_neg_ci[1]) - Math.log(lopo.lr_neg_ci[0])) / (2 * 1.96));
});

test('toLedgerSign moves the ledger posterior across 0.5', () => {
  const sign = toLedgerSign(model);
  const present = posterior({
    custom: [sign],
    observations: { eeg_post_slowing: true },
  });
  const absent = posterior({
    custom: [sign],
    observations: { eeg_post_slowing: false },
  });
  assert.ok(present.probEpileptic > 0.5);
  assert.ok(absent.probEpileptic < 0.5);
});

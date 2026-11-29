import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bandpass } from './eeg_filter.js';

const golden = JSON.parse(
  readFileSync(new URL('./eeg_golden.json', import.meta.url)),
);
const filter = golden.filter;

const std = (values) => {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(
    values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length,
  );
};

test('bandpass matches the scipy reference within 1e-3 of the signal std', () => {
  const out = bandpass(filter.input);
  assert.equal(out.length, filter.input.length);
  for (let ch = 0; ch < filter.input.length; ch++) {
    const expected = filter.expected[ch].slice(filter.compare_from, filter.compare_to);
    let maxError = 0;
    for (let i = filter.compare_from; i < filter.compare_to; i++) {
      maxError = Math.max(maxError, Math.abs(out[ch][i] - filter.expected[ch][i]));
    }
    assert.ok(
      maxError <= 1e-3 * std(expected),
      `channel ${ch}: max error ${maxError} exceeds ${1e-3 * std(expected)}`,
    );
  }
});

test('bandpass removes a DC offset of 100', () => {
  const n = 2048;
  const dc = Array.from({ length: 4 }, () => new Array(n).fill(100));
  for (const channel of bandpass(dc)) {
    const tail = channel.slice(256);
    const mean = tail.reduce((a, b) => a + b, 0) / tail.length;
    assert.ok(Math.abs(mean) < 1e-4, `residual mean ${mean}`);
  }
});

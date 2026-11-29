import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { FS, FEATURE_NAMES, windowFeatures, windows } from "./eeg_features.js";

const here = dirname(fileURLToPath(import.meta.url));
const golden = JSON.parse(readFileSync(join(here, "eeg_golden.json"), "utf8"));

function assertClose(actual, expected, label) {
  const abs = Math.abs(actual - expected);
  const rel = abs / Math.max(Math.abs(expected), 1e-300);
  assert.ok(
    rel <= 1e-6 || abs <= 1e-9,
    `${label}: got ${actual}, expected ${expected} (abs=${abs}, rel=${rel})`,
  );
}

test("golden windows match scipy reference", () => {
  for (const [name, w] of Object.entries(golden.windows)) {
    const feats = windowFeatures(w.data, FS);
    for (const f of FEATURE_NAMES) {
      assertClose(feats[f], w.features[f], `${name}.${f}`);
    }
  }
});

test("feature keys equal FEATURE_NAMES", () => {
  const feats = windowFeatures(golden.windows.noise.data, FS);
  assert.deepEqual(Object.keys(feats), FEATURE_NAMES);
});

test("RangeError for bad input", () => {
  const good = golden.windows.noise.data;
  assert.throws(() => windowFeatures(good.slice(0, 3)), RangeError);
  assert.throws(() => windowFeatures(good.map((row) => row.slice(0, 100))), RangeError);
  const withNaN = good.map((row) => row.slice());
  withNaN[0][5] = NaN;
  assert.throws(() => windowFeatures(withNaN), RangeError);
});

test("windows() yields the expected starts", () => {
  const data = Array.from({ length: 4 }, (_, c) =>
    Float64Array.from({ length: 2560 }, (_, i) => Math.sin((2 * Math.PI * 10 * i) / FS + c)),
  );
  const out = [...windows(data)];
  assert.deepEqual(out.map((o) => o.start), [0, 512, 1024, 1536]);
  for (const { window } of out) assert.equal(window[0].length, 1024);
});

test("slowing index separates slow and alpha tones", () => {
  const sine = (f) =>
    Array.from({ length: 4 }, () =>
      Float64Array.from({ length: 1024 }, (_, i) => Math.sin((2 * Math.PI * f * i) / FS)),
    );
  assert.ok(windowFeatures(sine(2)).slowing_index > 5);
  assert.ok(windowFeatures(sine(10)).slowing_index < 0.2);
});

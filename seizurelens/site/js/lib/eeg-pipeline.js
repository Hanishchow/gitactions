// The experimental EEG step for the replayed example recording: decode, band-pass, 4 s windows every 2 s, 11 features,
// the person's own calm baseline, the model. All the maths is the engine's (vendor/engine), the same as app/src/eegPipeline.ts.
import { bandpass } from '../../vendor/engine/eeg_filter.js';
import { FS, windowFeatures, windows } from '../../vendor/engine/eeg_features.js';
import { baselineStats, predictPost } from '../../vendor/engine/eeg_model.js';
import MODEL from '../../vendor/engine/eeg_post_lr.json.js';

/** int16 little-endian base64, scaled to microvolts. */
export function decodeChannel(b64, scaleUvPerUnit) {
  const bin = atob(b64);
  const n = bin.length >> 1;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    if (v >= 32768) v -= 65536;
    out[i] = v * scaleUvPerUnit;
  }
  return out;
}

export const decodeRecording = (data, scale) => data.map((b64) => decodeChannel(b64, scale));

function featureVectors(x, fs = FS) {
  const filtered = bandpass(x);
  const out = [];
  for (const { start, window } of windows(filtered, fs, 4, 2)) out.push({ startS: start / fs, vector: windowFeatures(window, fs) });
  return out;
}

/** @param demo the replay file (data/demo_eeg.json) */
export function analyse(demo, decoded) {
  const fs = demo.fs;
  const baseline = decoded?.baseline ?? decodeRecording(demo.baseline.data, demo.scale_uv_per_unit);
  const event = decoded?.event ?? decodeRecording(demo.event.data, demo.scale_uv_per_unit);
  const base = featureVectors(baseline, fs);
  const stats = baselineStats(base.map((b) => b.vector));
  const results = featureVectors(event, fs).map(({ startS, vector }) => {
    const { probability, flag } = predictPost(MODEL, vector, stats);
    return { startS, endS: startS + 4, probability, flag };
  });
  return { fs, seizureStartS: demo.event.seizure_start_s, seizureEndS: demo.event.seizure_end_s, baselineWindows: base.length, event: results, decoded: { baseline, event } };
}

export const EEG_MODEL = MODEL;

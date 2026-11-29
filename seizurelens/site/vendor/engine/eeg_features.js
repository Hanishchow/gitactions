/** EEG features for post-seizure slowing detection (port of ml/features.py). */

export const FS = 256;
export const CHANNELS = ["FP1-F7", "F7-T7", "FP2-F8", "F8-T8"];
export const BANDS = {
  delta: [0.5, 4],
  theta: [4, 8],
  alpha: [8, 13],
  beta: [13, 30],
};
export const FEATURE_NAMES = [
  "rel_delta", "rel_theta", "rel_alpha", "rel_beta",
  "slowing_index", "line_length", "log_var",
  "hjorth_mobility", "hjorth_complexity", "sef90", "delta_asym",
];

const EPS = 1e-12;

function mean(a) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s / a.length;
}

function variance(a) {
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - m;
    s += d * d;
  }
  return s / a.length;
}

/** In-place iterative radix-2 complex FFT. */
function fft(re, im) {
  const n = re.length;
  if (n < 2 || (n & (n - 1)) !== 0) {
    throw new RangeError("FFT length must be a power of two");
  }
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      for (let j = 0; j < half; j++) {
        const ang = (-2 * Math.PI * j) / len;
        const wr = Math.cos(ang);
        const wi = Math.sin(ang);
        const a = i + j;
        const b = a + half;
        const vr = re[b] * wr - im[b] * wi;
        const vi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - vr;
        im[b] = im[a] - vi;
        re[a] += vr;
        im[a] += vi;
      }
    }
  }
}

/** scipy.signal.welch(w, fs, 'hann', nperseg=2*fs, noverlap=nperseg//2, axis=-1) */
function welch(w, fs) {
  const nch = w.length;
  const n = w[0].length;
  const nperseg = 2 * fs;
  if (!Number.isInteger(Math.log2(nperseg))) {
    throw new RangeError("nperseg must be a power of two");
  }
  const step = nperseg >> 1;
  const nfreq = (nperseg >> 1) + 1;
  const nseg = Math.floor((n - nperseg) / step) + 1;

  const hann = new Float64Array(nperseg);
  let winSq = 0;
  for (let i = 0; i < nperseg; i++) {
    hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / nperseg);
    winSq += hann[i] * hann[i];
  }
  const scale = 1 / (fs * winSq);
  const freqs = new Float64Array(nfreq);
  for (let k = 0; k < nfreq; k++) freqs[k] = (k * fs) / nperseg;

  const psd = Array.from({ length: nch }, () => new Float64Array(nfreq));
  const re = new Float64Array(nperseg);
  const im = new Float64Array(nperseg);

  for (let c = 0; c < nch; c++) {
    const row = w[c];
    for (let s = 0; s < nseg; s++) {
      const start = s * step;
      let avg = 0;
      for (let i = 0; i < nperseg; i++) avg += row[start + i];
      avg /= nperseg;
      for (let i = 0; i < nperseg; i++) {
        re[i] = (row[start + i] - avg) * hann[i];
        im[i] = 0;
      }
      fft(re, im);
      for (let k = 0; k < nfreq; k++) {
        let p = (re[k] * re[k] + im[k] * im[k]) * scale;
        if (k > 0 && k < nperseg / 2) p *= 2;
        psd[c][k] += p;
      }
    }
    for (let k = 0; k < nfreq; k++) psd[c][k] /= nseg;
  }
  return { freqs, psd };
}

function rowLength(w) {
  if (!Array.isArray(w) || w.length !== CHANNELS.length) {
    throw new RangeError(`expected ${CHANNELS.length} channels`);
  }
  const n = w[0] == null ? -1 : w[0].length;
  if (!Number.isInteger(n) || n < 0) throw new RangeError("invalid window shape");
  for (const row of w) {
    if (row == null || row.length !== n) {
      throw new RangeError("channels must have equal length");
    }
  }
  return n;
}

export function windowFeatures(w, fs = FS) {
  const n = rowLength(w);
  if (n < 2 * fs) throw new RangeError(`window needs at least ${2 * fs} samples`);
  for (const row of w) {
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(row[i])) {
        throw new RangeError("window contains NaN or infinity");
      }
    }
  }

  const { freqs, psd } = welch(w, fs);
  const nch = w.length;
  const nfreq = freqs.length;

  const rel = {};
  for (const name of Object.keys(BANDS)) rel[name] = new Array(nch);
  for (let c = 0; c < nch; c++) {
    let total = 0;
    for (let k = 0; k < nfreq; k++) {
      const f = freqs[k];
      if (f >= 0.5 && f <= 30) total += psd[c][k];
    }
    for (const [name, [lo, hi]] of Object.entries(BANDS)) {
      let bp = 0;
      for (let k = 0; k < nfreq; k++) {
        const f = freqs[k];
        if (f >= lo && f < hi) bp += psd[c][k];
      }
      rel[name][c] = bp / (total + EPS);
    }
  }
  const r = {};
  for (const name of Object.keys(BANDS)) r[name] = mean(rel[name]);

  const var0 = new Array(nch);
  const var1 = new Array(nch);
  const mobility = new Array(nch);
  const mobilityD1 = new Array(nch);
  const lineLength = new Array(nch);
  for (let c = 0; c < nch; c++) {
    const row = w[c];
    const d1 = new Float64Array(n - 1);
    let absSum = 0;
    for (let i = 1; i < n; i++) {
      d1[i - 1] = row[i] - row[i - 1];
      absSum += Math.abs(d1[i - 1]);
    }
    const d2 = new Float64Array(n - 2);
    for (let i = 1; i < d1.length; i++) d2[i - 1] = d1[i] - d1[i - 1];
    var0[c] = variance(row);
    var1[c] = variance(d1);
    mobility[c] = Math.sqrt(var1[c] / (var0[c] + EPS));
    mobilityD1[c] = Math.sqrt(variance(d2) / (var1[c] + EPS));
    lineLength[c] = absSum / d1.length;
  }

  const meanPsd = new Float64Array(nfreq);
  for (let k = 0; k < nfreq; k++) {
    let s = 0;
    for (let c = 0; c < nch; c++) s += psd[c][k];
    meanPsd[k] = s / nch;
  }
  const band = [];
  for (let k = 0; k < nfreq; k++) {
    if (freqs[k] >= 0.5 && freqs[k] <= 30) band.push(k);
  }
  const cum = new Float64Array(band.length);
  let acc = 0;
  for (let i = 0; i < band.length; i++) cum[i] = acc += meanPsd[band[i]];
  const target = 0.9 * cum[cum.length - 1];
  let idx = cum.length - 1;
  for (let i = 0; i < cum.length; i++) {
    if (cum[i] >= target) {
      idx = i;
      break;
    }
  }
  const sef90 = freqs[band[idx]];

  const left = (rel.delta[0] + rel.delta[1]) / 2;
  const right = (rel.delta[2] + rel.delta[3]) / 2;

  return {
    rel_delta: r.delta,
    rel_theta: r.theta,
    rel_alpha: r.alpha,
    rel_beta: r.beta,
    slowing_index: (r.delta + r.theta) / (r.alpha + r.beta + EPS),
    line_length: mean(lineLength),
    log_var: mean(var0.map((v) => Math.log(v + EPS))),
    hjorth_mobility: mean(mobility),
    hjorth_complexity: mean(mobilityD1.map((v, c) => v / (mobility[c] + EPS))),
    sef90,
    delta_asym: (left - right) / (left + right + EPS),
  };
}

export function* windows(x, fs = FS, winS = 4, stepS = 2) {
  const win = Math.round(winS * fs);
  const step = Math.round(stepS * fs);
  const n = x[0].length;
  for (let start = 0; start <= n - win; start += step) {
    yield { start, window: x.map((row) => row.slice(start, start + win)) };
  }
}

/** Zero-phase Butterworth band-pass filtering for the 4-channel EEG headband. */

/** Butterworth 0.5-40 Hz band-pass at 256 Hz, 4th order, as second-order sections. */
const SOS = [
  [0.02034157886030353, 0.04068315772060706, 0.02034157886030353, 1, -0.6478768233605019, 0.13834100126899804],
  [1, 2, 1, 1, -0.8507116853149456, 0.5250975768029429],
  [1, -2, 1, 1, -1.977060707562836, 0.9772156171796635],
  [1, -2, 1, 1, -1.9906535189168828, 0.9908043981487336],
];

/** Steady-state state for one section, solved with Cramer's rule. */
function lfilterZi(b, a) {
  const c0 = b[1] - a[1] * b[0];
  const c1 = b[2] - a[2] * b[0];
  const det = 1 + a[1] + a[2];
  return [(c0 + c1) / det, ((1 + a[1]) * c1 - a[2] * c0) / det];
}

/** Direct form II transposed, one section. */
function filterSection(b, a, x, [z0, z1]) {
  const y = new Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const yi = b[0] * x[i] + z0;
    z0 = b[1] * x[i] - a[1] * yi + z1;
    z1 = b[2] * x[i] - a[2] * yi;
    y[i] = yi;
  }
  return y;
}

function sosfilt(sos, x, zi) {
  for (let s = 0; s < sos.length; s++) {
    x = filterSection(sos[s].slice(0, 3), sos[s].slice(3, 6), x, zi[s]);
  }
  return x;
}

/** Zero-phase forward-backward filtering, matching scipy.signal.sosfiltfilt defaults. */
export function sosfiltfilt(sos, x) {
  const n = x.length;
  let ntaps = 2 * sos.length + 1;
  ntaps -= Math.min(
    sos.filter((s) => s[2] === 0).length,
    sos.filter((s) => s[5] === 0).length,
  );
  const edge = 3 * ntaps;

  const ext = new Array(n + 2 * edge);
  for (let k = 0; k < edge; k++) {
    ext[k] = 2 * x[0] - x[edge - k];
    ext[edge + n + k] = 2 * x[n - 1] - x[n - 2 - k];
  }
  for (let i = 0; i < n; i++) ext[edge + i] = x[i];

  const zi = [];
  let scale = 1;
  for (const section of sos) {
    const b = section.slice(0, 3);
    const a = section.slice(3, 6);
    zi.push(lfilterZi(b, a).map((v) => v * scale));
    scale *= (b[0] + b[1] + b[2]) / (a[0] + a[1] + a[2]);
  }
  const scaled = (c) => zi.map(([z0, z1]) => [z0 * c, z1 * c]);

  const forward = sosfilt(sos, ext, scaled(ext[0]));
  const reversed = forward.slice().reverse();
  const backward = sosfilt(sos, reversed, scaled(reversed[0]));
  return backward.reverse().slice(edge, edge + n);
}

/** Band-pass each of the four channels. */
export function bandpass(x4) {
  return x4.map((channel) => sosfiltfilt(SOS, channel));
}

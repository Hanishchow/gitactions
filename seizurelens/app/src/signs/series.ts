/**
 * Small, dependency-free signal helpers. Missing data is NaN throughout, and
 * every helper treats NaN as "no data" instead of zero.
 */

export const isNum = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x);

export interface Point {
  t: number;
  v: number;
}

/**
 * Linear resampling onto the grid t0, t0 + 1/hz, ... (n points). A grid point
 * gets a value only if the two real samples around it are at most `maxGap`
 * seconds apart, so a hole in tracking stays a hole (NaN) instead of being
 * bridged by a straight line. `points` must be sorted by t.
 */
export function resample(
  points: Point[],
  t0: number,
  n: number,
  hz: number,
  maxGap: number,
): number[] {
  const out = new Array<number>(n).fill(NaN);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const g = t0 + i / hz;
    while (j < points.length && (points[j] as Point).t < g - 1e-9) j++;
    const next = j < points.length ? (points[j] as Point) : null;
    const prev = j > 0 ? (points[j - 1] as Point) : null;
    if (next && Math.abs(next.t - g) <= 1e-9) {
      out[i] = next.v;
    } else if (prev && next && next.t - prev.t <= maxGap) {
      const f = (g - prev.t) / (next.t - prev.t);
      out[i] = prev.v + f * (next.v - prev.v);
    }
  }
  return out;
}

/** Centred moving average that skips NaN and keeps NaN where the input is NaN. */
export function smooth(values: number[], windowSamples: number): number[] {
  const w = Math.max(1, Math.floor(windowSamples));
  if (w === 1) return values.slice();
  const half = Math.floor(w / 2);
  const out = new Array<number>(values.length).fill(NaN);
  for (let i = 0; i < values.length; i++) {
    if (!isNum(values[i])) continue;
    let sum = 0;
    let count = 0;
    const lo = Math.max(0, i - half);
    const hi = Math.min(values.length - 1, i + half);
    for (let k = lo; k <= hi; k++) {
      const x = values[k];
      if (isNum(x)) {
        sum += x;
        count += 1;
      }
    }
    out[i] = sum / count;
  }
  return out;
}

/**
 * Running median that skips NaN and keeps NaN where the input is NaN. Unlike
 * the moving average it ignores a one- or two-frame spike, which is how a
 * landmark glitch looks.
 */
export function medianFilter(values: number[], windowSamples: number): number[] {
  const w = Math.max(1, Math.floor(windowSamples));
  if (w === 1) return values.slice();
  const half = Math.floor(w / 2);
  const out = new Array<number>(values.length).fill(NaN);
  for (let i = 0; i < values.length; i++) {
    if (!isNum(values[i])) continue;
    const window: number[] = [];
    const lo = Math.max(0, i - half);
    const hi = Math.min(values.length - 1, i + half);
    for (let k = lo; k <= hi; k++) {
      const x = values[k];
      if (isNum(x)) window.push(x);
    }
    window.sort((a, b) => a - b);
    const mid = window.length >> 1;
    out[i] =
      window.length % 2 === 1
        ? (window[mid] as number)
        : ((window[mid - 1] as number) + (window[mid] as number)) / 2;
  }
  return out;
}

/** Speed of a 2-D point in units per second; NaN where either end is missing. */
export function speedFromPositions(x: number[], y: number[], hz: number): number[] {
  const out = new Array<number>(x.length).fill(NaN);
  for (let i = 1; i < x.length; i++) {
    const a = x[i], b = x[i - 1], c = y[i], d = y[i - 1];
    if (isNum(a) && isNum(b) && isNum(c) && isNum(d)) {
      out[i] = Math.hypot(a - b, c - d) * hz;
    }
  }
  return out;
}

export const count = (values: number[]): number => {
  let n = 0;
  for (const v of values) if (isNum(v)) n += 1;
  return n;
};

/**
 * Pearson correlation over the indices where both series have data.
 * Returns r = NaN when there are fewer than `minCount` shared points or one
 * series does not vary.
 */
export function pearson(
  a: number[],
  b: number[],
  minCount: number,
): { r: number; n: number } {
  let n = 0, sa = 0, sb = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i], y = b[i];
    if (isNum(x) && isNum(y)) {
      n += 1;
      sa += x;
      sb += y;
    }
  }
  if (n < Math.max(2, minCount)) return { r: NaN, n };
  const ma = sa / n, mb = sb / n;
  let saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < len; i++) {
    const x = a[i], y = b[i];
    if (isNum(x) && isNum(y)) {
      saa += (x - ma) * (x - ma);
      sbb += (y - mb) * (y - mb);
      sab += (x - ma) * (y - mb);
    }
  }
  if (saa <= 1e-12 || sbb <= 1e-12) return { r: NaN, n };
  return { r: sab / Math.sqrt(saa * sbb), n };
}

export const meanOf = (values: number[]): number => {
  let s = 0, n = 0;
  for (const v of values) {
    if (isNum(v)) {
      s += v;
      n += 1;
    }
  }
  return n === 0 ? NaN : s / n;
};

/**
 * Counts direction changes of a signal, ignoring wobble smaller than
 * `minSwing`: a change counts only once the signal has moved `minSwing`
 * back from its last extreme. This is the same as counting sign changes of the
 * velocity, but it does not fire on measurement noise. A hole (NaN) restarts
 * the count so two separate stretches are never joined.
 */
export function countReversals(values: number[], minSwing: number): number {
  let reversals = 0;
  let dir = 0; // +1 rising, -1 falling, 0 not decided yet
  let lo = NaN, hi = NaN;
  for (const y of values) {
    if (!isNum(y)) {
      dir = 0;
      lo = NaN;
      hi = NaN;
      continue;
    }
    if (!isNum(lo) || !isNum(hi)) {
      lo = y;
      hi = y;
      continue;
    }
    if (dir === 0) {
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
      if (y - lo >= minSwing) {
        dir = 1;
        hi = y;
      } else if (hi - y >= minSwing) {
        dir = -1;
        lo = y;
      }
    } else if (dir === 1) {
      if (y > hi) hi = y;
      else if (hi - y >= minSwing) {
        reversals += 1;
        dir = -1;
        lo = y;
      }
    } else {
      if (y < lo) lo = y;
      else if (y - lo >= minSwing) {
        reversals += 1;
        dir = 1;
        hi = y;
      }
    }
  }
  return reversals;
}

/** Standard deviation over the data points; NaN when fewer than 2. */
export function stdOf(values: number[]): number {
  const m = meanOf(values);
  if (!isNum(m)) return NaN;
  let s = 0, n = 0;
  for (const v of values) {
    if (isNum(v)) {
      s += (v - m) * (v - m);
      n += 1;
    }
  }
  return n < 2 ? NaN : Math.sqrt(s / n);
}

/**
 * Strength of a repeating pattern with a period between 1/maxHz and 1/minHz.
 * Detrends with a moving average, then looks at the autocorrelation after it
 * first drops below zero (so slow drift and a single smooth bump do not count)
 * and returns the highest value in the band, between 0 and 1.
 */
export function rhythmPeak(
  values: number[],
  hz: number,
  minHz: number,
  maxHz: number,
  detrendSeconds: number,
): number {
  const trend = smooth(values, Math.round(detrendSeconds * hz));
  const x = values.map((v, i) => (isNum(v) && isNum(trend[i]) ? v - (trend[i] as number) : NaN));
  const loLag = Math.max(1, Math.round(hz / maxHz));
  const hiLag = Math.max(loLag, Math.round(hz / minHz));
  const rho = (lag: number): number => {
    let saa = 0, sbb = 0, sab = 0, n = 0;
    for (let i = 0; i + lag < x.length; i++) {
      const a = x[i], b = x[i + lag];
      if (isNum(a) && isNum(b)) {
        saa += a * a;
        sbb += b * b;
        sab += a * b;
        n += 1;
      }
    }
    if (n < 4 || saa <= 1e-12 || sbb <= 1e-12) return NaN;
    return sab / Math.sqrt(saa * sbb);
  };

  let firstBelowZero = -1;
  for (let lag = 1; lag <= hiLag; lag++) {
    const r = rho(lag);
    if (isNum(r) && r <= 0) {
      firstBelowZero = lag;
      break;
    }
  }
  if (firstBelowZero < 0) return 0; // never turns over: drift, not rhythm
  let best = 0;
  for (let lag = Math.max(firstBelowZero, loLag); lag <= hiLag; lag++) {
    const r = rho(lag);
    if (isNum(r) && r > best) best = r;
  }
  return Math.min(1, Math.max(0, best));
}

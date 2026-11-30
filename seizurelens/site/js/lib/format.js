// Small pure helpers shared by the page and the tests.

/** "39%" style: one decimal under 10% and above 90%, whole numbers between (same rule as the app). */
export function pct(p) {
  const x = p * 100;
  return x < 10 || x > 90 ? `${x.toFixed(1)}%` : `${x.toFixed(0)}%`;
}

/** Likelihood ratio text: no decimals from 10 up, one from 1, two below 1. */
export function lrText(lr) {
  return lr >= 10 ? lr.toFixed(0) : lr >= 1 ? lr.toFixed(1) : lr.toFixed(2);
}

/** Every DOI links to doi.org. Returns null for anything that is not shaped like a DOI. */
export function doiUrl(doi) {
  const d = String(doi ?? '').trim().replace(/^doi:/i, '');
  return /^10\.\d{4,9}\/\S+$/.test(d) ? `https://doi.org/${d}` : null;
}

/** Every DOI mentioned in a string, once each, in order. */
export function findDois(text) {
  const seen = new Set();
  for (const m of String(text ?? '').matchAll(/10\.\d{4,9}\/[^\s,;()"<>]+[^\s,;.()"<>]/g)) seen.add(m[0]);
  return [...seen];
}

/** HTML-escape anything that goes into an HTML string. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function fmtBytes(n) {
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}

export const TEST_LABEL = { video_eeg: 'Video-EEG', prolactin: 'Prolactin' };

/** 95% illustrative likelihood-ratio interval for a ledger contribution. */
export function lrInterval(c) {
  const spread = Math.exp(1.96 * c.sd);
  return { lo: c.lr / spread, hi: c.lr * spread };
}

/** mm:ss from milliseconds (negative clamps to 0; non-finite returns '—'). */
export function fmtClock(ms) {
  if (!Number.isFinite(ms)) return '—';
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

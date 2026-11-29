/**
 * Two EEG-like traces drawn on a 2D canvas. The data is made up (a smooth
 * oscillation whose frequency and amplitude follow the keyframes below, plus
 * band-limited noise) and is labelled "REPLAYED EXAMPLE" on screen. It is
 * generated once at load and indexed by progress, so scrubbing is exact and
 * needs no state.
 */
import { PHASE, smoothstep } from './timeline.js';

const SR = 128; // samples per second
const SECONDS_PER_UNIT = 40; // progress 0..1 spans this many seconds of trace
const WINDOW_S = 4; // seconds visible at once
const INK = '#0b0f14';
const BONE = '#e8e3d6';
const COPPER = '#c0764a';

// progress -> dominant frequency (Hz) and amplitude: baseline, the event, then slowing and flattening
const KEYS = [
  { p: 0.0, f: 10, a: 0.45 },
  { p: 0.64, f: 10, a: 0.45 },
  { p: 0.7, f: 8, a: 1.0 },
  { p: 0.78, f: 6.5, a: 1.5 },
  { p: 0.86, f: 3.0, a: 0.8 },
  { p: 0.92, f: 1.8, a: 0.28 },
  { p: 1.0, f: 1.4, a: 0.12 },
];

const keyAt = (p, field) => {
  for (let i = 1; i < KEYS.length; i++) {
    if (p <= KEYS[i].p) {
      const a = KEYS[i - 1], b = KEYS[i];
      return a[field] + ((b[field] - a[field]) * (p - a.p)) / (b.p - a.p);
    }
  }
  return KEYS[KEYS.length - 1][field];
};

const mulberry32 = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function makeChannel(seed, phaseOffset, gain) {
  const rng = mulberry32(seed);
  const noise = Array.from({ length: 7 }, () => ({ f: 1.5 + rng() * 26, ph: rng() * 6.28, a: 0.05 + rng() * 0.09 }));
  const n = SECONDS_PER_UNIT * SR;
  const out = new Float32Array(n + 1);
  let phase = phaseOffset;
  for (let i = 0; i <= n; i++) {
    const p = i / n;
    const t = i / SR;
    const f = keyAt(p, 'f');
    const a = keyAt(p, 'a') * gain;
    phase += (2 * Math.PI * f) / SR;
    let v = a * (Math.sin(phase) + 0.35 * Math.sin(2 * phase + 0.6));
    for (const c of noise) v += c.a * (0.12 + a) * Math.sin(2 * Math.PI * c.f * t + c.ph);
    out[i] = v;
  }
  return out;
}

export function createEeg(canvas) {
  const ctx = canvas.getContext('2d');
  const channels = [
    { label: 'L temple', data: makeChannel(11, 0.0, 1.0) },
    { label: 'R temple', data: makeChannel(23, 0.9, 0.85) },
  ];
  let w = 0, h = 0, dpr = 1;

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(10, Math.round(r.width));
    h = Math.max(10, Math.round(r.height));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  function draw(p) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, w, h);

    const pad = 16;
    ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillStyle = COPPER;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0.16em';
    ctx.fillText('REPLAYED EXAMPLE', pad, pad - 4);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.fillStyle = 'rgba(232,227,214,0.55)';
    ctx.fillText('Illustration with made-up data', pad, pad + 12);

    const top = 56;
    const rowH = (h - top - 26) / channels.length;
    const live = smoothstep(PHASE.eegIn[0], PHASE.eegIn[1], p);
    const tNow = p * SECONDS_PER_UNIT;
    const x0 = pad + 56, x1 = w - pad;

    channels.forEach((ch, row) => {
      const cy = top + rowH * (row + 0.5);
      ctx.fillStyle = 'rgba(232,227,214,0.6)';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch.label, pad, cy);
      ctx.strokeStyle = 'rgba(232,227,214,0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, cy + 0.5);
      ctx.lineTo(x1, cy + 0.5);
      ctx.stroke();

      if (live <= 0) {
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = 'rgba(232,227,214,0.28)';
        ctx.beginPath();
        ctx.moveTo(x0, cy);
        ctx.lineTo(x1, cy);
        ctx.stroke();
        ctx.setLineDash([]);
        return;
      }

      const grad = ctx.createLinearGradient(x0, 0, x1, 0);
      grad.addColorStop(0, 'rgba(232,227,214,0)');
      grad.addColorStop(0.25, BONE);
      grad.addColorStop(0.92, BONE);
      grad.addColorStop(1, COPPER);
      ctx.strokeStyle = grad;
      ctx.globalAlpha = live;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const px = Math.max(2, Math.floor((x1 - x0) / 2));
      for (let i = 0; i <= px; i++) {
        const t = tNow - WINDOW_S + (WINDOW_S * i) / px;
        const idx = t * SR;
        const k = Math.max(0, Math.min(ch.data.length - 2, Math.floor(idx)));
        const v = idx < 0 ? 0 : ch.data[k] + (ch.data[k + 1] - ch.data[k]) * (idx - k);
        const y = cy - Math.max(-1.7, Math.min(1.7, v)) * rowH * 0.27;
        const x = x0 + ((x1 - x0) * i) / px;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    });

    // time scale: one second
    ctx.strokeStyle = 'rgba(232,227,214,0.5)';
    ctx.lineWidth = 1;
    const sx = x1 - ((x1 - x0) * 1) / WINDOW_S;
    const sy = h - 14;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(x1, sy);
    ctx.stroke();
    ctx.fillStyle = 'rgba(232,227,214,0.55)';
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'right';
    ctx.fillText('1 s', x1, sy - 4);
    ctx.textAlign = 'left';
  }

  resize();
  return { resize, draw };
}

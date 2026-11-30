/**
 * Four illustrative EEG-like traces drawn on a 2D canvas, matching the
 * bipolar temporal montage names in engine/eeg_features.js (FP1-F7, F7-T7,
 * FP2-F8, F8-T8). The waveforms are synthetic and labelled "REPLAYED EXAMPLE"
 * on screen. `draw(p, liveSec)` renders live from scroll = 0; when `liveSec`
 * is 0 it renders a deterministic static snapshot at progress `p`.
 */
import { clamp01, smoothstep } from './timeline.js';

const SECONDS_PER_UNIT = 40; // progress 0..1 spans 40 s along the sequence
const WINDOW_S = 4; // seconds visible across the canvas
const INK = '#0b0f14';
const COPPER = '#c0764a';
const STEEL = '#7ba7cc';
const CRIMSON = '#d4735a';

const CHANNELS = [
  { label: 'FP1-F7', color: STEEL, fade: 'rgba(123,167,204,0)', glow: 'rgba(123,167,204,0.36)', seed: 11, phase: 0.0, gain: 0.96 },
  { label: 'F7-T7', color: STEEL, fade: 'rgba(123,167,204,0)', glow: 'rgba(123,167,204,0.36)', seed: 17, phase: 1.1, gain: 0.9 },
  { label: 'FP2-F8', color: CRIMSON, fade: 'rgba(212,115,90,0)', glow: 'rgba(212,115,90,0.42)', seed: 23, phase: 0.55, gain: 1.0 },
  { label: 'F8-T8', color: CRIMSON, fade: 'rgba(212,115,90,0)', glow: 'rgba(212,115,90,0.42)', seed: 31, phase: 1.75, gain: 0.92 },
];

const mulberry32 = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function makeHarmonics(seed) {
  const rng = mulberry32(seed);
  return Array.from({ length: 6 }, (_, idx) => ({
    f: idx < 2 ? 1.8 + rng() * 2.4 : 13 + rng() * 14,
    ph: rng() * Math.PI * 2,
    a: 0.05 + rng() * 0.08,
  }));
}

function regimeFor(p) {
  const burstIn = smoothstep(0.49, 0.54, p);
  const burstOut = smoothstep(0.76, 0.81, p);
  const burst = burstIn * (1 - burstOut);
  const post = smoothstep(0.76, 0.84, p);
  const flatten = smoothstep(0.80, 1.0, p);

  if (p < 0.52) return { state: 'BASELINE', badgeColor: STEEL, burst, post, flatten };
  if (p < 0.78) return { state: 'EVENT BURST', badgeColor: CRIMSON, burst, post, flatten };
  return { state: 'POST-ICTAL SLOWING', badgeColor: 'rgba(232,227,214,0.72)', burst, post, flatten };
}

function sampleWave(ch, t, reg) {
  const ph = ch.phase;
  const g = ch.gain;
  // Calm baseline alpha (~10 Hz) + light beta modulation
  const alpha = 0.40 * (Math.sin(2 * Math.PI * 9.8 * t + ph) + 0.28 * Math.sin(2 * Math.PI * 19.6 * t + ph * 1.4));

  // Rhythmic ictal spike-and-wave bursts (~4.2 Hz complex with sharp spike harmonic)
  const wPhase = 2 * Math.PI * 4.2 * t + ph * 0.75;
  const spike = Math.pow(Math.max(0, Math.sin(wPhase)), 5) * 1.05;
  const slowWave = -0.58 * Math.sin(wPhase - 0.55);
  const burstEnv = 0.78 + 0.28 * Math.sin(2 * Math.PI * 0.75 * t + ph * 0.4);
  const ictal = burstEnv * (spike + slowWave + 0.22 * Math.sin(2 * Math.PI * 12.6 * t + ph));

  // Post-ictal delta slowing (1.4 - 2.3 Hz) with progressive amplitude flattening
  const postAmp = 0.68 - 0.50 * reg.flatten;
  const delta = postAmp * (Math.sin(2 * Math.PI * (2.1 - 0.7 * reg.flatten) * t + ph) + 0.25 * Math.sin(2 * Math.PI * 3.4 * t + ph * 0.5));

  let v = alpha * (1 - reg.burst) * (1 - reg.post) + ictal * reg.burst + delta * reg.post;
  const noiseScale = (0.38 + 0.72 * reg.burst) * (1 - 0.68 * reg.flatten);
  for (const h of ch.harmonics) {
    v += h.a * noiseScale * Math.sin(2 * Math.PI * h.f * t + h.ph);
  }
  return v * g;
}

export function createEeg(canvas) {
  const ctx = canvas.getContext('2d');
  const channels = CHANNELS.map((c) => ({ ...c, harmonics: makeHarmonics(c.seed) }));
  let w = 0, h = 0, dpr = 1;

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(10, Math.round(r.width));
    h = Math.max(10, Math.round(r.height));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  function draw(p, liveSec = 0) {
    const prog = clamp01(Number.isFinite(p) ? p : 0);
    const reg = regimeFor(prog);
    const tNow = prog * SECONDS_PER_UNIT + (Number.isFinite(liveSec) ? liveSec : 0) * 1.15;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, w, h);

    const pad = 14;
    const compact = h < 132;
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillStyle = COPPER;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0.14em';
    ctx.fillText('REPLAYED EXAMPLE', pad, pad - 3);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

    ctx.textAlign = 'right';
    ctx.fillStyle = reg.badgeColor;
    ctx.fillText(reg.state, w - pad, pad - 3);
    ctx.textAlign = 'left';

    if (!compact) {
      ctx.font = '500 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(232,227,214,0.55)';
      ctx.fillText('Illustration with made-up data', pad, pad + 11);
    }

    const top = compact ? 30 : 46;
    const bottomPad = compact ? 18 : 22;
    const rowH = Math.max(12, (h - top - bottomPad) / channels.length);
    const x0 = pad + 52;
    const x1 = w - pad;
    const spanW = Math.max(10, x1 - x0);

    // Subtle clinical graph-paper vertical 0.5 s ticks
    ctx.strokeStyle = 'rgba(232,227,214,0.06)';
    ctx.lineWidth = 1;
    const firstTick = Math.ceil((tNow - WINDOW_S) * 2) / 2;
    ctx.beginPath();
    for (let tick = firstTick; tick <= tNow + 1e-6; tick += 0.5) {
      const gx = x0 + ((tick - (tNow - WINDOW_S)) / WINDOW_S) * spanW;
      const rx = Math.round(gx) + 0.5;
      ctx.moveTo(rx, top);
      ctx.lineTo(rx, h - bottomPad);
    }
    ctx.stroke();

    const px = Math.max(16, Math.floor(spanW / 2));

    channels.forEach((ch, row) => {
      const cy = top + rowH * (row + 0.5);
      ctx.font = '600 9.5px ui-monospace, "Cascadia Mono", Consolas, monospace';
      ctx.fillStyle = ch.color;
      ctx.globalAlpha = 0.85;
      ctx.textBaseline = 'middle';
      ctx.fillText(ch.label, pad, cy);
      ctx.globalAlpha = 1;

      // Faint horizontal channel baseline
      ctx.strokeStyle = 'rgba(232,227,214,0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, Math.round(cy) + 0.5);
      ctx.lineTo(x1, Math.round(cy) + 0.5);
      ctx.stroke();

      const grad = ctx.createLinearGradient(x0, 0, x1, 0);
      grad.addColorStop(0, ch.fade);
      grad.addColorStop(0.18, ch.color);
      grad.addColorStop(1, ch.color);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.35;
      ctx.lineJoin = 'round';
      ctx.beginPath();

      let lastY = cy;
      for (let i = 0; i <= px; i++) {
        const t = tNow - WINDOW_S + (WINDOW_S * i) / px;
        const v = sampleWave(ch, t, reg);
        const y = cy - Math.max(-1.6, Math.min(1.6, v)) * rowH * 0.3;
        const x = x0 + (spanW * i) / px;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        lastY = y;
      }
      ctx.stroke();

      // Subtle glowing leading-edge dot at x1 during ictal bursts (and soft tip dot otherwise)
      if (reg.burst > 0.08) {
        ctx.fillStyle = ch.glow;
        ctx.beginPath();
        ctx.arc(x1, lastY, 4.5 * reg.burst + 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = ch.color;
      ctx.beginPath();
      ctx.arc(x1, lastY, reg.burst > 0.08 ? 2.1 : 1.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Time scale: 1 s
    ctx.strokeStyle = 'rgba(232,227,214,0.48)';
    ctx.lineWidth = 1;
    const sx = x1 - spanW / WINDOW_S;
    const sy = h - 10;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(x1, sy);
    ctx.stroke();
    ctx.font = '500 9.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(232,227,214,0.55)';
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'right';
    ctx.fillText('1 s', x1, sy - 2);
    ctx.textAlign = 'left';
  }

  resize();
  return { resize, draw };
}

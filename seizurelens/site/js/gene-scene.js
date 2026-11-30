// The genetics scroll scene (2D canvas): DNA letters, codon scan, and amino-acid chain fold.
// ILLUSTRATION: the sequence is synthetic and nothing here predicts protein structure.
import { illustrativeSequence, translate, letterPosition, chainPosition, smooth, GENE_PHASE, geneCaption } from './lib/gene-fold.js';
import { FOLD_CAPTION, FOLD_BADGE } from './content.js';

const SEQ = illustrativeSequence(24);
const AA = translate(SEQ).replace('*', '');
const BASE = { A: '#e0a27c', C: '#86a2bd', G: '#f3f0e8', T: '#7f8a96' };
const HYDRO = new Set('AVILMFWC');
const CHARGED = new Set('DEKRH');
const AUTOPLAY_SECONDS = 12;
const AUTOPLAY_HOLD_SECONDS = 2.6;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Ambient letters that fade out while the strand forms (deterministic PRNG)
const DUST = (() => {
  let a = 7;
  const r = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  return Array.from({ length: 150 }, () => ({
    x: r(), y: r(), c: 'ACGT'[Math.floor(r() * 4)], s: 0.6 + r() * 0.8,
    ph: r() * Math.PI * 2, sp: 0.6 + r() * 0.6,
  }));
})();

export function createGeneScene({ canvas, caption, badge, note, bar, reduced: initialReduced, onAutoPlayChange }) {
  const ctx = canvas.getContext('2d');
  let w = 10, h = 10, dpr = 1;
  let targetP = 0, displayP = 0, p = -1;
  const motionMq = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = initialReduced !== undefined ? Boolean(initialReduced) : motionMq.matches;
  let visible = false;
  let autoPlaying = false;
  let holdSec = 0;
  let ambientTime = 0, rafId = 0, lastFrameMs = 0;
  note.textContent = FOLD_CAPTION;
  badge.textContent = FOLD_BADGE;

  function resize() {
    const r = canvas.getBoundingClientRect();
    const nw = Math.max(10, r.width), nh = Math.max(10, r.height);
    const ndpr = Math.min(window.devicePixelRatio || 1, 2);
    if (nw === w && nh === h && ndpr === dpr) return;
    w = nw; h = nh; dpr = ndpr;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    draw();
  }

  function strandPos(i, n, sDis, lift) {
    const base = letterPosition(i, n, sDis, w, h);
    if (w >= 680) return { x: base.x, y: base.y + lift };
    // Wrap 72 bases into 3 legible 24-base (8-codon) rows on narrow screens
    const cols = 24;
    const row = Math.floor(i / cols);
    const col = i % cols;
    const margin = Math.max(18, w * 0.06);
    const tx = margin + ((w - 2 * margin) * col) / (cols - 1);
    const ty = h * 0.42 + (row - 1) * 44;
    const e = sDis * sDis * (3 - 2 * sDis);
    const cloud = letterPosition(i, n, 0, w, h);
    return { x: cloud.x + (tx - cloud.x) * e, y: cloud.y + (ty - cloud.y) * e + lift };
  }

  function draw() {
    const prog = clamp(p, 0, 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b0f14';
    ctx.fillRect(0, 0, w, h);
    const n = SEQ.length;
    const sDis = smooth(GENE_PHASE.dissolve[0], GENE_PHASE.dissolve[1], prog);
    const lift = smooth(0.28, 0.42, prog) * -h * 0.14;
    const strandA = 1 - smooth(0.58, 0.72, prog);
    const compact = w < 680;
    const spacing = compact ? (w - 36) / 23 : (w * 0.88) / (n - 1);
    const fs = clamp(spacing * 0.82, 11, 17);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `600 ${fs}px ui-monospace, "Cascadia Mono", Consolas, monospace`;

    // dust
    const dustA = 0.16 * (1 - sDis);
    if (dustA > 0.005) {
      for (const d of DUST) {
        const dx = ambientTime ? Math.sin(ambientTime * 0.7 * d.sp + d.ph) * 6 * d.s : 0;
        const dy = ambientTime ? Math.cos(ambientTime * 0.55 * d.sp + d.ph * 1.3) * 5 * d.s : 0;
        ctx.globalAlpha = dustA * d.s;
        ctx.fillStyle = BASE[d.c];
        ctx.fillText(d.c, d.x * w + dx, d.y * h + dy);
      }
    }

    // strand + codon scan
    const pos = Array.from({ length: n }, (_, i) => strandPos(i, n, sDis, lift));
    if (strandA > 0.01) {
      for (let i = 0; i < n; i++) {
        ctx.globalAlpha = (0.3 + 0.7 * sDis) * strandA;
        ctx.fillStyle = BASE[SEQ[i]];
        ctx.fillText(SEQ[i], pos[i].x, pos[i].y);
      }
      if (prog >= GENE_PHASE.scan[0]) {
        const codons = AA.length;
        const c = clamp(Math.floor(((prog - GENE_PHASE.scan[0]) / (GENE_PHASE.scan[1] - GENE_PHASE.scan[0])) * codons), 0, codons - 1);
        ctx.globalAlpha = strandA;
        ctx.font = `700 ${fs + 2}px ui-monospace, Consolas, monospace`;
        for (let k = 0; k <= c; k++) {
          const mid = pos[3 * k + 1];
          ctx.fillStyle = k === c ? '#c0764a' : '#b2bdc8';
          ctx.fillText(AA[k], mid.x, mid.y + fs * 1.75);
        }
        const a = pos[3 * c], b = pos[3 * c + 2];
        const pad = fs * 0.65;
        if (ambientTime) {
          const pulse = 0.5 + 0.5 * Math.sin(ambientTime * 2.4);
          ctx.save();
          ctx.globalAlpha = strandA * (0.16 + 0.22 * pulse);
          ctx.strokeStyle = '#e0a27c';
          ctx.lineWidth = 4.5 + 2.5 * pulse;
          ctx.beginPath();
          ctx.roundRect(a.x - pad, a.y - fs * 0.9, b.x - a.x + 2 * pad, fs * 1.8, 6);
          ctx.stroke();
          ctx.restore();
        }
        ctx.strokeStyle = '#c0764a'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(a.x - pad, a.y - fs * 0.9, b.x - a.x + 2 * pad, fs * 1.8, 6);
        ctx.stroke();
        ctx.font = `600 ${fs}px ui-monospace, Consolas, monospace`;
      }
    }

    // folding amino-acid chain
    const chainA = smooth(0.56, 0.64, prog);
    if (chainA > 0.01) {
      const t = smooth(GENE_PHASE.fold[0], GENE_PHASE.fold[1] - 0.02, prog);
      const m = AA.length;
      const floatAmp = ambientTime ? 2.2 * (0.35 + 0.65 * t) : 0;
      const yShift = -h * 0.035;
      const pts = Array.from({ length: m }, (_, i) => {
        const base = chainPosition(i, m, t, w, h);
        if (!floatAmp) return { x: base.x, y: base.y + yShift };
        return {
          x: base.x + Math.sin(ambientTime * 1.3 + i * 0.72) * floatAmp,
          y: base.y + yShift + Math.cos(ambientTime * 1.05 + i * 0.95) * floatAmp,
        };
      });
      ctx.globalAlpha = chainA * 0.7; ctx.strokeStyle = '#c0764a'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
      ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();

      if (ambientTime && m > 1) {
        const posF = ((ambientTime * 0.3) % 1) * (m - 1);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#f3f0e8';
        ctx.lineWidth = 3;
        for (let i = 0; i < m - 1; i++) {
          const dist = Math.abs(i + 0.5 - posF);
          if (dist > 2.8) continue;
          const falloff = Math.exp(-dist * dist * 0.65);
          ctx.globalAlpha = chainA * 0.45 * falloff;
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
          ctx.stroke();
        }
        ctx.restore();
      }

      const rad = clamp(Math.min(w, h) * 0.017, 8.5, 11.5);
      ctx.font = `700 ${Math.round(rad * 1.05)}px ui-monospace, Consolas, monospace`;
      ctx.strokeStyle = '#0b0f14';
      ctx.lineWidth = 1.5;
      pts.forEach((q, i) => {
        const a = AA[i];
        ctx.globalAlpha = chainA;
        ctx.fillStyle = HYDRO.has(a) ? '#c0764a' : CHARGED.has(a) ? '#f3f0e8' : '#86a2bd';
        ctx.beginPath(); ctx.arc(q.x, q.y, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#0b0f14'; ctx.fillText(a, q.x, q.y + 0.5);
      });
    }
    ctx.globalAlpha = 1;
  }

  function applyProgress(v) {
    const nextP = clamp(Number.isFinite(v) ? v : 0, 0, 1);
    if (p >= 0 && nextP === p) return;
    p = nextP;
    draw();
    caption.textContent = geneCaption(p);
    badge.classList.toggle('on', p >= GENE_PHASE.badge[0]);
    if (bar) bar.style.transform = `scaleX(${p.toFixed(4)})`;
  }

  function stepFrame(nowMs) {
    rafId = 0;
    if (!visible || (reduced && !autoPlaying)) { lastFrameMs = 0; return; }
    const dt = lastFrameMs ? Math.min(0.1, Math.max(0, (nowMs - lastFrameMs) / 1000)) : 1 / 60;
    lastFrameMs = nowMs;
    if (!reduced) {
      ambientTime += dt;
    } else {
      ambientTime = 0;
    }
    const prevP = p;
    if (autoPlaying) {
      if (targetP < 1) {
        const nextP = targetP + dt / AUTOPLAY_SECONDS;
        if (nextP >= 1) {
          targetP = 1;
          holdSec = 0;
        } else {
          targetP = nextP;
        }
      } else {
        holdSec += dt;
        if (holdSec >= AUTOPLAY_HOLD_SECONDS) {
          holdSec = 0;
          targetP = 0;
        }
      }
      displayP = targetP;
      applyProgress(displayP);
      if (p === prevP && !reduced) draw();
    } else {
      if (!reduced && displayP !== targetP) {
        if (Math.abs(targetP - displayP) < 0.0005) {
          displayP = targetP;
        } else {
          const ease = 1 - Math.exp(-dt * 12);
          displayP += (targetP - displayP) * ease;
          if (Math.abs(targetP - displayP) < 0.0005) {
            displayP = targetP;
          }
        }
        applyProgress(displayP);
      }
      if (p === prevP) draw();
    }
    if (visible && (!reduced || autoPlaying)) {
      rafId = requestAnimationFrame(stepFrame);
    }
  }

  function syncLoop() {
    if (visible && (!reduced || autoPlaying)) {
      if (!rafId) { lastFrameMs = 0; rafId = requestAnimationFrame(stepFrame); }
    } else {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      lastFrameMs = 0;
      if (reduced && !autoPlaying) { ambientTime = 0; draw(); }
    }
  }

  function setProgress(v, opts = {}) {
    if (autoPlaying) setAutoPlay(false);
    const nextP = clamp(Number.isFinite(v) ? v : 0, 0, 1);
    if (nextP < 1) holdSec = 0;
    targetP = nextP;
    if (opts?.immediate || reduced) {
      displayP = targetP;
      applyProgress(displayP);
    } else {
      syncLoop();
    }
  }

  function setAutoPlay(next) {
    const want = Boolean(next);
    if (want) {
      holdSec = 0;
      if (targetP >= 0.96) {
        targetP = 0;
        displayP = 0;
        applyProgress(0);
      } else if (displayP !== targetP) {
        displayP = targetP;
        applyProgress(displayP);
      }
    }
    if (autoPlaying === want) return autoPlaying;
    autoPlaying = want;
    onAutoPlayChange?.(autoPlaying);
    syncLoop();
    return autoPlaying;
  }

  function toggleAutoPlay() {
    return setAutoPlay(!autoPlaying);
  }

  function scrub(v) {
    setProgress(v);
  }

  function setReduced(next) {
    reduced = Boolean(next);
    if (reduced) {
      ambientTime = 0;
      displayP = targetP;
      applyProgress(displayP);
    }
    syncLoop();
    draw();
  }

  motionMq.addEventListener('change', () => {
    setReduced(motionMq.matches);
  });

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    syncLoop();
  }, { threshold: 0.02 }).observe(canvas);
  resize();
  setProgress(0, { immediate: true });
  onAutoPlayChange?.(autoPlaying);
  syncLoop();
  return {
    setProgress,
    scrub,
    resize,
    setReduced,
    setAutoPlay,
    toggleAutoPlay,
    get progress() { return targetP; },
    get displayProgress() { return displayP; },
    get autoPlaying() { return autoPlaying; },
  };
}

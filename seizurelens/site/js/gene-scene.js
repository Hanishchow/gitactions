// The genetics scroll scene (2D canvas): DNA letters, codon scan, and amino-acid chain fold.
// ILLUSTRATION: the sequence is synthetic and nothing here predicts protein structure.
import { illustrativeSequence, translate, letterPosition, chainPosition, smooth, GENE_PHASE, geneCaption } from './lib/gene-fold.js';
import { FOLD_CAPTION, FOLD_BADGE } from './content.js';

const SEQ = illustrativeSequence(24);
const AA = translate(SEQ).replace('*', '');
const BASE = { A: '#e0a27c', C: '#86a2bd', G: '#f3f0e8', T: '#7f8a96' };
const HYDRO = new Set('AVILMFWC');
const CHARGED = new Set('DEKRH');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Ambient letters that fade out while the strand forms (deterministic PRNG)
const DUST = (() => {
  let a = 7;
  const r = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  return Array.from({ length: 150 }, () => ({ x: r(), y: r(), c: 'ACGT'[Math.floor(r() * 4)], s: 0.6 + r() * 0.8 }));
})();

export function createGeneScene({ canvas, caption, badge, note }) {
  const ctx = canvas.getContext('2d');
  let w = 10, h = 10, dpr = 1, p = -1;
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
      for (const d of DUST) { ctx.globalAlpha = dustA * d.s; ctx.fillStyle = BASE[d.c]; ctx.fillText(d.c, d.x * w, d.y * h); }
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
        ctx.strokeStyle = '#c0764a'; ctx.lineWidth = 1.5;
        const pad = fs * 0.65;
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
      const pts = Array.from({ length: m }, (_, i) => chainPosition(i, m, t, w, h));
      ctx.globalAlpha = chainA * 0.7; ctx.strokeStyle = '#c0764a'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
      ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
      const rad = clamp(Math.min(w, h) * 0.021, 9, 14);
      ctx.font = `700 ${Math.round(rad * 1.05)}px ui-monospace, Consolas, monospace`;
      pts.forEach((q, i) => {
        const a = AA[i];
        ctx.globalAlpha = chainA;
        ctx.fillStyle = HYDRO.has(a) ? '#c0764a' : CHARGED.has(a) ? '#f3f0e8' : '#86a2bd';
        ctx.beginPath(); ctx.arc(q.x, q.y, rad, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0b0f14'; ctx.fillText(a, q.x, q.y + 0.5);
      });
    }
    ctx.globalAlpha = 1;
  }

  function setProgress(v) {
    const nextP = clamp(Number.isFinite(v) ? v : 0, 0, 1);
    if (p >= 0 && Math.abs(nextP - p) < 1e-4) return;
    p = nextP;
    draw();
    caption.textContent = geneCaption(p);
    badge.classList.toggle('on', p >= GENE_PHASE.badge[0]);
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  setProgress(0);
  return { setProgress, resize, get progress() { return p; } };
}

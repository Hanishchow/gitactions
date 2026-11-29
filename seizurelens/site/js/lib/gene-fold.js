// Maths for the "genetics" scroll scene: letters, a codon scan and an amino-acid chain that folds. It is an ILLUSTRATION
// (the page says so): SeizureLens does not predict protein structure; it looks up lab-reported variants in a sourced table.
// Everything here is pure and deterministic so it can be tested.

const BASES = 'TCAG';
const AMINO = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';

/** The standard genetic code: 'ATG' -> 'M', stop codons -> '*'. Accepts T or U. */
export function codonToAmino(codon) {
  const c = String(codon).toUpperCase().replace(/U/g, 'T');
  if (!/^[TCAG]{3}$/.test(c)) return null;
  return AMINO[BASES.indexOf(c[0]) * 16 + BASES.indexOf(c[1]) * 4 + BASES.indexOf(c[2])];
}

export function translate(dna) {
  const s = String(dna).toUpperCase().replace(/[^ACGTU]/g, '');
  let out = '';
  for (let i = 0; i + 3 <= s.length; i += 3) out += codonToAmino(s.slice(i, i + 3));
  return out;
}

/** A made-up coding sequence (not a real gene), so the scene is reproducible. */
export function illustrativeSequence(codons = 24, seed = 11) {
  let a = seed >>> 0;
  const rnd = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  let s = 'ATG';
  for (let i = 1; i < codons - 1; i++) {
    let c;
    do { c = 'ACGT'[Math.floor(rnd() * 4)] + 'ACGT'[Math.floor(rnd() * 4)] + 'ACGT'[Math.floor(rnd() * 4)]; } while (codonToAmino(c) === '*');
    s += c;
  }
  return s + 'TAA';
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Where letter i of n sits at stage s: 0 = a loose ellipse (the "brain" dissolving), 1 = a straight strand. */
export function letterPosition(i, n, s, w, h) {
  const ang = (i / n) * Math.PI * 2 * 3.0 + i * 0.17; // a spiral cloud so it never looks like a grid
  const rr = 0.18 + 0.22 * ((i * 7919) % 100) / 100;
  const cloud = { x: w * (0.5 + 0.5 * rr * 1.8 * Math.cos(ang)), y: h * (0.5 + 0.5 * rr * 1.5 * Math.sin(ang)) };
  const margin = w * 0.06;
  const strand = { x: margin + ((w - 2 * margin) * i) / Math.max(1, n - 1), y: h * 0.5 };
  const e = s * s * (3 - 2 * s);
  return { x: cloud.x + (strand.x - cloud.x) * e, y: cloud.y + (strand.y - cloud.y) * e };
}

/** Where amino-acid bead i of m sits when the chain is stretched (t = 0) or folded into a compact coil (t = 1). */
export function chainPosition(i, m, t, w, h) {
  const margin = w * 0.1;
  const line = { x: margin + ((w - 2 * margin) * i) / Math.max(1, m - 1), y: h * 0.56 };
  const u = i / Math.max(1, m - 1);
  const turns = 2.6;
  const ang = u * Math.PI * 2 * turns;
  const r = Math.min(w, h) * (0.14 + 0.045 * Math.sin(u * Math.PI));
  const coil = { x: w * 0.5 + Math.cos(ang) * r * 1.25, y: h * 0.49 + Math.sin(ang) * r * 0.66 + (u - 0.5) * h * 0.2 };
  const e = t * t * (3 - 2 * t);
  return { x: line.x + (coil.x - line.x) * e, y: line.y + (coil.y - line.y) * e };
}

/** The stages of the scene over scroll progress p in [0, 1]. */
export const GENE_PHASE = { dissolve: [0.0, 0.28], scan: [0.28, 0.58], fold: [0.58, 0.88], badge: [0.9, 0.97] };

export function geneCaption(p) {
  if (p < GENE_PHASE.dissolve[1]) return 'The picture dissolves into the four letters of DNA';
  if (p < GENE_PHASE.scan[1]) return 'Read three letters at a time: each triplet names one amino acid';
  if (p < GENE_PHASE.badge[0]) return 'The chain of amino acids folds (illustrative)';
  return 'A lab-reported variant is looked up in a sourced table';
}

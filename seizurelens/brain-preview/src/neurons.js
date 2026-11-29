/**
 * Procedural neurons for the illustration. Nothing here is anatomical: each
 * neuron is a small soma, 4-6 dendrites that branch about 3 times, and one
 * long axon that splits into a few terminal branches reaching other neurons.
 * Every point is kept inside the brain volume (VoxelBrain.ok / snap).
 *
 * The cascade is a graph: a neuron fires once, its pulse runs down its axon at
 * `speed`, and each neuron the axon reaches fires a short, fixed delay later.
 * Fire times come from Dijkstra over the real axon path lengths.
 */

export const DEND_MAX = 0.14; // longest dendrite path (upper bound, world units)
export const SYN_DELAY = 0.3; // seconds between a pulse arriving and the target firing

const mulberry32 = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp = (a, b, s) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function generateNeurons(brain, { count = 110, seed = 7, speed = 0.55 } = {}) {
  const rng = mulberry32(seed);
  const unit = () => {
    const z = 2 * rng() - 1;
    const t = 2 * Math.PI * rng();
    const r = Math.sqrt(1 - z * z);
    return [r * Math.cos(t), r * Math.sin(t), z];
  };
  const perpendicular = (d) => norm(cross(d, unit()));

  // ---- somas: random deep cells, kept apart --------------------------------
  const somas = [];
  let minSep = 0.13;
  for (let attempt = 0; somas.length < count && attempt < 60000; attempt++) {
    if (attempt > 0 && attempt % 15000 === 0) minSep *= 0.85;
    const cell = brain.deepCells[Math.floor(rng() * brain.deepCells.length)];
    const c = brain.centre(cell);
    const p = [c[0] + (rng() - 0.5) * brain.h, c[1] + (rng() - 0.5) * brain.h, c[2] + (rng() - 0.5) * brain.h];
    if (!brain.ok(p)) continue;
    if (somas.every((s) => len(sub(s.p, p)) >= minSep)) somas.push({ p, rand: rng() });
  }
  const n = somas.length;

  // ---- cascade tree: Prim's minimum spanning tree from a seed neuron --------
  const seedTarget = [0.3, 0.0, -0.55];
  let root = 0;
  for (let i = 1; i < n; i++) {
    if (len(sub(somas[i].p, seedTarget)) < len(sub(somas[root].p, seedTarget))) root = i;
  }
  const inTree = new Array(n).fill(false);
  const best = new Array(n).fill(Infinity);
  const parent = new Array(n).fill(-1);
  const order = [];
  best[root] = 0;
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!inTree[i] && (u < 0 || best[i] < best[u])) u = i;
    inTree[u] = true;
    order.push(u);
    for (let v = 0; v < n; v++) {
      if (inTree[v]) continue;
      const d = len(sub(somas[u].p, somas[v].p));
      if (d < best[v]) {
        best[v] = d;
        parent[v] = u;
      }
    }
  }
  const rank = new Array(n);
  order.forEach((id, r) => (rank[id] = r));

  // At most 5 axon terminals: extra children hang off their nearest sibling instead.
  const children = Array.from({ length: n }, () => []);
  for (const id of order) if (parent[id] >= 0) children[parent[id]].push(id);
  for (let i = 0; i < n; i++) {
    const kids = children[i].sort((a, b) => rank[a] - rank[b]);
    if (kids.length <= 5) continue;
    const keep = kids.slice(0, 5);
    for (const c of kids.slice(5)) {
      let nearest = keep[0];
      for (const k of keep) {
        if (len(sub(somas[k].p, somas[c].p)) < len(sub(somas[nearest].p, somas[c].p))) nearest = k;
      }
      parent[c] = nearest;
      children[nearest].push(c);
    }
    children[i] = keep;
  }
  // Cross links so the cascade is a web, not a tree: nearest neighbours that are not already linked.
  const targets = children.map((c) => c.slice());
  for (let i = 0; i < n; i++) {
    const near = [];
    for (let j = 0; j < n; j++) if (j !== i) near.push([len(sub(somas[i].p, somas[j].p)), j]);
    near.sort((a, b) => a[0] - b[0]);
    for (const [d, j] of near.slice(0, 3)) {
      if (targets[i].length >= 4) break;
      if (d < 0.32 && !targets[i].includes(j) && parent[i] !== j && rng() < 0.55) targets[i].push(j);
    }
  }

  // ---- geometry --------------------------------------------------------------
  const segs = []; // { a, b, d0, d1, nid, kind }
  const emit = (pts, dists, nid, kind) => {
    for (let i = 0; i + 1 < pts.length; i++) segs.push({ a: pts[i], b: pts[i + 1], d0: dists[i], d1: dists[i + 1], nid, kind });
  };

  const growDendrite = (home, from, dir, length, depth, dist0, nid) => {
    const steps = 3;
    const step = length / steps;
    const pts = [from];
    const dists = [dist0];
    let p = from, d = dir, dist = dist0;
    for (let s = 0; s < steps; s++) {
      let nd = norm(add(d, mul(unit(), 0.45)));
      let np = add(p, mul(nd, step));
      for (let tries = 0; tries < 5 && !brain.ok(np); tries++) {
        nd = norm(add(mul(nd, 0.3), add(mul(norm(sub(home, p)), 0.7), mul(unit(), 0.4))));
        np = add(p, mul(nd, step));
      }
      if (!brain.ok(np)) break;
      pts.push(np);
      dist += step;
      dists.push(dist);
      p = np;
      d = nd;
    }
    emit(pts, dists, nid, 0);
    if (pts.length === steps + 1 && depth < 3 && rng() < [1, 0.9, 0.75][depth]) {
      const perp = perpendicular(d);
      const angle = (0.45 + rng() * 0.35);
      for (const sign of [1, -1]) {
        const cd = norm(add(mul(d, Math.cos(angle)), mul(perp, sign * Math.sin(angle))));
        growDendrite(home, p, cd, length * 0.74, depth + 1, dist, nid);
      }
    }
  };

  const guidedPath = (a, b, stepLen, bulge) => {
    const total = len(sub(b, a));
    const steps = Math.max(3, Math.ceil(total / stepLen));
    const lat = perpendicular(norm(sub(b, a)));
    const phase = rng() * 6;
    let pts = [];
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      const wobble = Math.sin(Math.PI * s) * bulge * (0.7 + 0.3 * Math.sin(s * 6 + phase));
      pts.push(brain.snap(add(lerp(a, b, s), mul(lat, wobble))));
    }
    for (let pass = 0; pass < 2; pass++) {
      pts = pts.map((p, i) => (i === 0 || i === steps ? p : brain.snap(lerp(p, lerp(pts[i - 1], pts[i + 1], 0.5), 0.5))));
    }
    return pts;
  };

  const axonLength = new Array(n).fill(0);
  const reach = Array.from({ length: n }, () => ({})); // reach[i][j] = path distance to neuron j's dendrites
  const fireOf = new Array(n).fill(0);

  const pathDists = (pts, start) => {
    const d = [start];
    for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + len(sub(pts[i], pts[i - 1])));
    return d;
  };

  for (let i = 0; i < n; i++) {
    const soma = somas[i].p;

    // Dendrites: 4-6 primaries.
    const primaries = 4 + Math.floor(rng() * 3);
    for (let k = 0; k < primaries; k++) {
      const dir = unit();
      growDendrite(soma, add(soma, mul(dir, 0.012)), dir, 0.035 + rng() * 0.014, 0, 0.012, i);
    }

    // Axon: trunk toward the middle of the targets, then one terminal branch per target.
    const tg = targets[i];
    if (tg.length === 0) continue;
    let centroid = [0, 0, 0];
    for (const j of tg) centroid = add(centroid, somas[j].p);
    centroid = mul(centroid, 1 / tg.length);
    const trunkEnd = brain.snap(lerp(soma, centroid, 0.55));
    const trunk = guidedPath(add(soma, mul(norm(sub(trunkEnd, soma)), 0.012)), trunkEnd, 0.03, 0.05);
    const trunkD = pathDists(trunk, 0.012);
    emit(trunk, trunkD, i, 1);
    const trunkLen = trunkD[trunkD.length - 1];
    let longest = trunkLen;
    for (const j of tg) {
      const tp = somas[j].p;
      const end = brain.snap(sub(tp, mul(norm(sub(tp, trunkEnd)), 0.055)));
      const branch = guidedPath(trunkEnd, end, 0.03, 0.04);
      const bd = pathDists(branch, trunkLen);
      emit(branch, bd, i, 1);
      reach[i][j] = bd[bd.length - 1];
      longest = Math.max(longest, bd[bd.length - 1]);
      // Two short twigs near the end of each terminal branch.
      const at = Math.floor(branch.length * 0.7);
      for (const sign of [1, -1]) {
        const dirB = norm(sub(branch[branch.length - 1], branch[Math.max(0, at - 1)]));
        const twigDir = norm(add(dirB, mul(perpendicular(dirB), 0.9 * sign)));
        const twigEnd = brain.snap(add(branch[at], mul(twigDir, 0.03 + rng() * 0.02)));
        const twig = [branch[at], twigEnd];
        const td = pathDists(twig, bd[at]);
        emit(twig, td, i, 1);
        longest = Math.max(longest, td[1]);
      }
    }
    axonLength[i] = longest;
  }

  // ---- fire times: Dijkstra over axon travel time ---------------------------
  const T0 = 0.25;
  const fire = new Array(n).fill(Infinity);
  const done = new Array(n).fill(false);
  fire[root] = T0;
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || fire[i] < fire[u])) u = i;
    if (u < 0 || fire[u] === Infinity) break;
    done[u] = true;
    for (const j of targets[u]) {
      const arrive = fire[u] + reach[u][j] / speed + SYN_DELAY;
      if (arrive < fire[j]) fire[j] = arrive;
    }
  }
  let end = 0;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(fire[i])) fire[i] = end + 1; // cannot happen with a spanning tree; safety net
    fireOf[i] = fire[i];
    end = Math.max(end, fire[i] + axonLength[i] / speed);
  }

  // ---- pack for the GPU ------------------------------------------------------
  // Last safety net: drop the rare segment that still ends outside the volume.
  for (let k = segs.length - 1; k >= 0; k--) {
    if (!brain.ok(segs[k].a) || !brain.ok(segs[k].b)) segs.splice(k, 1);
  }
  const m = segs.length;
  const A = new Float32Array(m * 3), B = new Float32Array(m * 3), D = new Float32Array(m * 2), M = new Float32Array(m * 3);
  segs.forEach((s, k) => {
    A.set(s.a, k * 3);
    B.set(s.b, k * 3);
    D[k * 2] = s.d0;
    D[k * 2 + 1] = s.d1;
    M[k * 3] = fireOf[s.nid];
    M[k * 3 + 1] = s.kind;
    M[k * 3 + 2] = somas[s.nid].rand;
  });
  somas.forEach((s, i) => {
    s.fire = fireOf[i];
  });

  return {
    somas,
    segments: { count: m, A, B, dist: D, meta: M },
    cascadeEnd: end + 0.6,
    stats: {
      neurons: n,
      segments: m,
      links: targets.reduce((t, a) => t + a.length, 0),
      root,
      lastFire: Math.max(...fireOf),
    },
  };
}

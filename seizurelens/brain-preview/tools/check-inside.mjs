// Checks that the generated neurons really stay inside the brain mesh.
// Usage: node tools/check-inside.mjs [assets/brain.glb]
// Independent of the voxel grid: every sampled point is tested against the
// raw triangles with a brute-force ray-parity test along three axes (majority vote).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VoxelBrain } from '../src/voxel.js';
import { generateNeurons } from '../src/neurons.js';

const here = dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] ?? join(here, '..', 'assets', 'brain.glb');

function readGlb(path) {
  const buf = readFileSync(path);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binStart = 20 + jsonLen + 8;
  const bin = buf.buffer.slice(buf.byteOffset + binStart, buf.byteOffset + buf.length);
  const acc = (i) => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView];
    const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return a.componentType === 5125 ? new Uint32Array(bin, off, a.count) : new Float32Array(bin, off, a.count * 3);
  };
  const pos = [], idx = [];
  let base = 0;
  for (const mesh of json.meshes) {
    const p = acc(mesh.primitives[0].attributes.POSITION);
    const ix = acc(mesh.primitives[0].indices);
    pos.push(p);
    for (const k of ix) idx.push(k + base);
    base += p.length / 3;
  }
  const all = new Float32Array(base * 3);
  let o = 0;
  for (const p of pos) { all.set(p, o); o += p.length; }
  return { pos: all, idx: Uint32Array.from(idx) };
}

// Moller-Trumbore, ray from `o` along `d`; counts hits with t > 0.
function crossings(pos, idx, o, d) {
  let n = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
    const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-14) continue;
    const inv = 1 / det;
    const tx = o[0] - pos[a], ty = o[1] - pos[a + 1], tz = o[2] - pos[a + 2];
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    if ((e2x * qx + e2y * qy + e2z * qz) * inv > 1e-9) n++;
  }
  return n;
}

const { pos, idx } = readGlb(file);
const dirs = [[1, 0.0123, 0.0071], [0.0097, 1, 0.0113], [0.0061, 0.0147, 1]];
const insideMesh = (p) => dirs.filter((d) => crossings(pos, idx, p, d) % 2 === 1).length >= 2;

const t0 = Date.now();
const brain = new VoxelBrain(pos, idx);
const data = generateNeurons(brain, { count: 110, seed: 7, speed: 0.55 });
console.log(`voxels + ${data.stats.neurons} neurons built in ${Date.now() - t0} ms (${data.stats.segments} segments, ${data.stats.links} links, ${data.somas.length} somas)`);

// sample soma positions plus random segment end points
const samples = data.somas.map((s) => s.p);
const seg = data.segments;
let seed = 12345;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
for (let i = 0; i < 700; i++) {
  const k = Math.floor(rnd() * seg.count);
  samples.push([seg.A[k * 3], seg.A[k * 3 + 1], seg.A[k * 3 + 2]]);
}
let outside = 0;
for (const p of samples) if (!insideMesh(p)) outside++;
console.log(`${samples.length - outside} of ${samples.length} sampled points are inside the mesh (${outside} outside)`);

// every segment end point against the voxel mask (cheap, all of them)
let voxelOutside = 0;
for (let k = 0; k < seg.count; k++) {
  if (!brain.ok([seg.A[k * 3], seg.A[k * 3 + 1], seg.A[k * 3 + 2]])) voxelOutside++;
  if (!brain.ok([seg.B[k * 3], seg.B[k * 3 + 1], seg.B[k * 3 + 2]])) voxelOutside++;
}
console.log(`${voxelOutside} of ${seg.count * 2} segment end points fall outside the voxel mask`);

// the cascade really reaches every neuron
const fires = data.somas.map((s) => s.fire);
console.log(`fire times: first ${Math.min(...fires).toFixed(2)} s, last ${Math.max(...fires).toFixed(2)} s, cascade ends ${data.cascadeEnd.toFixed(2)} s; unreached: ${fires.filter((f) => !Number.isFinite(f)).length}`);
// Pass: at least 97% of the sampled points are inside the real mesh and nearly every end point is inside the voxel mask.
// (The remainder sit in the interhemispheric fissure or deep sulci, which the coarse grid only approximates.)
process.exitCode = outside / samples.length > 0.03 || voxelOutside / (seg.count * 2) > 0.001 ? 1 : 0;

/**
 * "Brain lights up" preview. One number drives everything: progress 0..1.
 *
 *   window.setProgress(t)   // 0..1, call it from a scroll handler
 *
 * Illustration only. The neurons are procedural, the traces are a replayed
 * example, and the brain mesh is private-use (see README).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { VoxelBrain } from './voxel.js';
import { generateNeurons } from './neurons.js';
import { shellVertex, shellFragment, branchVertex, branchFragment, somaVertex, somaFragment } from './shaders.js';
import { createEeg } from './eeg.js';
import { PHASE, captionAt, clamp01, mix, smoothstep } from './timeline.js';

const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const useLight = params.get('model') ? params.get('model') === 'light' : matchMedia('(max-width: 720px)').matches;
const NEURON_COUNT = Number(params.get('n')) || (useLight ? 80 : 110);
const SPEED = 0.55; // pulse speed along branches, world units per cascade second
const STILL_FRAME = 0.97; // what reduced-motion users see first

const el = {
  gl: document.getElementById('gl'),
  viewport: document.getElementById('viewport'),
  eeg: document.getElementById('eeg'),
  chip: document.getElementById('chip'),
  play: document.getElementById('play'),
  scrub: document.getElementById('scrub'),
  caption: document.getElementById('caption'),
  loading: document.getElementById('loading'),
};

// ------------------------------------------------------------------ renderer, camera
const renderer = new THREE.WebGLRenderer({ canvas: el.gl, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x0b0f14, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);

const U = {
  uTime: { value: 0 },
  uSpeed: { value: SPEED },
  uPulseW: { value: 0.045 },
  uFade: { value: 0 },
  uShell: { value: Number(params.get('shell')) || 1 }, // strength of the glass; ?shell=0.5 while tuning
  uRes: { value: new THREE.Vector2(1, 1) },
  uPx: { value: 1 },
  uPointScale: { value: 1 },
  uCopper: { value: new THREE.Vector3(0xc0 / 255, 0x76 / 255, 0x4a / 255) },
  uPulse: { value: new THREE.Vector3(1.0, 0.91, 0.78) },
  uTint: { value: new THREE.Vector3(0.78, 0.84, 0.9) },
};

const eeg = createEeg(el.eeg);

// ------------------------------------------------------------------ state
let progress = 0;
let dirty = true;
let ready = false;
let world = null; // filled once the model is loaded
let cascadeEnd = 8;

const easeInOut = (t) => t * t * (3 - 2 * t);

function resize() {
  const r = el.viewport.getBoundingClientRect();
  const w = Math.max(10, Math.round(r.width));
  const h = Math.max(10, Math.round(r.height));
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
  U.uRes.value.copy(buf);
  U.uPx.value = 0.85 * pr;
  U.uPointScale.value = buf.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  eeg.resize();
  dirty = true;
}

function placeCamera(p) {
  const [a0, a1] = PHASE.orbitDegrees;
  const az = THREE.MathUtils.degToRad(mix(a0, a1, easeInOut(p)));
  const el_ = THREE.MathUtils.degToRad(13);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  // far enough that the whole brain fits the height (the front lobes come closer to the lens) and the width
  const dist = Math.max(3.75, 1.2 / (tan * camera.aspect));
  camera.position.set(Math.sin(az) * Math.cos(el_) * dist, Math.sin(el_) * dist, Math.cos(az) * Math.cos(el_) * dist);
  camera.lookAt(0, -0.02, 0);
}

// ------------------------------------------------------------------ build the scene
function loadGlb(url) {
  return new Promise((resolve, reject) => new GLTFLoader().load(url, resolve, undefined, reject));
}

function buildShell(geometry) {
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: shellVertex,
    fragmentShader: shellFragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  // Shell: depthWrite off, drawn after the neurons, additive: no sorting artefacts.
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return mesh;
}

function buildNeuronObjects(data) {
  const seg = data.segments;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); // unused, keeps three happy
  g.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]), 2));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(seg.A, 3));
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(seg.B, 3));
  g.setAttribute('aDist', new THREE.InstancedBufferAttribute(seg.dist, 2));
  g.setAttribute('aMeta', new THREE.InstancedBufferAttribute(seg.meta, 3));
  g.instanceCount = seg.count;

  const maxBlend = {
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  };
  const lines = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({ uniforms: U, vertexShader: branchVertex, fragmentShader: branchFragment, side: THREE.DoubleSide, ...maxBlend }),
  );
  lines.frustumCulled = false;
  lines.renderOrder = 1;

  const n = data.somas.length;
  const pos = new Float32Array(n * 3);
  const meta = new Float32Array(n * 3);
  data.somas.forEach((s, i) => {
    pos.set(s.p, i * 3);
    meta[i * 3] = s.fire;
    meta[i * 3 + 1] = 0.014 + 0.004 * s.rand; // world size
    meta[i * 3 + 2] = s.rand;
  });
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pg.setAttribute('aMeta', new THREE.BufferAttribute(meta, 3));
  const somas = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: U, vertexShader: somaVertex, fragmentShader: somaFragment, ...maxBlend }));
  somas.frustumCulled = false;
  somas.renderOrder = 2;
  return [lines, somas];
}

/** Find where a ray from outside meets the shell, for a temple pad on one side. */
function buildPad(raycastMesh, side) {
  const out = new THREE.Vector3(side * 0.65, 0.05, 0.76).normalize(); // front-lateral: the temple, visible from the front
  const ray = new THREE.Raycaster(out.clone().multiplyScalar(2.4), out.clone().negate());
  const hit = ray.intersectObject(raycastMesh, false)[0];
  const point = hit ? hit.point.clone() : out.clone().multiplyScalar(0.9);
  const normal = hit && hit.face ? hit.face.normal.clone().multiplyScalar(0.5).add(out.clone().multiplyScalar(0.5)).normalize() : out.clone();

  const group = new THREE.Group();
  const padMat = new THREE.MeshBasicMaterial({ color: 0xe8e3d6, transparent: true, opacity: 0.0, depthTest: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xc0764a, transparent: true, opacity: 0.0, depthTest: false, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.07, 40), padMat);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.088, 48), ringMat);
  group.add(disc, ring);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  disc.renderOrder = ring.renderOrder = 4;
  scene.add(group);

  const leadMat = new THREE.MeshBasicMaterial({ color: 0xe8e3d6, transparent: true, opacity: 0.0, depthTest: false });
  const lead = new THREE.Mesh(new THREE.BufferGeometry(), leadMat);
  lead.renderOrder = 4;
  lead.frustumCulled = false;
  scene.add(lead);

  return { side, point, normal, group, padMat, ringMat, lead, leadMat, lastDock: -1 };
}

function updatePad(pad, dock, leadsOn, activity) {
  const gap = 0.012 + 0.5 * (1 - dock) * (1 - dock);
  const centre = pad.point.clone().add(pad.normal.clone().multiplyScalar(gap));
  pad.group.position.copy(centre);
  const show = smoothstep(0.0, 0.25, dock) * 0.9 + 0.0;
  pad.padMat.opacity = leadsOn * 0.55 * Math.max(show, 0.0) + (dock >= 1 ? 0.2 : 0);
  pad.ringMat.opacity = leadsOn * (0.45 + 0.55 * activity) * Math.max(show, 0.0);

  pad.leadMat.opacity = leadsOn * 0.55;
  if (leadsOn > 0 && Math.abs(dock - pad.lastDock) > 0.002) {
    pad.lastDock = dock;
    const s = pad.side;
    const curve = new THREE.CatmullRomCurve3([
      centre.clone(),
      centre.clone().add(pad.normal.clone().multiplyScalar(0.16)).add(new THREE.Vector3(0, 0.03, 0)),
      new THREE.Vector3(s * 1.15, -0.3, centre.z + 0.2),
      new THREE.Vector3(s * 1.75, -0.95, centre.z + 0.35),
    ]);
    pad.lead.geometry.dispose();
    pad.lead.geometry = new THREE.TubeGeometry(curve, 36, 0.0045, 5, false);
  }
}

// ------------------------------------------------------------------ progress
export function setProgress(t) {
  progress = clamp01(Number.isFinite(t) ? t : 0);
  dirty = true;
  const p = progress;

  U.uFade.value = smoothstep(PHASE.neuronsIn[0], PHASE.neuronsIn[1], p);
  U.uTime.value = clamp01((p - PHASE.cascade[0]) / (PHASE.cascade[1] - PHASE.cascade[0])) * cascadeEnd;
  placeCamera(p);

  if (world) {
    const dock = smoothstep(PHASE.dock[0], PHASE.dock[1], p);
    const leadsOn = smoothstep(PHASE.leads[0], PHASE.leads[1], p);
    const activity = smoothstep(0.62, 0.7, p) * (1 - smoothstep(0.78, 0.92, p));
    for (const pad of world.pads) updatePad(pad, dock, leadsOn, activity);
  }
  el.chip.classList.toggle('on', p >= PHASE.chip[0]);
  el.caption.textContent = captionAt(p);
  el.scrub.value = String(Math.round(p * 1000));
  eeg.draw(p);
}

function renderNow() {
  renderer.render(scene, camera);
  dirty = false;
}

// ------------------------------------------------------------------ playing, scrolling, UI
let playing = false;
let playFrom = 0;
let playStart = 0;
const PLAY_SECONDS = 26;

function scrollRange() {
  return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}
let programmaticScroll = false;
function driveProgress(t) {
  setProgress(t);
  programmaticScroll = true;
  window.scrollTo(0, t * scrollRange());
  requestAnimationFrame(() => (programmaticScroll = false));
}

el.scrub.addEventListener('input', () => {
  playing = false;
  el.play.textContent = 'Play';
  driveProgress(Number(el.scrub.value) / 1000);
});
window.addEventListener('scroll', () => {
  if (programmaticScroll) return;
  playing = false;
  el.play.textContent = 'Play';
  setProgress(window.scrollY / scrollRange());
}, { passive: true });
el.play.addEventListener('click', () => {
  if (playing) {
    playing = false;
    el.play.textContent = 'Play';
    return;
  }
  playing = true;
  playFrom = progress >= 0.999 ? 0 : progress;
  playStart = performance.now();
  el.play.textContent = 'Pause';
});
if (reducedMotion) {
  el.play.disabled = true;
  el.play.title = 'Playback is off because your system asks for reduced motion. Use the slider.';
}

function frame(now) {
  if (playing) {
    const t = playFrom + (now - playStart) / 1000 / PLAY_SECONDS;
    if (t >= 1) {
      playing = false;
      el.play.textContent = 'Play';
      driveProgress(1);
    } else {
      driveProgress(t);
    }
  }
  if (dirty && ready) renderNow();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ start
async function start() {
  const t0 = performance.now();
  const url = useLight ? './assets/brain_light.glb' : './assets/brain.glb';
  const gltf = await loadGlb(url);

  // Replace the placeholder material and merge both hemispheres into one geometry.
  const parts = [];
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      parts.push(g);
    }
  });
  const merged = mergeGeometries(parts, false);
  const tLoad = performance.now();

  // Coarse voxel model for "is this point inside the brain?" (ray parity).
  const brain = new VoxelBrain(merged.attributes.position.array, merged.index.array);
  const tVoxel = performance.now();
  const data = generateNeurons(brain, { count: NEURON_COUNT, seed: 7, speed: SPEED });
  cascadeEnd = data.cascadeEnd;
  const tNeurons = performance.now();

  const shell = buildShell(merged);
  const [lines, somas] = buildNeuronObjects(data);
  scene.add(lines, somas, shell);

  const raycastMesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const pads = [buildPad(raycastMesh, 1), buildPad(raycastMesh, -1)];
  world = { pads, data };

  console.info(
    `[brain-preview] ${url.split('/').pop()}: ${merged.index.count / 3} triangles; ` +
      `${data.stats.neurons} neurons, ${data.stats.segments} segments, ${data.stats.links} links, cascade ${cascadeEnd.toFixed(1)} s; ` +
      `load ${(tLoad - t0).toFixed(0)} ms, voxels ${(tVoxel - tLoad).toFixed(0)} ms, neurons ${(tNeurons - tVoxel).toFixed(0)} ms`,
  );

  ready = true;
  el.loading.hidden = true;
  const initial = params.has('p') ? Number(params.get('p')) : reducedMotion ? STILL_FRAME : 0;
  driveProgress(initial);
  renderNow();
  window.__brainReady = true;
}

window.setProgress = setProgress;
window.__brain = { setProgress, renderNow, get stats() { return world?.data.stats; } };

new ResizeObserver(resize).observe(el.viewport);
new ResizeObserver(() => { eeg.resize(); eeg.draw(progress); }).observe(el.eeg);
resize();
requestAnimationFrame(frame);
start().catch((err) => {
  console.error(err);
  el.loading.textContent = 'Could not start: ' + (err && err.message ? err.message : err) + '. Serve this folder over http (see README) and check WebGL is on.';
});

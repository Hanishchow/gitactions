/**
 * The hero: a transparent brain with neurons firing, two sensor pads docking on the temples, and a replayed example
 * EEG. One number (progress, 0..1) drives everything, so the same value always draws the same picture and the page can
 * scrub it with scroll in either direction. Adapted from brain-preview/src/main.js.
 *
 * ILLUSTRATION ONLY. The neurons are procedural, the traces are made up, and the brain mesh is private-use: when
 * assets/models/*.glb is missing (a public build) a schematic two-lobe shape is drawn instead, so the page still works.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { VoxelBrain } from './hero/voxel.js';
import { generateNeurons } from './hero/neurons.js';
import { shellVertex, shellFragment, branchVertex, branchFragment, somaVertex, somaFragment } from './hero/shaders.js';
import { createEeg } from './hero/eeg.js';
import { PHASE, captionAt, clamp01, mix, smoothstep } from './hero/timeline.js';

const SPEED = 0.55; // pulse speed along branches, world units per cascade second
const easeInOut = (t) => t * t * (3 - 2 * t);

/** A closed, watertight two-lobe shape with fold-like ripples, for builds that do not include the brain mesh. */
export function fallbackBrainGeometry() {
  const parts = [];
  for (const side of [-1, 1]) {
    const g = new THREE.SphereGeometry(1, 96, 64);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const fold = 0.045 * (Math.sin(9 * x + 3 * y + side) + Math.sin(8 * y + 5 * z) + Math.sin(11 * z + 2 * x)) / 3;
      const k = 1 + fold;
      pos.setXYZ(i, side * 0.415 + x * 0.385 * k, y * 0.72 * k * (y < 0 ? 0.82 : 1), z * 0.96 * k);
    }
    g.computeVertexNormals();
    parts.push(g);
  }
  return mergeGeometries(parts, false);
}

function loadGlb(url) {
  return new Promise((resolve, reject) => new GLTFLoader().load(url, resolve, undefined, reject));
}

/**
 * @param {{canvas:HTMLCanvasElement, viewport:HTMLElement, eegCanvas:HTMLCanvasElement, chip:HTMLElement, caption:HTMLElement,
 *          loading:HTMLElement, bar:HTMLElement, modelUrl:string, lightModelUrl:string, still?:number}} el
 */
export function createHero(el) {
  const params = new URLSearchParams(location.search);
  const small = matchMedia('(max-width: 720px)').matches;
  const useLight = params.get('model') ? params.get('model') === 'light' : small;
  const neuronCount = Number(params.get('n')) || (useLight ? 80 : 110);

  const renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x0b0f14, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);

  const U = {
    uTime: { value: 0 }, uSpeed: { value: SPEED }, uPulseW: { value: 0.045 }, uFade: { value: 0 },
    uShell: { value: Number(params.get('shell')) || 1 },
    uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uPointScale: { value: 1 },
    uCopper: { value: new THREE.Vector3(0xc0 / 255, 0x76 / 255, 0x4a / 255) },
    uPulse: { value: new THREE.Vector3(1.0, 0.91, 0.78) },
    uTint: { value: new THREE.Vector3(0.78, 0.84, 0.9) },
  };

  const eeg = createEeg(el.eegCanvas);
  let progress = 0, dirty = true, ready = false, visible = true, world = null, cascadeEnd = 8, usedFallback = false;

  function resize() {
    const r = el.viewport.getBoundingClientRect();
    const w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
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
    placeCamera(progress);
  }

  /** The camera orbits 40 degrees over the sequence; on wide screens the brain sits right of centre, under the headline. */
  function placeCamera(p) {
    const [a0, a1] = PHASE.orbitDegrees;
    const az = THREE.MathUtils.degToRad(mix(a0, a1, easeInOut(p)));
    const elev = THREE.MathUtils.degToRad(13);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const wideScreen = camera.aspect > 1.15;
    const dist = Math.max(3.75, 1.2 / (tan * camera.aspect)) * (wideScreen ? 1.12 : 1);
    camera.position.set(Math.sin(az) * Math.cos(elev) * dist, Math.sin(elev) * dist, Math.cos(az) * Math.cos(elev) * dist);
    camera.lookAt(0, -0.02, 0);
    // shift the picture to the right on wide screens so the headline stays readable: a view offset, not a camera move
    const wide = wideScreen;
    camera.setViewOffset(1000, 1000 / camera.aspect, wide ? -215 : 0, wide ? 0 : -90, 1000, 1000 / camera.aspect);
  }

  function buildShell(geometry) {
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: shellVertex, fragmentShader: shellFragment, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    return mesh;
  }

  function buildNeuronObjects(data) {
    const seg = data.segments;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]), 2));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(seg.A, 3));
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(seg.B, 3));
    g.setAttribute('aDist', new THREE.InstancedBufferAttribute(seg.dist, 2));
    g.setAttribute('aMeta', new THREE.InstancedBufferAttribute(seg.meta, 3));
    g.instanceCount = seg.count;
    const maxBlend = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
    const lines = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: branchVertex, fragmentShader: branchFragment, side: THREE.DoubleSide, ...maxBlend }));
    lines.frustumCulled = false;
    lines.renderOrder = 1;
    const n = data.somas.length;
    const pos = new Float32Array(n * 3), meta = new Float32Array(n * 3);
    data.somas.forEach((s, i) => { pos.set(s.p, i * 3); meta[i * 3] = s.fire; meta[i * 3 + 1] = 0.014 + 0.004 * s.rand; meta[i * 3 + 2] = s.rand; });
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pg.setAttribute('aMeta', new THREE.BufferAttribute(meta, 3));
    const somas = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: U, vertexShader: somaVertex, fragmentShader: somaFragment, ...maxBlend }));
    somas.frustumCulled = false;
    somas.renderOrder = 2;
    return [lines, somas];
  }

  function buildPad(raycastMesh, side) {
    const out = new THREE.Vector3(side * 0.65, 0.05, 0.76).normalize();
    const ray = new THREE.Raycaster(out.clone().multiplyScalar(2.4), out.clone().negate());
    const hit = ray.intersectObject(raycastMesh, false)[0];
    const point = hit ? hit.point.clone() : out.clone().multiplyScalar(0.9);
    const normal = hit && hit.face ? hit.face.normal.clone().multiplyScalar(0.5).add(out.clone().multiplyScalar(0.5)).normalize() : out.clone();
    const group = new THREE.Group();
    const padMat = new THREE.MeshBasicMaterial({ color: 0xe8e3d6, transparent: true, opacity: 0, depthTest: false });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xc0764a, transparent: true, opacity: 0, depthTest: false, side: THREE.DoubleSide });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.07, 40), padMat);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.088, 48), ringMat);
    group.add(disc, ring);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    disc.renderOrder = ring.renderOrder = 4;
    scene.add(group);
    const leadMat = new THREE.MeshBasicMaterial({ color: 0xe8e3d6, transparent: true, opacity: 0, depthTest: false });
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
    const show = smoothstep(0.0, 0.25, dock);
    pad.padMat.opacity = leadsOn * 0.55 * show + (dock >= 1 ? 0.2 : 0);
    pad.ringMat.opacity = leadsOn * (0.45 + 0.55 * activity) * show;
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

  function setProgress(t) {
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
    el.bar.style.width = `${(p * 100).toFixed(1)}%`;
    eeg.draw(p);
  }

  function renderNow() { renderer.render(scene, camera); dirty = false; }

  function frame() {
    if (dirty && ready && visible) renderNow();
    requestAnimationFrame(frame);
  }

  async function start() {
    const url = useLight ? el.lightModelUrl : el.modelUrl;
    let merged;
    try {
      const gltf = await loadGlb(url);
      const parts = [];
      gltf.scene.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); parts.push(g); } });
      merged = mergeGeometries(parts, false);
      if (!merged || !merged.index) throw new Error('the brain mesh has no triangles');
    } catch (err) {
      usedFallback = true;
      console.info(`[hero] brain mesh not available (${err && err.message ? err.message : err}); drawing the schematic shape instead`);
      merged = fallbackBrainGeometry();
    }
    const brain = new VoxelBrain(merged.attributes.position.array, merged.index.array);
    const data = generateNeurons(brain, { count: neuronCount, seed: 7, speed: SPEED });
    cascadeEnd = data.cascadeEnd;
    const shell = buildShell(merged);
    const [lines, somas] = buildNeuronObjects(data);
    scene.add(lines, somas, shell);
    const raycastMesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    world = { pads: [buildPad(raycastMesh, 1), buildPad(raycastMesh, -1)], data };
    ready = true;
    el.loading.hidden = true;
    setProgress(el.still ?? progress);
    renderNow();
    window.__hero = { setProgress, renderNow, usedFallback, stats: data.stats };
    return { usedFallback, stats: data.stats };
  }

  new ResizeObserver(resize).observe(el.viewport);
  new IntersectionObserver((entries) => { visible = entries.some((e) => e.isIntersecting); if (visible) dirty = true; }, { rootMargin: '200px' }).observe(el.viewport);
  resize();
  requestAnimationFrame(frame);
  const readyPromise = start().catch((err) => {
    console.error(err);
    el.loading.textContent = 'The 3D scene could not start: ' + (err && err.message ? err.message : err) + '. WebGL may be off. The rest of the page works.';
    el.loading.hidden = false;
    return { error: String(err) };
  });
  return { setProgress, resize, ready: readyPromise, get progress() { return progress; } };
}

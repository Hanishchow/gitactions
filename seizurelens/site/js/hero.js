/**
 * The hero: a transparent brain with neurons firing, two sensor pads docking on the temples, and a replayed example
 * EEG. One number (progress, 0..1) drives the sequence, while an ambient rAF loop keeps cortical activity,
 * tomographic scan plane, camera breathing, pointer parallax, and EEG traces alive when visible and motion is full.
 *
 * ILLUSTRATION ONLY. The neurons are procedural, the traces are made up, and the brain mesh is private-use: when
 * assets/models/*.glb is missing (a public build) an anatomical schematic mesh is drawn instead, so the page still works.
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
const AUTOPLAY_SECONDS = 14;
const AUTOPLAY_HOLD_SECONDS = 2.2;
const easeInOut = (t) => t * t * (3 - 2 * t);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function createRenderer(canvas) {
  const attempts = [
    { canvas, antialias: true, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false },
    { canvas, antialias: false, alpha: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false },
  ];
  let lastErr = null;
  for (const opts of attempts) {
    try {
      const r = new THREE.WebGLRenderer(opts);
      if (r.getContext()) return r;
      r.dispose?.();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('WebGL context could not be created');
}

/**
 * Closed, indexed anatomical brain shape (paired cerebral hemispheres + tucked cerebellar lobes),
 * kept strictly within VoxelBrain bounds (x in [-0.82, 0.82], y in [-0.74, 0.74], z in [-1.00, 1.00]).
 */
export function fallbackBrainGeometry() {
  const parts = [];

  for (const side of [-1, 1]) {
    const g = new THREE.SphereGeometry(1, 96, 64);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i), uy = pos.getY(i), uz = pos.getZ(i);
      const lat = ux * side; // -1 = medial fissure wall, +1 = lateral convexity

      // Flatten medial wall near interhemispheric fissure without crossing x = 0
      const sx = lat >= 0 ? lat * 0.65 : 0.11 * Math.sin(lat * Math.PI * 0.5);
      let bx = side * (0.14 + sx);
      const poleTaper = 1 - 0.16 * Math.pow(Math.max(0, uz), 2) - 0.22 * Math.pow(Math.max(0, -uz), 2);
      bx = side * (0.03 + (Math.abs(bx) - 0.03) * poleTaper);

      let bz = uz * 0.94 + 0.02 * uz * uz * Math.sign(uz);
      let by = uy * (uy < 0 ? 0.54 : 0.68);

      // Tentorial lift posteriorly-inferiorly so cerebellar lobes tuck cleanly underneath
      const postInf = smoothstep(-0.08, -0.58, uz) * smoothstep(0.05, -0.65, uy);
      by += postInf * 0.30;
      const orbLift = smoothstep(0.25, 0.75, uz) * smoothstep(-0.1, -0.75, uy);
      by += orbLift * 0.12;

      // Protruding inferior-lateral temporal lobe
      const tempMask = Math.exp(-((uz - 0.10) ** 2) / 0.13 - ((uy + 0.34) ** 2) / 0.12) * smoothstep(0.10, 0.72, lat);
      bx += side * tempMask * 0.10;
      by -= tempMask * 0.13;
      bz += tempMask * 0.05;

      // Subtle Sylvian fissure & central sulcus indentations
      const sylvian = Math.exp(-((uy - (0.26 * uz - 0.06)) ** 2) / 0.0085) * smoothstep(-0.26, 0.02, uz) * smoothstep(0.62, 0.32, uz) * smoothstep(0.25, 0.72, lat);
      const central = Math.exp(-((uz - (0.04 - 0.16 * uy)) ** 2) / 0.0065) * smoothstep(0.08, 0.48, uy) * smoothstep(-0.25, 0.25, lat);
      const sulcus = 1 - 0.085 * sylvian - 0.05 * central;
      bx = side * (0.03 + (Math.abs(bx) - 0.03) * sulcus);
      by *= 1 - 0.04 * sylvian - 0.04 * central;

      // Multi-harmonic gyri/sulci cortical folding
      const foldMask = smoothstep(-0.35, 0.25, lat);
      const wx = ux + 0.14 * Math.sin(3.7 * uy + 2.9 * uz);
      const wy = uy + 0.14 * Math.sin(3.3 * uz + 3.1 * ux);
      const wz = uz + 0.14 * Math.sin(3.5 * ux + 2.7 * uy);
      const h1 = Math.sin(7.5 * wx + 4.2 * wy + side * 1.1) * Math.cos(6.8 * wz - 3.6 * wy);
      const h2 = Math.sin(12.5 * wy - 6.1 * wz + 2.4 * wx);
      const h3 = Math.cos(17.0 * wz + 7.5 * wx - 5.0 * wy);
      const rawFold = 0.52 * h1 + 0.32 * h2 + 0.16 * h3;
      const foldAmp = (0.018 + 0.018 * foldMask) * (rawFold - 0.28 * rawFold * rawFold);

      const xOut = side * clamp(0.028 + (Math.abs(bx) - 0.028) * (1 + foldAmp), 0.024, 0.815);
      const yOut = clamp(by * (1 + foldAmp), -0.735, 0.735);
      const zOut = clamp(bz * (1 + foldAmp), -0.995, 0.995);
      pos.setXYZ(i, xOut, yOut, zOut);
    }
    g.computeVertexNormals();
    parts.push(g);
  }

  // Paired cerebellar lobes tucked posteriorly-inferiorly (y ~ -0.45, z ~ -0.52)
  for (const side of [-1, 1]) {
    const c = new THREE.SphereGeometry(1, 48, 32);
    const pos = c.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i), uy = pos.getY(i), uz = pos.getZ(i);
      const lat = ux * side;
      const sx = lat >= 0 ? lat * 0.21 : 0.175 * Math.sin(lat * Math.PI * 0.5);
      const baseX = 0.235 + sx;
      const cy = -0.45 + uy * 0.165;
      const cz = -0.52 + uz * 0.23;
      const folia = 1 + 0.022 * Math.sin(26 * cy + 4 * cz);
      const xOut = side * clamp(0.055 + (baseX - 0.055) * folia, 0.04, 0.48);
      const yOut = clamp(cy, -0.64, -0.27);
      const zOut = clamp(-0.52 + (cz + 0.52) * folia, -0.78, -0.27);
      pos.setXYZ(i, xOut, yOut, zOut);
    }
    c.computeVertexNormals();
    parts.push(c);
  }

  return mergeGeometries(parts, false);
}

function loadGlb(url) {
  return new Promise((resolve, reject) => new GLTFLoader().load(url, resolve, undefined, reject));
}

/**
 * @param {{canvas:HTMLCanvasElement, viewport:HTMLElement, eegCanvas:HTMLCanvasElement, chip:HTMLElement, caption:HTMLElement,
 *          loading:HTMLElement, bar:HTMLElement, modelUrl:string, lightModelUrl:string, still?:number,
 *          initialProgress?:number, reduced?:boolean, onAutoPlayChange?:(playing:boolean)=>void}} el
 */
export function createHero(el) {
  const params = new URLSearchParams(location.search);
  const small = matchMedia('(max-width: 720px)').matches;
  const useLight = params.get('model') ? params.get('model') === 'light' : small;
  const neuronCount = Number(params.get('n')) || (useLight ? 80 : 110);
  const isStill = el.still !== undefined;
  const initialProgress = clamp01(Number.isFinite(el.initialProgress) ? el.initialProgress : (el.still ?? 0));

  const renderer = createRenderer(el.canvas);
  renderer.setClearColor(0x0b0f14, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);

  const U = {
    uTime: { value: 0 },
    uAmbient: { value: 0 },
    uCascadeEnd: { value: 8 },
    uSpeed: { value: SPEED },
    uPulseW: { value: 0.045 },
    uFade: { value: 0.45 },
    uShell: { value: Number(params.get('shell')) || 1 },
    uScanY: { value: 0 },
    uScanAlpha: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uPx: { value: 1 },
    uPointScale: { value: 1 },
    uCopper: { value: new THREE.Vector3(0xc0 / 255, 0x76 / 255, 0x4a / 255) },
    uPulse: { value: new THREE.Vector3(1.0, 0.91, 0.78) },
    uTint: { value: new THREE.Vector3(0.78, 0.84, 0.9) },
  };

  const scanRingMat = new THREE.MeshBasicMaterial({
    color: 0x7ba7cc,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const scanRingGeo = new THREE.RingGeometry(0.835, 0.855, 72);
  scanRingGeo.rotateX(Math.PI / 2);
  const scanRing = new THREE.Mesh(scanRingGeo, scanRingMat);
  scanRing.renderOrder = 3;
  scanRing.frustumCulled = false;
  scanRing.visible = false;
  scene.add(scanRing);

  const eeg = createEeg(el.eegCanvas);
  const motionMq = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointerMq = matchMedia('(hover: hover) and (pointer: fine)');

  let targetProgress = initialProgress;
  let displayProgress = initialProgress;
  let dirty = true;
  let ready = false;
  let visible = true;
  let contextLost = false;
  let world = null;
  let cascadeEnd = 8;
  let usedFallback = false;
  let isReduced = el.reduced !== undefined ? Boolean(el.reduced) : motionMq.matches;
  let autoPlaying = false;
  let holdSec = 0;
  let liveSec = 0;
  let lastFrameTime = 0;
  let rafId = 0;
  let inFrame = false;
  let targetYaw = 0, targetPitch = 0, curYaw = 0, curPitch = 0;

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
    placeCamera(displayProgress);
    const liveEeg = (!isReduced && !isStill) || autoPlaying;
    eeg.draw(displayProgress, liveEeg ? liveSec : 0);
  }

  /** The camera orbits 40 degrees over the sequence; on wide screens the brain sits in the right half, clear of .hero-left. */
  function placeCamera(p) {
    const [a0, a1] = PHASE.orbitDegrees;
    const swayDeg = isReduced || isStill ? 0 : 3.2 * Math.sin(liveSec * 0.42);
    const az = THREE.MathUtils.degToRad(mix(a0, a1, easeInOut(p)) + swayDeg + curYaw);
    const elev = THREE.MathUtils.degToRad(13 + curPitch);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const wideScreen = camera.aspect > 1.05;
    const dist = wideScreen
      ? Math.max(4.45, 7.25 / camera.aspect)
      : Math.max(4.1, 1.35 / (tan * camera.aspect));
    camera.position.set(Math.sin(az) * Math.cos(elev) * dist, Math.sin(elev) * dist, Math.cos(az) * Math.cos(elev) * dist);
    camera.lookAt(0, -0.02, 0);
    // shift the picture to the right on wide screens so the headline stays readable: a view offset, not a camera move
    camera.setViewOffset(1000, 1000 / camera.aspect, wideScreen ? -238 : 0, wideScreen ? -8 : -52, 1000, 1000 / camera.aspect);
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
        new THREE.Vector3(s * 0.92, -0.45, centre.z + 0.16),
        new THREE.Vector3(s * 1.08, -1.08, centre.z + 0.24),
      ]);
      pad.lead.geometry.dispose();
      pad.lead.geometry = new THREE.TubeGeometry(curve, 36, 0.0045, 5, false);
    }
  }

  function applyProgress(t) {
    const p = clamp01(Number.isFinite(t) ? t : 0);
    displayProgress = p;
    dirty = true;
    U.uFade.value = 0.45 + 0.55 * smoothstep(PHASE.neuronsIn[0], PHASE.neuronsIn[1], p);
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
    if (el.bar) el.bar.style.transform = `scaleX(${p.toFixed(4)})`;
    const liveEeg = (!isReduced && !isStill) || autoPlaying;
    eeg.draw(p, liveEeg ? liveSec : 0);
    scheduleFrame();
  }

  function setProgress(t, opts = {}) {
    if (autoPlaying) setAutoPlay(false);
    targetProgress = clamp01(Number.isFinite(t) ? t : 0);
    if (opts?.immediate || isReduced || isStill) {
      displayProgress = targetProgress;
      applyProgress(displayProgress);
    } else {
      dirty = true;
      scheduleFrame();
    }
  }

  function setAutoPlay(next) {
    const want = Boolean(next) && !isStill && !contextLost;
    if (want) {
      holdSec = 0;
      if (targetProgress >= 0.96) {
        targetProgress = 0;
        displayProgress = 0;
        applyProgress(0);
      } else if (displayProgress !== targetProgress) {
        displayProgress = targetProgress;
        applyProgress(displayProgress);
      }
    }
    if (autoPlaying === want) {
      if (Boolean(next) && !want) el.onAutoPlayChange?.(false);
      return autoPlaying;
    }
    autoPlaying = want;
    el.onAutoPlayChange?.(autoPlaying);
    if (autoPlaying) {
      lastFrameTime = 0;
      scheduleFrame();
    } else if (isReduced) {
      U.uAmbient.value = 0;
      U.uScanAlpha.value = 0;
      U.uScanY.value = 0;
      scanRing.visible = false;
      placeCamera(displayProgress);
      eeg.draw(displayProgress, 0);
      dirty = true;
      scheduleFrame();
    }
    return autoPlaying;
  }

  function toggleAutoPlay() {
    return setAutoPlay(!autoPlaying);
  }

  function setReduced(next) {
    isReduced = Boolean(next);
    if (isReduced) {
      targetYaw = targetPitch = curYaw = curPitch = 0;
      U.uAmbient.value = 0;
      U.uScanAlpha.value = 0;
      U.uScanY.value = 0;
      scanRing.visible = false;
    }
    displayProgress = targetProgress;
    lastFrameTime = 0;
    applyProgress(displayProgress);
    if (ready && !contextLost) renderNow();
  }

  function renderNow() {
    if (contextLost) return;
    renderer.render(scene, camera);
    dirty = false;
  }

  function isLoopRunning() {
    const fullAmbient = !isReduced && !isStill;
    const needsDamp = fullAmbient && !autoPlaying && Math.abs(targetProgress - displayProgress) > 0.0005;
    return ready && visible && !contextLost && (fullAmbient || autoPlaying || needsDamp);
  }

  function scheduleFrame() {
    if (inFrame || rafId || contextLost) return;
    if ((dirty && ready && visible) || isLoopRunning()) {
      rafId = requestAnimationFrame(frame);
    }
  }

  function frame(now) {
    rafId = 0;
    if (contextLost) { lastFrameTime = 0; return; }
    inFrame = true;
    try {
      const fullAmbient = !isReduced && !isStill;
      const needsDamp = fullAmbient && !autoPlaying && Math.abs(targetProgress - displayProgress) > 0.0005;
      const liveActive = ready && visible && !contextLost && (fullAmbient || autoPlaying || needsDamp);
      if (liveActive) {
        const dt = lastFrameTime > 0 ? Math.min(0.1, Math.max(0, (now - lastFrameTime) / 1000)) : 1 / 60;
        lastFrameTime = now;
        liveSec += dt;

        if (autoPlaying) {
          if (targetProgress < 1) {
            const nextP = targetProgress + dt / AUTOPLAY_SECONDS;
            if (nextP >= 1) {
              targetProgress = 1;
              holdSec = 0;
            } else {
              targetProgress = nextP;
            }
          } else {
            holdSec += dt;
            if (holdSec >= AUTOPLAY_HOLD_SECONDS) {
              holdSec = 0;
              targetProgress = 0;
            }
          }
          displayProgress = targetProgress;
          applyProgress(displayProgress);
        } else if (fullAmbient && displayProgress !== targetProgress) {
          if (Math.abs(targetProgress - displayProgress) <= 0.0005) {
            displayProgress = targetProgress;
          } else {
            const ease = 1 - Math.exp(-dt * 12);
            displayProgress += (targetProgress - displayProgress) * ease;
            if (Math.abs(targetProgress - displayProgress) <= 0.0005) {
              displayProgress = targetProgress;
            }
          }
          applyProgress(displayProgress);
        }

        if (fullAmbient) {
          const k = 1 - Math.pow(1 - 0.06, dt * 60);
          curYaw += (targetYaw - curYaw) * k;
          curPitch += (targetPitch - curPitch) * k;

          U.uAmbient.value = 0.35 + liveSec;
          U.uScanY.value = 0.56 * Math.sin(liveSec * 0.45);
          U.uScanAlpha.value = 1.0;
          scanRing.visible = true;
          scanRing.position.y = U.uScanY.value;
          const rScale = Math.max(0.52, Math.sqrt(Math.max(0.15, 1 - (U.uScanY.value / 0.74) ** 2)));
          scanRing.scale.setScalar(rScale);
        } else {
          curYaw = curPitch = 0;
          U.uAmbient.value = 0;
          U.uScanAlpha.value = 0;
          U.uScanY.value = 0;
          scanRing.visible = false;
        }

        placeCamera(displayProgress);
        eeg.draw(displayProgress, fullAmbient || autoPlaying ? liveSec : 0);
        renderNow();
      } else {
        lastFrameTime = 0;
        if (dirty && ready && visible) renderNow();
      }
    } finally {
      inFrame = false;
    }
    scheduleFrame();
  }

  function onPointerMove(e) {
    if (!finePointerMq.matches || isReduced || isStill) return;
    const r = el.viewport.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const nx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    const ny = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    targetYaw = nx * 5.5;
    targetPitch = -ny * 3.5;
  }

  function onPointerLeave() {
    targetYaw = 0;
    targetPitch = 0;
  }

  el.viewport.addEventListener('pointermove', onPointerMove, { passive: true });
  el.viewport.addEventListener('pointerleave', onPointerLeave, { passive: true });
  el.canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameTime = 0;
  });
  el.canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    lastFrameTime = 0;
    resize();
    dirty = true;
    scheduleFrame();
  });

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
    U.uCascadeEnd.value = cascadeEnd;
    const shell = buildShell(merged);
    const [lines, somas] = buildNeuronObjects(data);
    scene.add(lines, somas, shell);
    const raycastMesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    world = { pads: [buildPad(raycastMesh, 1), buildPad(raycastMesh, -1)], data };
    ready = true;
    el.loading.hidden = true;
    applyProgress(displayProgress);
    renderNow();
    scheduleFrame();
    window.__hero = { setProgress: (t) => setProgress(t, { immediate: true }), renderNow, usedFallback, stats: data.stats };
    return { usedFallback, stats: data.stats };
  }

  new ResizeObserver(() => { resize(); scheduleFrame(); }).observe(el.viewport);
  new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    lastFrameTime = 0;
    if (visible) {
      dirty = true;
      scheduleFrame();
    }
  }, { rootMargin: '200px' }).observe(el.viewport);

  resize();
  scheduleFrame();
  const readyPromise = start().catch((err) => {
    console.error(err);
    el.loading.textContent = 'The 3D scene could not start: ' + (err && err.message ? err.message : err) + '. WebGL may be off. The rest of the page works.';
    el.loading.hidden = false;
    return { error: String(err) };
  });
  return {
    setProgress,
    resize,
    ready: readyPromise,
    setReduced,
    setAutoPlay,
    toggleAutoPlay,
    get progress() { return targetProgress; },
    get displayProgress() { return displayProgress; },
    get autoPlaying() { return autoPlaying; },
  };
}

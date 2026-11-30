/**
 * Shaders. Colours follow the brief: ink #0b0f14, bone-white, copper #c0764a
 * for neurons and active signal, a brighter warm white for pulses. Glow is on
 * the pulses only.
 */

// ---------------------------------------------------------------- the glass shell
export const shellVertex = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

// Additive and order independent, so no depth sorting is needed: faint body,
// brighter fresnel rim, extra brightness in the creases so the folds read.
export const shellFragment = /* glsl */ `
  uniform float uShell;
  uniform vec3 uTint;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vViewDir);
    float facing = clamp(abs(dot(n, v)), 0.0, 1.0);
    float rim = pow(1.0 - facing, 3.0);
    float light = 0.5 + 0.5 * dot(n, normalize(vec3(-0.35, 0.8, 0.55)));
    float crease = clamp(length(fwidth(n)) * 5.0, 0.0, 1.0);
    float body = 0.012 + 0.020 * light;
    float side = gl_FrontFacing ? 1.0 : 0.4;
    // Many surfaces overlap (deep folds, front and back faces), so every term is small.
    float a = (body + 0.11 * rim + 0.045 * crease) * side;
    gl_FragColor = vec4(uTint * a * (0.35 + 0.65 * uShell), 1.0);
  }
`;

// ---------------------------------------------------------------- neuron branches
// One instanced quad per segment, expanded in screen space so the width can
// grow where a pulse passes. Max blending: overlapping joints do not brighten.
const pulseFn = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uPulseW;
  float pulseAt(float dist, float fire, float kind) {
    // axon: pulse runs out from the soma after the neuron fires.
    // dendrite: pulse runs in toward the soma and arrives when it fires.
    float s = kind > 0.5 ? uSpeed * (uTime - fire) : uSpeed * (fire - uTime);
    float x = (dist - s) / uPulseW;
    return exp(-x * x);
  }
  // 0 before the pulse has passed this point, 1 after (axon trail / dendrite after firing)
  float litAt(float dist, float fire, float kind) {
    if (kind > 0.5) {
      float s = uSpeed * (uTime - fire);
      return smoothstep(0.0, 0.1, s - dist);
    }
    return smoothstep(fire - 0.05, fire + 0.2, uTime);
  }
`;

export const branchVertex = /* glsl */ `
  attribute vec2 aCorner;   // x: 0 = start end, 1 = finish end; y: side -1 / +1
  attribute vec3 aA;
  attribute vec3 aB;
  attribute vec2 aDist;
  attribute vec3 aMeta;     // fire time, kind (0 dendrite, 1 axon), random
  uniform vec2 uRes;
  uniform float uPx;
  uniform float uFade;
  varying float vSide;
  varying float vDist;
  varying vec3 vMeta;
  varying float vFade;
  ${pulseFn}
  void main() {
    vec4 cA = projectionMatrix * modelViewMatrix * vec4(aA, 1.0);
    vec4 cB = projectionMatrix * modelViewMatrix * vec4(aB, 1.0);
    vec2 sA = cA.xy / cA.w * uRes * 0.5;
    vec2 sB = cB.xy / cB.w * uRes * 0.5;
    vec2 d = sB - sA;
    float l = length(d);
    d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
    vec2 nrm = vec2(-d.y, d.x);
    float t = aCorner.x;
    float dist = mix(aDist.x, aDist.y, t);
    float p = pulseAt(dist, aMeta.x, aMeta.y);
    float w = uPx * (1.0 + 2.4 * p);
    vec4 c = mix(cA, cB, t);
    vec2 off = nrm * aCorner.y * w + d * (t * 2.0 - 1.0) * w;
    c.xy += off / (uRes * 0.5) * c.w;
    gl_Position = c;
    vSide = aCorner.y;
    vDist = dist;
    vMeta = aMeta;
    // each neuron fades in at its own moment
    vFade = smoothstep(0.0, 1.0, uFade * 1.6 - aMeta.z * 0.6);
  }
`;

export const branchFragment = /* glsl */ `
  uniform vec3 uCopper;
  uniform vec3 uPulse;
  varying float vSide;
  varying float vDist;
  varying vec3 vMeta;
  varying float vFade;
  ${pulseFn}
  void main() {
    float p = pulseAt(vDist, vMeta.x, vMeta.y);
    float lit = litAt(vDist, vMeta.x, vMeta.y);
    float base = 0.15 + 0.3 * lit;
    float edge = 1.0 - smoothstep(0.3, 1.0, abs(vSide));
    float core = 1.0 - smoothstep(0.1, 1.0, abs(vSide));
    vec3 col = uCopper * base * core;
    col += mix(uCopper, uPulse, 0.6) * p * 0.95 * edge;
    gl_FragColor = vec4(col * vFade, 1.0);
  }
`;

// ---------------------------------------------------------------- somas
export const somaVertex = /* glsl */ `
  attribute vec3 aMeta;     // fire time, world size, random
  uniform float uTime;
  uniform float uPointScale;
  uniform float uFade;
  varying float vFlash;
  varying float vLit;
  varying float vFade;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float since = uTime - aMeta.x;
    vFlash = since > 0.0 ? exp(-since / 0.5) : 0.0;
    vLit = smoothstep(aMeta.x - 0.05, aMeta.x + 0.2, uTime);
    vFade = smoothstep(0.0, 1.0, uFade * 1.6 - aMeta.z * 0.6);
    gl_PointSize = max(2.0, uPointScale * aMeta.y / -mv.z * (1.0 + 1.1 * vFlash));
  }
`;

export const somaFragment = /* glsl */ `
  uniform vec3 uCopper;
  uniform vec3 uPulse;
  varying float vFlash;
  varying float vLit;
  varying float vFade;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    float core = 1.0 - smoothstep(0.45, 0.9, r);
    float halo = (1.0 - smoothstep(0.0, 1.0, r)) * vFlash * 0.28;
    vec3 col = uCopper * (0.3 + 0.35 * vLit) * core;
    col += mix(uCopper, uPulse, 0.65) * (core * vFlash * 0.75 + halo);
    gl_FragColor = vec4(col * vFade, 1.0);
  }
`;

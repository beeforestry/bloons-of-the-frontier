import * as THREE from 'three';

/** t143: soft, slowly drifting procedural clouds for the first-person sky on El Morro + Isla de Cabras.
 *  One extra transparent dome inside the sky dome (1 draw call), domain-warped value-noise FBM, lit by the sun
 *  direction (bright sun side, warm silver lining, shaded undersides), fading into the horizon haze. No textures. */
const VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
uniform float uTime, uOct;
uniform vec3 uSun, uLit, uShade, uHor;
varying vec3 vDir;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 5; i++) { if (float(i) >= uOct) break; v += a * noise(p); s += a; p = p * 2.07 + vec2(1.7, 9.2); a *= 0.5; }
  return v / s;
}
// cloud density at a point on the virtual cloud plane
float dens(vec2 p) {
  vec2 w = vec2(fbm(p * 0.6 + vec2(uTime * 0.013, 0.0)), fbm(p * 0.6 + vec2(5.2, 1.3) - uTime * 0.009));
  vec2 q = p + (w - 0.5) * 1.1 + vec2(uTime * 0.02, uTime * 0.008);
  float n = fbm(q);
  float cov = smoothstep(0.36, 0.64, fbm(p * 0.28 + vec2(3.7, 8.1) + uTime * 0.006)); // large cloud banks with clear blue gaps
  float d = smoothstep(0.58 - 0.24 * cov, 0.70 - 0.12 * cov, n) * smoothstep(0.0, 0.35, cov);
  d *= 0.78 + 0.22 * noise(q * 4.3 + w * 2.0); // small billowy detail on the edges
  return d;
}
void main() {
  vec3 d = normalize(vDir);
  float up = d.y;
  if (up < 0.015) discard;
  vec2 p = d.xz / (up + 0.22) * 1.9;
  float c = dens(p);
  float hor = smoothstep(0.03, 0.26, up);
  float a = c * hor * 0.92;
  if (a < 0.004) discard;
  // lighting: sample density a step toward the sun -> sun-facing edges glow, far side is shaded
  vec2 sp = normalize(uSun.xz + vec2(1e-4)) * 0.10;
  float cs = dens(p + sp);
  float lit = clamp(0.55 + (c - cs) * 1.6, 0.0, 1.0);
  float sunAmt = pow(max(dot(d, uSun), 0.0), 3.0);
  vec3 col = mix(uShade, uLit, lit);
  col = mix(col, uLit * vec3(1.04, 1.0, 0.94), sunAmt * 0.35);
  // silver lining: thin edges facing the sun catch warm light
  float edge = smoothstep(0.05, 0.45, c) * (1.0 - smoothstep(0.55, 0.95, c));
  col += vec3(1.0, 0.86, 0.66) * edge * sunAmt * 0.9;
  // thicker cores a touch darker on the underside
  col = mix(col, uShade, smoothstep(0.7, 1.0, c) * 0.25);
  col = mix(uHor, col, hor);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function cloudDome(sunDir: THREE.Vector3, quality: 'high' | 'medium' | 'low', look: { cloud: number; shade: number; hor: number } | null = null) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
    uniforms: {
      uTime: { value: 0 }, uOct: { value: quality === 'low' ? 3 : 5 }, uSun: { value: sunDir.clone().normalize() },
      uLit: { value: new THREE.Color(look?.cloud ?? 0xfff8ee) }, uShade: { value: new THREE.Color(look?.shade ?? 0x9fb0c2) }, uHor: { value: new THREE.Color(look?.hor ?? 0xdde4df) },
    },
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(345, 40, 20), mat);
  m.name = 'clouds'; m.userData.treatAsOpaque = true; /* (aoThrift.ts: no contact shadow up there) */ m.renderOrder = -1; m.frustumCulled = false;
  m.userData.tick = (dt: number) => { mat.uniforms.uTime.value += dt; };
  m.userData.time = () => mat.uniforms.uTime.value as number;
  m.userData.setLow = () => { mat.uniforms.uOct.value = 3; };
  return m;
}

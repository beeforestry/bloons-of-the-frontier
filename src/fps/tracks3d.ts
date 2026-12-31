// The marks of game/tracks.ts in first person: one flat patch each, laid on the slope, all of them in one draw call. The shapes are the map's
// (render/trackArt.ts), lit here by the real sun, and they only darken or brighten the ground under them, so they fit sand, lawn, day and
// night without knowing its colour. Fading runs on the graphics chip: a mark is written once, when it is made.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import { CELLS, trackAtlas } from '../render/trackArt';
import { standH, floorH } from '../data/terrain';

const LIFT = 0.035;
const VERT = /* glsl */`
attribute vec4 iAt; attribute vec4 iSize; attribute vec4 iAge; attribute vec4 iEdge;
uniform float uTime, uOldest, uFar; varying vec2 vUv; varying float vA; varying vec3 vSun; uniform vec3 uSun;
void main() {
  float q = (uTime - iAge.x) / iAge.y, a = iAge.z * (q < 0.3 ? 1.0 : 1.0 - pow(max(0.0, (q - 0.3) / 0.7), 1.3)) * clamp((iAge.w - uOldest) / uFar, 0.0, 1.0);
  float c = cos(iAt.w), s = sin(iAt.w); vec2 p = position.xy; // x: to its right, y: 1 = front
  vec3 w = vec3(iAt.x + c * p.y * iSize.y - s * p.x * iSize.x, 0.0, iAt.z + s * p.y * iSize.y + c * p.x * iSize.x);
  vec2 t = p * 0.5 + 0.5; float edge = mix(mix(iEdge.x, iEdge.y, t.x), mix(iEdge.z, iEdge.w, t.x), t.y); w.y = iAt.y + (abs(p.x) + abs(p.y) < 0.01 ? 0.0 : edge);
  float d = distance(cameraPosition, w); w.y += ${LIFT.toFixed(3)} + d * 0.0022; a *= 1.0 - smoothstep(iSize.w * 0.6, iSize.w, d);
  vA = a; vUv = vec2((iSize.z + t.x) / ${CELLS.toFixed(1)}, 1.0 - t.y);
  vSun = vec3(-s * uSun.x + c * uSun.z, -(c * uSun.x + s * uSun.z), uSun.y); // as the picture sees it: right, back, up
  gl_Position = q >= 1.0 || q < 0.0 || a < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FRAG = /* glsl */`
uniform sampler2D uMap; uniform float uSoft; varying vec2 vUv; varying float vA; varying vec3 vSun;
void main() {
  vec4 t = texture2D(uMap, vUv); vec2 g = (t.xy * 255.0 - 128.0) / 90.0; vec3 s = normalize(vec3(vSun.xy, max(vSun.z, 0.38)));
  float lit = max(0.0, dot(vec3(g, 1.0), s)) / length(vec3(g, 1.0)) / s.z, k = t.a * vA;
  vec3 m = vec3(mix(1.0, clamp(lit, 0.35, 1.55), uSoft)) * mix(vec3(1.0), vec3(0.66, 0.6, 0.52), t.b);
  gl_FragColor = vec4(mix(vec3(1.0), m, k) * 0.5, 1.0); // the ground x 2 x this
}`;

export class Tracks3d {
  readonly mesh: THREE.Mesh; private geo = new THREE.InstancedBufferGeometry(); private mat: THREE.ShaderMaterial | null = null; private done = 0; private wiped = 0; private A: THREE.InstancedBufferAttribute[] = [];
  /** `far` = metres until a boot's print is too small to see; bigger marks show further away. */
  constructor(private g: Game, scene: THREE.Scene, private sun: THREE.Vector3, private far = 45) {
    const cap = g.tracks.cap, P = new THREE.PlaneGeometry(2, 2, 2, 2); this.geo.index = P.index; this.geo.setAttribute('position', P.attributes.position);
    for (const n of ['iAt', 'iSize', 'iAge', 'iEdge']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(n, a); this.A.push(a); }
    this.geo.instanceCount = 0; this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ visible: false })); this.mesh.name = 'tracks'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = -6; this.mesh.raycast = () => {}; scene.add(this.mesh);
    this.done = Math.max(0, g.tracks.n - cap); this.wiped = g.tracks.wiped;
  }
  private ready(): boolean {
    if (this.mat) return true; const at = trackAtlas(); if (!at) return false;
    const t = new THREE.DataTexture(at.data, at.w * CELLS, at.h, THREE.RGBAFormat); t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uMap: { value: t }, uTime: { value: 0 }, uOldest: { value: 0 }, uFar: { value: this.g.tracks.cap * 0.15 }, uSun: { value: this.sun }, uSoft: { value: 0.8 } },
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.mesh.material = this.mat; return true;
  }
  /** Lay what is new (at most `most` a frame: after a while on the map there can be thousands). `sunK` = how sharp the light is, 0..1. */
  update(sunK = 1, most = 120) {
    const T = this.g.tracks, cap = T.cap; if (!T.n || !this.ready()) return; if (T.wiped !== this.wiped) { this.wiped = T.wiped; for (let i = Math.max(0, T.n - cap); i < this.done; i++) if (T.life[i % cap] <= 0) this.lay(i); }
    this.done = Math.max(this.done, T.n - cap); const end = Math.min(T.n, this.done + most); for (; this.done < end; this.done++) this.lay(this.done);
    const u = this.mat!.uniforms; u.uTime.value = T.time; u.uOldest.value = T.n > cap ? T.n - cap : -1e6; u.uSoft.value = 0.35 + 0.5 * sunK; this.geo.instanceCount = Math.min(this.done, cap); this.mesh.visible = true;
  }
  private lay(i: number) {
    const T = this.g.tracks, m = this.g.map, S = m.mpp ?? 0.05, k = i % T.cap, p = T.kind[k]!, x = T.x[k], y = T.y[k], a = T.ang[k], c = Math.cos(a), s = Math.sin(a), hw = p.wid / 2, hl = (p.gap / 2) * (p.cell === 7 ? 1 : 1.03), Y = floorH(m, x, y), [at, size, age, edge] = this.A;
    // under water or up on something it can't lie on the ground
    const dry = T.life[k] > 0 && Math.abs(standH(m, x, y) - Y) < 0.05, h = (rx: number, f: number) => { const d = floorH(m, x + (c * f * hl - s * rx * hw) / S, y + (s * f * hl + c * rx * hw) / S) - Y, lim = 0.7 * Math.hypot(hl, hw); return Math.max(-lim, Math.min(lim, d)); };
    at.setXYZW(k, x * S, Y, y * S, a); size.setXYZW(k, hw, hl, p.cell, this.far * (p.wid > 3 ? 2.4 : p.wid > 1.2 ? 1.6 : 1)); age.setXYZW(k, T.at[k], dry ? T.life[k] : 0.001, T.a[k], i); if (dry) edge.setXYZW(k, h(-1, -1), h(1, -1), h(-1, 1), h(1, 1));
    for (const q of this.A) { q.addUpdateRange(k * 4, 4); q.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); (this.mat?.uniforms.uMap.value as THREE.Texture | undefined)?.dispose(); this.mat?.dispose(); }
}

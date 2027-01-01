// Spent cartridge cases in first person (t272): the list of game/casings.ts as small turned brass, one draw call a kind, a soft shadow under each.
// The ones out of your own gun start in front of the gun as it is held (layer 1, like the gun) and become part of the world a third of a second later.
// How a case comes to rest is worked out once, when it is thrown; only what is near enough to be seen is drawn.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import { CASES, Case, fallOf, flyAt, type Fall } from '../game/casings';
import { standH } from '../data/terrain';

/** Seconds that a case out of your own gun is drawn with the gun. */
const WITH_GUN = 0.32;
const STEEL = new Set<Case>([Case.Steel]);
/** Turned on a lathe, foot at -x: rim, groove, body, shoulder, neck, and a dark way in. */
function turned(c: Case, seg: number): THREE.BufferGeometry {
  const { len: L, r, neck } = CASES[c], m = r * neck, pts: [number, number][] = [[0, 0], [r * 1.06, 0], [r * 1.06, L * 0.035], [r * 0.84, L * 0.045], [r * 0.84, L * 0.075], [r, L * 0.1], ...(neck < 0.95 ? [[r * 0.97, L * 0.66], [m, L * 0.76]] as [number, number][] : []), [m, L], [m * 0.84, L], [m * 0.8, L * 0.8], [0, L * 0.78]];
  const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y - L / 2)), seg).toNonIndexed(); g.computeVertexNormals(); const n = g.attributes.position.count, col = new Float32Array(n * 3), p = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i) + L / 2, z = p.getZ(i), q = Math.hypot(x, z), inside = y > L * 0.77 && q < m * 0.9, k = inside ? 0.06 : y > L * 0.94 ? 0.55 : y < L * 0.08 && q < r * 0.9 ? 0.5 : 1; col.set([k, k, k], i * 3);
    if (q > 1e-5 && Math.abs(N.getY(i)) < 0.8 && !inside) { const ny = N.getY(i), h = Math.sqrt(1 - ny * ny); N.setXYZ(i, (x / q) * h, ny, (z / q) * h); } } // round, not faceted
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); return g.rotateZ(-Math.PI / 2);
}
const SHADE_V = /* glsl */`attribute float iA; varying vec2 vP; varying float vA; void main() { vP = position.xz * 2.0; vA = iA; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const SHADE_F = /* glsl */`varying vec2 vP; varying float vA; void main() { float d = length(vP), a = vA * smoothstep(1.0, 0.25, d); if (a < 0.01) discard; gl_FragColor = vec4(0.02, 0.016, 0.012, a); }`;

const D = new THREE.Object3D(), UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), fall = {} as Fall, at = { d: 0, z: 0 };
export class Casings3d {
  /** every kind that is about; lying and flying */ private sets = new Map<Case, THREE.InstancedMesh>(); /** in front of the gun in your hands */ readonly mine: THREE.InstancedMesh; private mineKind = -1; private mats = new Map<boolean, THREE.MeshStandardMaterial>(); private shade: THREE.InstancedMesh; private shadeA: THREE.InstancedBufferAttribute;
  private done = 0; private wiped = 0; /** height (m) it falls through to where it lands, the ground there, how fast it goes out (0 when a wall is in the way) */ private h: Float32Array; private gy: Float32Array; private v: Float32Array; private rest: Float32Array; /** its matrix once it lies still */ private lie: Float32Array; private laid: Uint8Array; private wet: Uint8Array;
  /** how many are drawn (tests) */ shown = 0; flying = 0;
  /** `most` = drawn at once; `far` = metres until a rifle's case is too small to see. */
  constructor(private g: Game, private scene: THREE.Scene, private sun: THREE.Vector3, private lean: boolean, private most = lean ? 140 : 480, private far = lean ? 11 : 20) {
    const cap = g.brass.cap; this.h = new Float32Array(cap); this.gy = new Float32Array(cap); this.v = new Float32Array(cap); this.rest = new Float32Array(cap); this.lie = new Float32Array(cap * 16); this.laid = new Uint8Array(cap); this.wet = new Uint8Array(cap); this.done = Math.max(0, g.brass.n - cap); this.wiped = g.brass.wiped;
    this.mine = new THREE.InstancedMesh(turned(Case.Rifle, 10), this.mat(false), 24); this.mineKind = Case.Rifle; this.mine.count = 0; this.mine.frustumCulled = false; this.mine.layers.set(1); this.mine.name = 'casings_hand'; this.mine.raycast = () => {}; scene.add(this.mine);
    const q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.shadeA = new THREE.InstancedBufferAttribute(new Float32Array(this.most), 1); this.shadeA.setUsage(THREE.DynamicDrawUsage); q.setAttribute('iA', this.shadeA);
    this.shade = new THREE.InstancedMesh(q, new THREE.ShaderMaterial({ vertexShader: SHADE_V, fragmentShader: SHADE_F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, toneMapped: false }), this.most); this.shade.count = 0; this.shade.frustumCulled = false; this.shade.renderOrder = -5; this.shade.name = 'casings_shade'; this.shade.raycast = () => {}; scene.add(this.shade);
  }
  private mat(steel: boolean) { let m = this.mats.get(steel); if (!m) this.mats.set(steel, (m = new THREE.MeshStandardMaterial({ color: steel ? 0x96794c : 0xc2a062, metalness: steel ? 0.5 : 0.86, roughness: steel ? 0.48 : 0.27, emissive: steel ? 0x0c0905 : 0x150e05, vertexColors: true, envMapIntensity: 1.1 }))); return m; }
  private set(c: Case): THREE.InstancedMesh {
    let m = this.sets.get(c); if (m) return m; m = new THREE.InstancedMesh(turned(c, this.lean ? 6 : c >= Case.Flak ? 13 : 8), this.mat(STEEL.has(c)), this.most); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = c >= Case.Flak && !this.lean; m.name = 'casings_' + c; m.raycast = () => {}; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); this.sets.set(c, m); return m;
  }
  /** Where number i comes to rest. */
  private lay(i: number) {
    const B = this.g.brass, m = this.g.map, S = m.mpp ?? 0.05, k = i % B.cap, c = B.kind[k] as Case, C = CASES[c], from = standH(m, B.fx[k], B.fy[k]), ca = Math.cos(B.way[k]), sa = Math.sin(B.way[k]); let v = B.v[k], x = 0, y = 0, gy = from, h = B.up[k];
    for (let n = 0; n < 3; n++) { fallOf(h, v, B.vz[k], C.hop, fall); x = B.x[k] + (ca * fall.far) / S; y = B.y[k] + (sa * fall.far) / S; gy = standH(m, x, y); if (gy > from + Math.min(0.7, B.up[k] * 0.8)) { v = 0.1; gy = from; h = B.up[k]; continue; } h = Math.max(0.05, B.up[k] + from - gy); } // (a wall in the way: it drops at its foot)
    fallOf(h, v, B.vz[k], C.hop, fall); x = B.x[k] + (ca * fall.far) / S; y = B.y[k] + (sa * fall.far) / S; this.h[k] = h; this.gy[k] = gy; this.v[k] = v; this.rest[k] = fall.rest; this.wet[k] = m.terrain && gy <= m.terrain.water + 0.06 ? 1 : 0;
    const e = 0.14 / S, lim = (q: number) => Math.max(-0.11, Math.min(0.11, q)); N.set(lim(standH(m, x - e, y) - standH(m, x + e, y)), 0.28, lim(standH(m, x, y - e) - standH(m, x, y + e))).normalize();
    D.position.set(x * S, gy, y * S).addScaledVector(N, C.r); D.quaternion.setFromUnitVectors(UP, N).multiply(Q.setFromAxisAngle(UP, -B.ang[k])); D.scale.setScalar(1); D.updateMatrix(); D.matrix.toArray(this.lie, k * 16); this.laid[k] = 1;
  }
  /** `low` = how dark the shadows are, 0..1 (soft light, night). */
  update(cam: THREE.Camera, low = 1) {
    const B = this.g.brass, cap = B.cap; if (!B.n) return; if (B.wiped !== this.wiped) { this.wiped = B.wiped; this.done = Math.max(0, B.n - cap); } // the ground changed: look again where they lie
    this.done = Math.max(this.done, B.n - cap); for (let n = 0; this.done < B.n && n < 200; n++) this.lay(this.done++);
    const S = this.g.map.mpp ?? 0.05, px = cam.position.x, pz = cam.position.z, s = this.sun, sl = Math.min(2.2, Math.hypot(s.x, s.z) / Math.max(0.2, s.y)), sh = Math.hypot(s.x, s.z) || 1, sx = (-s.x / sh) * sl, sz = (-s.z / sh) * sl, cnt = [0, 0, 0, 0, 0, 0]; let shown = 0, mine = 0, air = 0; const near = this.far * this.far;
    for (let i = this.done - 1, end = Math.max(0, B.n - cap); i >= end && shown < this.most; i--) { const k = i % cap; if (B.life[k] <= 0) continue; const c = B.kind[k] as Case, big = c >= Case.Flak, reach = big ? this.far * 3.5 : c === Case.Heavy ? this.far * 1.6 : this.far, t = B.time - B.at[k], still = t >= this.rest[k], o = k * 16, L = this.lie, dx = L[o + 12] - px, dz = L[o + 14] - pz, d2 = dx * dx + dz * dz; if (d2 > reach * reach && d2 > near) continue;
      const f = B.fade(i); if (f < 0.02) continue; const C = CASES[c], edge = Math.min(1, Math.max(0, (1 - Math.sqrt(d2) / reach) / 0.15)); let z = 0;
      if (still) { if (this.wet[k]) continue; M.fromArray(L, o); if (f < 1 || edge < 1) { const q = (0.55 + 0.45 * f) * edge, e = M.elements; for (let a = 0; a < 11; a++) e[a] *= q; e[13] -= C.r * (1 - f) * 2.3; } } // it sinks into the ground at last
      else { fallOf(this.h[k], this.v[k], B.vz[k], C.hop, fall); if (this.wet[k] && t > fall.t1) continue; flyAt(fall, t, this.h[k], this.v[k], B.vz[k], C.hop, at); z = at.z; const w = this.rest[k] - t, ca = Math.cos(B.way[k]), sa = Math.sin(B.way[k]);
        D.position.set(B.x[k] * S + ca * at.d, this.gy[k] + z + C.r, B.y[k] * S + sa * at.d); D.rotation.set(0, -B.ang[k] + B.spin[k] * 0.3 * w, B.spin[k] * w, 'YXZ'); const own = B.own[k] && t < WITH_GUN; D.scale.setScalar(own ? 0.3 + 0.7 * (t / WITH_GUN) : 1); D.updateMatrix(); air++;
        if (own) { if (this.mineKind !== c) { this.mine.geometry.dispose(); this.mine.geometry = turned(c, 10); this.mine.material = this.mat(STEEL.has(c)); this.mineKind = c; } if (mine < 24) this.mine.setMatrixAt(mine++, D.matrix); continue; } M.copy(D.matrix); }
      const m = this.set(c); m.setMatrixAt(cnt[c]++, M); // its shadow: under it, away from the sun, softer and paler the higher it is
      const e = M.elements, q = 1 + z * 1.3, drop = C.r + z; D.position.set(e[12] + sx * drop, this.gy[k] + 0.006, e[14] + sz * drop); if (still) { N.set(L[o + 4], L[o + 5], L[o + 6]); D.quaternion.setFromUnitVectors(UP, N).multiply(Q.setFromAxisAngle(UP, -B.ang[k])); D.position.y = e[13] - C.r * 0.9; } else D.rotation.set(0, -B.ang[k] + B.spin[k] * 0.3 * (this.rest[k] - t), 0);
      D.scale.set(C.len * 1.4 * q, 1, C.r * 5 * q); D.updateMatrix(); this.shade.setMatrixAt(shown, D.matrix); this.shadeA.setX(shown, (0.85 * low * f * edge) / (q * q)); shown++; }
    for (const [c, m] of this.sets) { m.count = cnt[c]; m.visible = m.count > 0; if (m.count) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; } }
    this.mine.count = mine; this.mine.visible = mine > 0; if (mine) this.mine.instanceMatrix.needsUpdate = true;
    this.shade.count = shown; this.shade.visible = shown > 0; if (shown) { const a = this.shade.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, shown * 16); a.needsUpdate = true; this.shadeA.clearUpdateRanges(); this.shadeA.addUpdateRange(0, shown); this.shadeA.needsUpdate = true; } this.shown = shown; this.flying = air;
  }
  dispose() { for (const m of [...this.sets.values(), this.mine, this.shade]) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } for (const m of this.mats.values()) m.dispose(); (this.shade.material as THREE.Material).dispose(); this.sets.clear(); }
}

// The gulls in first person: one draw call for the birds (their wings beat on the graphics card), one for their shadows, soft gull shapes that
// glide over sand, walls and water where the sun throws them.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import { gullMesh, Part, plume, WING_G, wingsAt } from '../game/gullPose';
import { standH } from '../data/terrain';
import { BEATS, CELL_M, paintGull, POSES, softShade } from '../render/gullArt';

const MOST = 48, /** a little bigger than life, or one wouldn't make them out from the ramparts */ BIG = 1.35, FAR = 420, SHADE_FAR = 130;
/** The feathers, painted by game/gullPose.ts: [x, y, w, h] of each part in a 256 x 128 picture. */
const AT: Record<Part, [number, number, number, number]> = { [Part.Top]: [0, 0, 128, 64], [Part.Under]: [128, 0, 128, 64], [Part.Body]: [0, 64, 128, 64], [Part.Tail]: [128, 64, 64, 64], [Part.Beak]: [192, 64, 64, 64] };
function feathers(): THREE.DataTexture {
  const d = new Uint8Array(256 * 128 * 4); for (const k of Object.keys(AT)) { const p = +k as Part, [x0, y0, w, h] = AT[p]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = plume(p, Math.max(0, Math.min(1, (x - 1.5) / (w - 4))), Math.max(0, Math.min(1, (y - 1.5) / (h - 4)))), o = ((y0 + y) * 256 + x0 + x) * 4; for (let i = 0; i < 3; i++) d[o + i] = c[i] * 255; d[o + 3] = 255; } }
  const t = new THREE.DataTexture(d, 256, 128, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function bird(fine: boolean): THREE.BufferGeometry {
  const m = gullMesh(fine), n = m.side.length, uv = new Float32Array(n * 2), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const [x, y, w, h] = AT[m.part[i] as Part]; uv[i * 2] = (x + 2 + m.uv[i * 2] * (w - 4)) / 256; uv[i * 2 + 1] = (y + 2 + m.uv[i * 2 + 1] * (h - 4)) / 128; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(m.side, 1)); g.setIndex(m.idx); return g;
}
const F = (v: number) => v.toFixed(4);
/** `bend` of game/gullPose.ts. */
const BEND_N = /* glsl */`
  float gD = position.z * aSide - ${F(WING_G.z0)}, gE = ${F(WING_G.len * WING_G.wrist)}, gQ = clamp((gD - gE + 0.06) / 0.12, 0.0, 1.0), gA = mix(iW.x, iW.y, gQ * gQ * (3.0 - 2.0 * gQ));
  if (aSide != 0.0) { float c = cos(gA), s = sin(gA), y = objectNormal.y, z = objectNormal.z; objectNormal.y = y * c + aSide * z * s; objectNormal.z = z * c - aSide * y * s; }`;
const BEND_P = /* glsl */`
  if (aSide != 0.0) { float arm = min(gD, gE), hand = max(gD - gE, 0.0), h = hand * (1.0 - 0.3 * iW.z); transformed.x -= hand * iW.z * 0.75; transformed.y += arm * sin(iW.x) + h * sin(iW.y); transformed.z = aSide * (${F(WING_G.z0)} + arm * cos(iW.x) + h * cos(iW.y)); }`;
const SHADE_V = /* glsl */`attribute vec2 iS; varying vec2 vU; varying float vA; void main() { vU = vec2((uv.x + iS.x) / ${F(POSES)}, uv.y); vA = iS.y; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const SHADE_F = /* glsl */`uniform sampler2D map; varying vec2 vU; varying float vA; void main() { float a = texture2D(map, vU).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(0.012, 0.018, 0.024, a); }`;

const D = new THREE.Object3D(), UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), Q = new THREE.Quaternion(), W = { a1: 0, a2: 0, fold: 0 };
export class Gulls3d {
  readonly mesh: THREE.InstancedMesh; readonly shade: THREE.InstancedMesh; private w: THREE.InstancedBufferAttribute; private s: THREE.InstancedBufferAttribute; private tex: THREE.Texture[] = [];
  /** how many are drawn, and how many shadows (tests) */ shown = 0; shadows = 0;
  constructor(private g: Game, scene: THREE.Scene, private sun: THREE.Vector3, lean: boolean) {
    const geo = bird(!lean); this.w = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3); this.w.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iW', this.w); const map = feathers(); this.tex.push(map);
    const mat = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.2 }); // (light shines through the feathers a little)
    mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSide; attribute vec3 iW;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + BEND_N).replace('#include <begin_vertex>', '#include <begin_vertex>' + BEND_P); }; mat.customProgramCacheKey = () => 'gull';
    this.mesh = new THREE.InstancedMesh(geo, mat, MOST); this.mesh.name = 'gulls'; const q = new THREE.PlaneGeometry(CELL_M, CELL_M).rotateX(-Math.PI / 2); this.s = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2); this.s.setUsage(THREE.DynamicDrawUsage); q.setAttribute('iS', this.s);
    const c = document.createElement('canvas'), M = 48; c.width = M * POSES; c.height = M; const x = c.getContext('2d')!; for (let i = 0; i < POSES; i++) softShade(x, paintGull(64, i, 0, true), 64, i * M, 0, M); const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; this.tex.push(t);
    this.shade = new THREE.InstancedMesh(q, new THREE.ShaderMaterial({ uniforms: { map: { value: t } }, vertexShader: SHADE_V, fragmentShader: SHADE_F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, toneMapped: false }), MOST); this.shade.name = 'gulls_shade'; this.shade.userData.treatAsOpaque = true; this.shade.renderOrder = 1; // after the sea
    for (const m of [this.mesh, this.shade]) { m.count = 0; m.visible = false; m.frustumCulled = false; m.raycast = () => {}; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
  }
  /** `low` = how dark the shadows are, 0..1 (soft light, night). */
  update(cam: THREE.Camera, low = 1) {
    const G = this.g.gulls, m = this.g.map, S = m.mpp ?? 0.05, cx = cam.position.x, cz = cam.position.z, sea = (m.terrain?.water ?? 0) + 0.05; G.look(cx, cz); G.advance(); let n = 0, k = 0; const s = this.sun, sy = Math.max(0.3, s.y), h = (x: number, z: number) => standH(m, x / S, z / S);
    for (const f of G.flocks) if (!f.gone) for (const b of f.birds) { const d = Math.hypot(b.x - cx, b.y - cz); if (d > FAR || n >= MOST) continue; const big = BIG * (0.92 + 0.16 * b.k);
      wingsAt(b.beat, b.amp, W); D.position.set(b.x, b.z + 0.05 * b.amp * -Math.sin(b.beat), b.y); D.rotation.set(b.bank, -b.ang, b.pitch, 'YZX'); D.scale.setScalar(big); D.updateMatrix(); this.mesh.setMatrixAt(n, D.matrix); this.w.setXYZ(n++, W.a1, W.a2, W.fold);
      if (low < 0.05 || d > SHADE_FAR * 1.3) continue; // where the sun throws its shadow: along the light to the ground, looked up twice because that isn't level
      let gy = h(b.x, b.y), t = Math.max(0, b.z - gy) / sy, x = b.x - s.x * t, z = b.y - s.z * t; for (let i = 0; i < 2; i++) { gy = h(x, z); t = Math.max(0, b.z - gy) / sy; x = b.x - s.x * t; z = b.y - s.z * t; } gy = h(x, z); const e = Math.hypot(x - cx, z - cz); if (e > SHADE_FAR) continue;
      const wet = gy <= sea + 0.02, r = 0.5, c = (v: number) => Math.max(-0.9, Math.min(0.9, v)); N.set(wet ? 0 : -c((h(x + r, z) - h(x - r, z)) / (2 * r)), 1, wet ? 0 : -c((h(x, z + r) - h(x, z - r)) / (2 * r))).normalize();
      D.position.set(x, gy + (wet ? 0.85 : 0.05), z); D.quaternion.setFromUnitVectors(UP, N).multiply(Q.setFromAxisAngle(UP, -b.ang)); D.scale.set(big, 1, big * Math.max(0.5, Math.cos(b.bank))); D.updateMatrix(); this.shade.setMatrixAt(k, D.matrix);
      this.s.setXY(k++, b.amp < 0.4 ? BEATS : ((Math.floor((b.beat / (Math.PI * 2)) * BEATS + 0.5) % BEATS) + BEATS) % BEATS, (wet ? 0.5 : 0.55) * low * Math.min(1, (SHADE_FAR - e) / 30)); }
    for (const [q, c, a] of [[this.mesh, n, this.w], [this.shade, k, this.s]] as const) { q.count = c; q.visible = c > 0; if (!c) continue; q.instanceMatrix.clearUpdateRanges(); q.instanceMatrix.addUpdateRange(0, c * 16); q.instanceMatrix.needsUpdate = true; a.needsUpdate = true; } this.shown = n; this.shadows = k;
  }
  dispose() { for (const m of [this.mesh, this.shade]) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); (m.material as THREE.Material).dispose(); } for (const t of this.tex) t.dispose(); }
}

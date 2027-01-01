// t285: the thick heart of the Beekeeper's smoke in first person: a bank of billows as high as a house, lit from above, that stands on the ground
// and hides the bugs in it. One instanced draw, back to front, and no download (render/billow.ts). Rules: game/veil.ts.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import { billow } from '../render/billow';

const MAX = 720, COLS = 2, FAR = 260;
let tex: THREE.CanvasTexture | null = null;
function atlas(n: number) {
  if (tex) return tex; const c = document.createElement('canvas'); c.width = c.height = n * COLS; const x = c.getContext('2d')!;
  for (let i = 0; i < COLS * COLS; i++) x.drawImage(billow(n, i + 21, [0.35, -0.85, 0.55], [108, 95, 82], [186, 170, 146], [248, 239, 220], 1.15), (i % COLS) * n, Math.floor(i / COLS) * n);
  tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
export class Veil3d {
  readonly mesh: THREE.InstancedMesh; private alpha: THREE.InstancedBufferAttribute; private cell: THREE.InstancedBufferAttribute; private D = new THREE.Object3D(); private col = new THREE.Color();
  private q: { x: number; y: number; z: number; s: number; a: number; r: number; v: number; d: number; c: number }[] = [];
  constructor(private scene: THREE.Scene, private high: boolean) {
    const geo = new THREE.PlaneGeometry(1, 1); this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); this.cell = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); geo.setAttribute('aA', this.alpha); geo.setAttribute('aC', this.cell);
    const mat = new THREE.MeshBasicMaterial({ map: atlas(high ? 160 : 96), transparent: true, depthWrite: false, fog: true });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aA; attribute float aC; varying float vA;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvA = aA; vMapUv = (uv + vec2(mod(aC, ${COLS}.0), floor(aC / ${COLS}.0))) / ${COLS}.0;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vA;');
    };
    mat.customProgramCacheKey = () => 'veil3d';
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX); this.mesh.name = 'veil'; this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.setColorAt(0, this.col.setScalar(1)); scene.add(this.mesh);
  }
  get live() { return this.mesh.count; }
  /** `thin`: how much of it a hive player sees (they look through their own smoke); `light`: how bright the hour is. */
  update(g: Game, S: number, cam: THREE.Camera, h: (x: number, y: number) => number, thin = 1, light = 1) {
    const Q = this.q; Q.length = 0; const C = cam.position;
    for (const v of g.veils.list) {
      const R = g.veils.reach(v) * S, X = v.x * S, Z = v.y * S, away = Math.hypot(X - C.x, Z - C.z); if (away > FAR + R) continue;
      const k = g.veils.thick(v) * thin, gone = 1 - Math.min(1, (v.dur - v.t) / 1.5), hit = Math.max(0, 1 - (g.time - v.hitAt) / 0.5), wide = 1 + 0.3 * gone + 0.1 * hit, gy = h(v.x, v.y);
      const n = Math.min(Math.round((this.high ? 34 : 20) * Math.max(0.8, Math.min(1.9, R / 11))), Math.floor(MAX / Math.max(1, g.veils.list.length))), tall = Math.min(4.6, 1.6 + R * 0.19);
      for (let i = 0; i < n; i++) {
        const u = Math.sqrt((i + 0.4) / n), a = i * 2.39996 + v.id * 1.7 + v.t * 0.05, d = R * 0.88 * u * wide, j = (i * 0.618) % 1, s = (3.6 + R * 0.2) * (0.8 + 0.45 * ((i * 0.37) % 1)) * (0.75 + 0.25 * Math.min(1, v.t * 1.2)) * (1 + 0.3 * gone);
        const x = X + Math.cos(a) * d + gone * gone * R * 0.35, z = Z + Math.sin(a) * d, lift = s * 0.2 + tall * (1 - u * u * 0.75) * j + 0.12 * Math.sin(v.t * 1.1 + i) + gone * 1.2, dx = x - C.x, dz = z - C.z;
        const ground = Math.hypot(x - X, z - Z) > 4 ? h(x / S, z / S) : gy, y = Math.max(ground, gy - 3) + lift, D = Math.hypot(dx, y - C.y, dz); // it lies on slopes
        Q.push({ x, y, z, s, a: k * Math.min(1, D / (s * 0.75)) * (1 - 0.3 * hit * u), r: Math.sin(i * 5.1 + v.id + v.t * 0.25) * 0.3, v: (i + v.id) % (COLS * COLS), d: D, c: (0.86 + 0.14 * Math.min(1, lift / 3.5)) * light });
      }
    }
    if (Q.length > 1) Q.sort((a, b) => b.d - a.d); const D = this.D, n = Math.min(MAX, Q.length);
    for (let i = 0; i < n; i++) { const p = Q[i]; D.position.set(p.x, p.y, p.z); D.quaternion.copy(cam.quaternion); D.rotateZ(p.r); D.scale.setScalar(p.s); D.updateMatrix(); this.mesh.setMatrixAt(i, D.matrix); this.mesh.setColorAt(i, this.col.setScalar(p.c)); this.alpha.setX(i, p.a); this.cell.setX(i, p.v); }
    this.mesh.count = n; this.mesh.visible = n > 0; if (!n) return; this.mesh.instanceMatrix.needsUpdate = this.alpha.needsUpdate = this.cell.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

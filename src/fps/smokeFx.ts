// t202: the Futuristic Beekeeper's smoke in first person: each cloud is a handful of soft billboards rolling outward from where he
// dropped it, plus a thin trail from the chimney on his back. One instanced draw for all of it.
import * as THREE from 'three';
import type { Game } from '../game/Game';

const MAX = 1000, COLS = [new THREE.Color(0xb3a284), new THREE.Color(0xa39c90), new THREE.Color(0x968f83), new THREE.Color(0xb8a683)];
const MINE = [new THREE.Color(0xd9a0cf), new THREE.Color(0xc48fc0), new THREE.Color(0xb583b4), new THREE.Color(0xe0b0d6)]; // t236: a charmed Beekeeper's smoke
let tex: THREE.CanvasTexture | null = null;
/** One billow of smoke: layered value noise eroding a round falloff (alpha reaches 0 well inside the quad), lit from above. */
function billow(): THREE.CanvasTexture {
  if (tex) return tex; const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!, im = x.createImageData(N, N);
  const h = (i: number, j: number, o: number) => { const v = Math.sin(i * 127.1 + j * 311.7 + o * 74.7) * 43758.5453; return v - Math.floor(v); }, sm = (t: number) => t * t * (3 - 2 * t);
  const vn = (u: number, v: number, o: number) => { const i = Math.floor(u), j = Math.floor(v), a = sm(u - i), b = sm(v - j); return (h(i, j, o) * (1 - a) + h(i + 1, j, o) * a) * (1 - b) + (h(i, j + 1, o) * (1 - a) + h(i + 1, j + 1, o) * a) * b; };
  const fbm = (u: number, v: number) => vn(u * 3, v * 3, 1) * 0.5 + vn(u * 6, v * 6, 2) * 0.27 + vn(u * 12, v * 12, 3) * 0.15 + vn(u * 24, v * 24, 4) * 0.08;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, v = (j + 0.5) / N, r = Math.hypot(u - 0.5, v - 0.5) * 2, n = fbm(u, v), up = fbm(u, v - 0.05), a = Math.min(1, Math.max(0, (1 - r * 1.08 - (1 - n) * 0.62 + 0.33) * 2.2)), l = Math.min(1, Math.max(0.6, 0.84 + (n - up) * 1.1 - (v - 0.5) * 0.3)), k = (j * N + i) * 4;
    im.data[k] = im.data[k + 1] = im.data[k + 2] = l * 255; im.data[k + 3] = a * Math.min(1, Math.max(0, (0.97 - r) * 5)) * 255;
  }
  x.putImageData(im, 0, 0); tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
export class SmokeFx {
  readonly mesh: THREE.InstancedMesh; private alpha: THREE.InstancedBufferAttribute; private trail: { x: number; y: number; z: number; t: number }[] = []; private trailT = 0; private D = new THREE.Object3D();
  constructor(scene: THREE.Scene, private per: number) {
    const geo = new THREE.PlaneGeometry(1, 1); this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); geo.setAttribute('aA', this.alpha);
    const mat = new THREE.MeshBasicMaterial({ map: billow(), transparent: true, depthWrite: false, fog: true });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aA; varying float vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vA;');
    };
    mat.customProgramCacheKey = () => 'smokefx';
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
  }
  get live() { return this.mesh.count; }
  update(g: Game, S: number, cam: THREE.Camera, dt: number, h: (x: number, y: number) => number, /** t240: the hive sees through its own smoke */ thin = 1) {
    let n = 0; const D = this.D, put = (x: number, y: number, z: number, s: number, a: number, spin: number, col: THREE.Color) => {
      if (n >= MAX || a <= 0.01) return; const near = Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z); // thin out right at the lens
      D.position.set(x, y, z); D.quaternion.copy(cam.quaternion); D.rotateZ(spin); D.scale.setScalar(s); D.updateMatrix(); this.mesh.setMatrixAt(n, D.matrix); this.mesh.setColorAt(n, col); this.alpha.setX(n, a * Math.min(1, near / (s * 0.6))); n++;
    };
    for (const c of g.smokeClouds) {
      const R = c.r * S, grow = Math.min(1, 0.3 + c.t * 0.9), k = Math.min(1, c.t / 0.5) * Math.min(1, (c.dur - c.t) / 1.4), gy = h(c.x, c.y), n1 = Math.round(this.per * Math.max(1, Math.min(this.per > 12 ? 4 : 2.6, (R / 6.5) ** 1.5))); // t224: a wide cloud gets more billows, not thinner ones
      for (let i = 0; i < n1; i++) { // low billows roll outward along the ground, a few climb in the middle; each sits high enough not to be cut by the ground
        const a = i * 2.39996 + c.x, u = Math.sqrt((i + 0.3) / n1), d = R * 0.85 * u * grow, x = c.x * S + Math.cos(a) * d, z = c.y * S + Math.sin(a) * d, j = (i * 0.37) % 1, s = Math.min(5 + Math.max(0, R - 14) * 0.22, R * 0.7) * (0.75 + 0.5 * j) * (0.55 + 0.45 * grow);
        put(x, gy + s * 0.3 + (1 - u * 0.6) * 1.5 * j + Math.min(10, c.t) * 0.13, z, s, k * (c.mine ? 1 : thin) * (1 - 0.15 * u), a + c.t * (i % 2 ? 0.16 : -0.13), (c.mine ? MINE : COLS)[i % 4]);
      }
    }
    this.trailT -= dt;
    if (this.trailT <= 0 && dt > 0) { this.trailT = 0.14; for (const e of g.enemies) if (e.alive && e.data.smoker && (e.x * S - cam.position.x) ** 2 + (e.y * S - cam.position.z) ** 2 < 1600) { const c = Math.cos(e.ang), s = Math.sin(e.ang); this.trail.push({ x: e.x * S - c * 0.42 - s * 0.08, y: h(e.x, e.y) + 2.0, z: e.y * S - s * 0.42 + c * 0.08, t: 0 }); } }
    for (const p of this.trail) { p.t += dt; put(p.x + Math.sin(p.t * 2 + p.z) * 0.1 * p.t, p.y + p.t * 0.45, p.z + Math.cos(p.t * 1.7 + p.x) * 0.1 * p.t, 0.22 + p.t * 0.55, 0.55 * (1 - p.t / 1.8), p.x * 9 + p.t, COLS[1]); }
    this.trail = this.trail.filter((p) => p.t < 1.8);
    this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.alpha.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

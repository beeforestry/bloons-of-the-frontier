// t251: hive nests in first person. The shape comes from nestMesh.ts; geometry is made once, two draw calls a nest and one for the shaft of
// light that shows where it is.
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import { NEST } from '../overrun/nests';
import type { RiftFx } from './rift3d';
import type { BloonMesh } from './bloonMesh';
import { nestMesh } from './nestMesh';
import { solidPart, type GlbPart } from './glbModels';

/** what throbs: the plain nest's own light, or the painted one's glow picture (t253) */
type Glow = THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
interface Nest { root: THREE.Group; glow: Glow; beam: THREE.Mesh; age: number; x: number; y: number; z: number; puff: number; hp: number; hit: number; used: boolean }
const geo = (m: BloonMesh, lit: boolean) => {
  const g = new THREE.BufferGeometry(), c = new THREE.Color(), col = new Float32Array(m.col.length); for (let i = 0; i < col.length; i += 3) c.setRGB(m.col[i], m.col[i + 1], m.col[i + 2], THREE.SRGBColorSpace).toArray(col, i);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3)); if (lit) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m.nor), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
};
export class Nests3d {
  private body: THREE.BufferGeometry; private light: THREE.BufferGeometry; private skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  private shaftG = new THREE.CylinderGeometry(0.22, 0.6, 30, 12, 1, true).translate(0, 15, 0); private shaft = new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  private nests = new Map<Enemy, Nest>();
  private twin: GlbPart | null = null;
  constructor(private scene: THREE.Scene) { const m = nestMesh(); this.body = geo(m.body, true); this.light = geo(m.glow, false); void solidPart('hive_nest').then((q) => { this.twin = q; }); }
  get busy() { return this.nests.size > 0; }
  private make(e: Enemy): Nest {
    const root = new THREE.Group(), tw = this.twin, a = new THREE.Mesh(tw?.geometry ?? this.body, this.skin), skin = this.twin ? (this.twin.material as THREE.MeshStandardMaterial).clone() : null, glow: Glow = skin ?? new THREE.MeshBasicMaterial({ vertexColors: true }), beam = new THREE.Mesh(this.shaftG, this.shaft); a.castShadow = a.receiveShadow = true; root.name = 'hive-nest'; root.rotation.y = e.uid * 1.3;
    if (skin) a.material = skin; root.add(a); if (!skin) root.add(new THREE.Mesh(this.light, glow)); this.scene.add(root, beam); return { root, glow, beam, age: 0, x: 0, y: 0, z: 0, puff: 0, hp: e.hp, hit: 0, used: true };
  }
  /** S = metres per map px; h = ground height. */
  sync(list: Enemy[], S: number, h: (x: number, y: number) => number, time: number, dt: number, fx: RiftFx) {
    for (const n of this.nests.values()) n.used = false;
    for (const e of list) {
      let n = this.nests.get(e); if (!n) this.nests.set(e, n = this.make(e)); n.used = true; n.age += dt; n.x = e.x * S; n.z = e.y * S; n.y = h(e.x, e.y);
      if (e.hp < n.hp - 0.5) n.hit = 1; n.hp = e.hp; n.hit = Math.max(0, n.hit - dt * 6);
      const k = THREE.MathUtils.smoothstep(n.age, 0, 1.3), life = e.hp / Math.max(1, e.maxHp), soon = e.ov.spawnT > 0 ? Math.max(0, 1 - Math.abs(e.ov.spawnT - 0.2)) : 0, beat = 0.5 + 0.5 * Math.sin(time * (2.2 + 3 * (1 - life)) + e.uid);
      n.root.position.set(n.x, n.y - (1 - k) * 1.6, n.z); const wide = 0.6 + 0.4 * k + 0.03 * n.hit + 0.02 * beat; n.root.scale.set(wide, (0.82 + 0.18 * life) * (0.5 + 0.5 * k) * (1 + 0.03 * beat + 0.1 * soon - 0.05 * n.hit), wide);
      { const lit = 0.75 + 0.4 * beat + 0.7 * soon + 0.8 * n.hit; if ('emissiveIntensity' in n.glow) n.glow.emissiveIntensity = 1.6 * lit; else n.glow.color.setScalar(lit); } n.beam.position.set(n.x, n.y + 0.9, n.z); n.beam.visible = k > 0.6;
      if (dt > 0 && (n.puff -= dt) <= 0) { // smoke from its mouth, thicker the worse it is hurt; earth flying while it opens
        n.puff = 0.22 + 0.25 * life; const a = Math.random() * 6.283; fx.puff(n.x + Math.cos(a) * 0.3, n.y + 1.3, n.z + Math.sin(a) * 0.3, life < 0.5 ? 0x33251e : 0x6a5238, 1 + (1 - life), 2, 1.9);
        if (n.age < 1.3) for (let i = 0; i < 3; i++) fx.burst(n.x + Math.cos(a + i * 2) * 1.5, n.y + 0.3, n.z + Math.sin(a + i * 2) * 1.5, 0x6b4d30, 5, 1.1);
      }
    }
    for (const [e, n] of this.nests) if (!n.used) { this.scene.remove(n.root, n.beam); n.glow.dispose(); this.nests.delete(e); if (e.hp <= 0 || !e.alive) this.burst(n, fx); }
  }
  private burst(n: Nest, fx: RiftFx) {
    fx.burst(n.x, n.y + 0.9, n.z, 0xffa53a, 46, 2.6); fx.burst(n.x, n.y + 0.7, n.z, 0x7a2a1c, 34, 2.2); fx.burst(n.x, n.y + 0.5, n.z, 0x4a3522, 26, 1.8);
    for (let i = 0; i < 9; i++) { const a = i * 0.7, r = NEST.blastM * (0.15 + 0.35 * ((i * 0.37) % 1)); fx.puff(n.x + Math.cos(a) * r, n.y + 0.7 + (i % 3) * 0.8, n.z + Math.sin(a) * r, i % 3 ? 0x3a2c24 : 0xffa04a, 3.2, 1.6, 1.5); }
  }
  dispose() { for (const n of this.nests.values()) { this.scene.remove(n.root, n.beam); n.glow.dispose(); } this.nests.clear(); for (const g of [this.body, this.light, this.shaftG]) g.dispose(); this.skin.dispose(); this.shaft.dispose(); }
}

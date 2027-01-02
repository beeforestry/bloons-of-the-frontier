// t278 PLANAR REFLECTIONS: the sea mirrors what stands over it: the fort's walls, the palms, boats, towers, dragons and their fire.
// The world is drawn once more from a camera mirrored below the water (an oblique near plane cuts off everything under the surface) into a small
// picture with no sky in it; the sea lays that picture over its own sky, shaken by its ripples. It is only drawn while there is water near enough
// to see something in, without shadows of its own (the ones on screen are reused), and not on every frame: the picture remembers the view it was
// made for, so an older one still lies where it should. Small things nobody could make out in the waves (grass, pebbles, decals) are left out.
import * as THREE from 'three';
import type { Ocean } from './ocean';
import { FX_MIRROR_LAYER } from './fxPass';

const SKIP = /^(coastal-grass|gulls|ground_scatter|rocks_far|sky|sea|clouds|grass|tufts?|scatter|pebbles|decal|motes|fog|rain|leaves|litter|flowers?|ferns?)/i;
/** Plants under a metre or two (t286: they were all drawn again, for a picture a few hundred pixels wide). */
const SMALL = /grass|fern|shrub|calathea|bush/i;
export interface MirrorOpts { /** share of the screen's resolution */ scale: number; /** a new picture every so many frames */ every: number }

export class SeaMirror {
  private rt: THREE.WebGLRenderTarget; private cam = new THREE.PerspectiveCamera(); private m = new THREE.Matrix4(); private n = 0; private skip: THREE.Object3D[] | null = null; private skipAt = 0;
  private plane = new THREE.Plane(); private clip = new THREE.Vector4(); private q = new THREE.Vector4(); private look = new THREE.Vector3(); private size = new THREE.Vector2(); private old = new THREE.Color(); private box = new THREE.Box3(); private fr = new THREE.Frustum(); private pv = new THREE.Matrix4();
  /** test hooks */ stats = { drawn: 0, calls: 0, w: 0, h: 0, on: false };
  constructor(private ocean: Ocean, private o: MirrorOpts) {
    this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: false }); this.rt.texture.name = 'sea-mirror';
    const u = ocean.mat.uniforms; u.uMirror = { value: this.rt.texture }; u.uMirrorM = { value: this.m }; u.uMirrorK = { value: 0 }; ocean.mat.defines = { ...ocean.mat.defines, OCEAN_MIRROR: 1 }; ocean.mat.needsUpdate = true;
  }
  /** Is there water in view, near enough to show anything? 0..1 */
  private worth(c: THREE.PerspectiveCamera) {
    const o = this.ocean, p = c.position, up = p.y - o.level; if (up < 0.15) return 0; this.fr.setFromProjectionMatrix(this.pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const S = o.size / 2, mid = o.mesh.position; this.box.min.set(mid.x - S, o.level - 1, mid.z - S); this.box.max.set(mid.x + S, o.level + 1, mid.z + S); if (!this.fr.intersectsBox(this.box)) return 0;
    return 1 - THREE.MathUtils.smoothstep(Math.hypot(o.waterDist(p.x, p.z), up), 70, 110);
  }
  private balls = new WeakMap<THREE.Object3D, THREE.Vector4>();
  /** Where a thing is (from its own origin) and how big; w = Infinity when that can't be told (instances all over the map). Worked out once. */
  private ball(o: THREE.Object3D) {
    const had = this.balls.get(o); if (had) return had; const b = new THREE.Sphere(), all = new THREE.Box3(), c = new THREE.Vector3(), at = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); let wide = false, any = false;
    o.traverse((q) => { const m = q as THREE.InstancedMesh; if (m.isInstancedMesh || !m.isMesh && !(q as THREE.Sprite).isSprite && !!(q as THREE.Mesh).geometry) { wide = true; return; } if (!m.isMesh) return; const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); b.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld); if (!Number.isFinite(b.radius)) { wide = true; return; } any = true; all.expandByPoint(c.copy(b.center).addScalar(b.radius)).expandByPoint(c.copy(b.center).addScalar(-b.radius)); });
    if (!any && !wide) return new THREE.Vector4(0, 0, 0, 0); all.getCenter(c).sub(at); const v = new THREE.Vector4(c.x, c.y, c.z, wide ? Infinity : all.getSize(new THREE.Vector3()).length() / 2); this.balls.set(o, v); return v;
  }
  /** What is not worth drawing twice: too small from here to make out between the waves, or low and far enough inland that the shore hides it. */
  private sort(scene: THREE.Scene, p: THREE.Vector3) {
    const out: THREE.Object3D[] = (this.skip = [this.ocean.mesh]), O = this.ocean, at = new THREE.Vector3();
    // t297: a lamp stays lit when the thing that holds it is left out. With fewer lights than the frame itself has, every material in the world was worked out anew, twice, whenever the sea was drawn
    const lit = (o: THREE.Object3D): boolean => !!(o as THREE.Light).isLight || o.children.some(lit), leave = (o: THREE.Object3D) => { if (!lit(o)) out.push(o); else if (!(o as THREE.Mesh).geometry) for (const q of o.children) if (!(q as THREE.Light).isLight) leave(q); };
    const look = (o: THREE.Object3D, deep: number) => {
      if (o.userData.mirror) return; if (o.name === 'vfx3d') { leave(o); return; } // (t292: fire and smoke have a copy made for the mirror)
      if (SKIP.test(o.name) || (SMALL.test(String(o.userData.flora)) && (o.userData.lod === 1 || o.userData.flora === 'grass'))) { leave(o); return; } if ((o as THREE.Light).isLight) return; const b = this.ball(o); if (b.w === 0) { return; }
      // t290: does any line from the eye to its mirror image meet water? It comes down to the sea a share t / (e + t) of the way short of the thing
      // (t, e: how high the thing and the eye stand over the sea), and there has to be water there. A few metres to spare: one walks, the waves shake the picture
      const m = o as THREE.Mesh; if (m.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && m.geometry.boundingSphere && Number.isFinite(b.w)) {
        const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const q = this.box.copy(g.boundingBox!).applyMatrix4(m.matrixWorld), t = q.max.y - O.level; if (t < 0.05) { leave(o); return; }
        const X = (q.min.x + q.max.x) / 2, Z = (q.min.z + q.max.z) / 2, R = Math.hypot(q.max.x - q.min.x, q.max.z - q.min.z) / 2, e = Math.max(0.3, p.y - O.level - 1.5); if (((Math.hypot(X - p.x, Z - p.z) + R + 8) * t) / (e + t) < O.waterDist(X, Z) - R - 4) { leave(o); return; }
      }
      if (b.w < 40) { at.setFromMatrixPosition(o.matrixWorld); at.x += b.x; at.y += b.y; at.z += b.z; const d = at.distanceTo(p), top = at.y + b.w - O.level, in_ = O.waterDist(at.x, at.z); if (b.w / d < 0.022 || (in_ > 12 + b.w && top < in_ * 0.35)) leave(o); return; }
      if (deep < 3) for (const q of o.children) look(q, deep + 1);
    };
    for (const o of scene.children) look(o, 0);
  }
  /** Before the frame is drawn. */
  update(r: THREE.WebGLRenderer, scene: THREE.Scene, c: THREE.PerspectiveCamera) {
    const u = this.ocean.mat.uniforms, k = this.worth(c); u.uMirrorK.value = k; this.stats.on = k > 0; if (k <= 0) { this.n = 0; return; } if (this.n++ % this.o.every) return;
    r.getDrawingBufferSize(this.size); const w = Math.max(64, Math.round(this.size.x * this.o.scale)), h = Math.max(64, Math.round(this.size.y * this.o.scale)); if (w !== this.rt.width || h !== this.rt.height) this.rt.setSize(w, h);
    const v = this.cam, Y = this.ocean.level; v.layers.enable(FX_MIRROR_LAYER); const p = c.position; c.updateMatrixWorld(); c.getWorldDirection(this.look);
    v.position.set(p.x, 2 * Y - p.y, p.z); v.up.set(0, 1, 0).applyQuaternion(c.quaternion); v.up.y *= -1; v.lookAt(p.x + this.look.x, v.position.y - this.look.y, p.z + this.look.z); v.near = c.near; v.far = c.far; v.updateMatrixWorld(); v.projectionMatrix.copy(c.projectionMatrix);
    // world -> place in the picture
    this.m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // (Lengyel) the near plane lies in the water: nothing under it gets in front of the picture
    this.plane.set(this.look.set(0, 1, 0), -(Y - 0.05)).applyMatrix4(v.matrixWorldInverse); const P = v.projectionMatrix.elements, cl = this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant), q = this.q;
    q.set((Math.sign(cl.x) + P[8]) / P[0], (Math.sign(cl.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); cl.multiplyScalar(2 / cl.dot(q)); P[2] = cl.x; P[6] = cl.y; P[10] = cl.z + 1; P[14] = cl.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    if (!this.skip || ++this.skipAt > 40) { this.skipAt = 0; this.sort(scene, p); }
    const hid = this.skip!.filter((o) => o.visible), bg = scene.background, rt = r.getRenderTarget(), sm = r.shadowMap, auto = sm.autoUpdate, need = sm.needsUpdate, ac = r.autoClear, al = r.getClearAlpha(), calls = r.info.render.calls; r.getClearColor(this.old);
    for (const o of hid) o.visible = false; scene.background = null; sm.autoUpdate = false; sm.needsUpdate = false;
    try { r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.autoClear = true; r.render(scene, v); this.stats.drawn++; this.stats.calls = r.info.autoReset ? r.info.render.calls : r.info.render.calls - calls; this.stats.w = w; this.stats.h = h; }
    finally { r.setRenderTarget(rt); r.setClearColor(this.old, al); r.autoClear = ac; sm.autoUpdate = auto; sm.needsUpdate = need; scene.background = bg; for (const o of hid) o.visible = true; }
  }
  dispose() { const m = this.ocean.mat; delete m.defines.OCEAN_MIRROR; m.needsUpdate = true; m.uniforms.uMirror.value = null; this.rt.dispose(); this.skip = null; }
}

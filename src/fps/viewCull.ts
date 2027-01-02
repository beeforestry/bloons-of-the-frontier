// t290 not drawing what is beside or behind you. Plants, boulders and shore rocks are instanced: one draw for all of them, wherever they stand, so
// most of their triangles were worked through for nothing. Here the full list stays aside and only the ones the camera can see are handed to the
// graphics card, packed anew when the view has turned a few degrees. Only for things that throw no shadow (those must be drawn out of view too).
// The picture stays the same.
import * as THREE from 'three';

/** How far the view may turn / the eye may move before the lists are packed again; the view is widened by as much. */
const TURN = (4 * Math.PI) / 180, MOVE = 0.8, SLACK = 1;

/** t297: three.js draws what is see-through and two-sided twice, back and front, and looks its shader up anew both times. For flat things that give off
 * their own colour (glows, marks, banners) the two drawings are the same picture: once is enough. */
function onePass(o: THREE.Object3D) { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; if (!m) return; for (const q of Array.isArray(m) ? m : [m]) if (q.transparent && q.side === THREE.DoubleSide && !q.forceSinglePass && ((q as THREE.MeshBasicMaterial).isMeshBasicMaterial || /glass/.test(q.name))) q.forceSinglePass = true; }

export type Sees = (x: number, y: number, z: number, r: number) => boolean;
/** Something with a list of its own that wants to be packed for the view (`userData.viewSrc`). */
export interface ViewList { readonly mesh: { count: number }; readonly n: number; dirty: boolean; kept: boolean; pack(see?: Sees, cam?: THREE.PerspectiveCamera): void }

/** The full list behind an instanced mesh: write matrices (and colours) here, then `commit(n)`. */
export class ViewSource implements ViewList {
  readonly m: Float32Array; readonly c: Float32Array | null; n = 0; dirty = true; /** a ViewCull looks after it */ kept = false; private ball: Float32Array; private reach: number;
  constructor(readonly mesh: THREE.InstancedMesh) {
    const cap = mesh.instanceMatrix.count; this.m = new Float32Array(cap * 16); this.c = mesh.instanceColor ? new Float32Array(cap * 3) : null; this.ball = new Float32Array(cap);
    const g = mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); this.reach = g.boundingSphere!.center.length() + g.boundingSphere!.radius; mesh.userData.viewSrc = this;
  }
  commit(n: number) { const m = this.m; this.n = n; this.dirty = true; for (let i = 0, k = 0; i < n; i++, k += 16) this.ball[i] = this.reach * Math.sqrt(Math.max(m[k] ** 2 + m[k + 1] ** 2 + m[k + 2] ** 2, m[k + 4] ** 2 + m[k + 5] ** 2 + m[k + 6] ** 2, m[k + 8] ** 2 + m[k + 9] ** 2 + m[k + 10] ** 2)); if (!this.kept) this.pack(); }
  /** Hand over what `see` lets through (everything without it). */
  pack(see?: Sees) {
    const { m, c, n, mesh, ball } = this, im = mesh.instanceMatrix, ic = mesh.instanceColor, M = im.array as Float32Array, C = ic?.array as Float32Array | undefined; let j = 0; this.dirty = false;
    for (let i = 0; i < n; i++) { const k = i * 16; if (see && !see(m[k + 12], m[k + 13], m[k + 14], ball[i])) continue; const q = j * 16; for (let a = 0; a < 16; a++) M[q + a] = m[k + a]; if (c && C) { C[j * 3] = c[i * 3]; C[j * 3 + 1] = c[i * 3 + 1]; C[j * 3 + 2] = c[i * 3 + 2]; } j++; }
    mesh.count = j; if (!j) return; im.clearUpdateRanges(); im.addUpdateRange(0, j * 16); im.needsUpdate = true; if (ic && c) { ic.clearUpdateRanges(); ic.addUpdateRange(0, j * 3); ic.needsUpdate = true; }
  }
}

/** Something that sorts out its own parts, exactly, on every frame (`box` = could the camera see into it?). */
export interface ViewParts { view(sees: (b: THREE.Box3) => boolean): void }

export class ViewCull {
  enabled = new URLSearchParams(location.search).get('vcull') !== '0'; readonly stats = { all: 0, drawn: 0, packs: 0 };
  private at = new THREE.Vector3(1e9, 0, 0); private dir = new THREE.Vector3(); private p = new THREE.Vector3(); private d = new THREE.Vector3(); private zoom = 0; private look = 0; private level: number | null = null; private list: ViewList[] = [];
  private fr = new THREE.Frustum(); private pv = new THREE.Matrix4(); private e = new Float32Array(16);
  /** `mirror`: the sea's height while it mirrors things: those whose mirror image is in view stay. Call it right before the frame is drawn. */
  update(scene: THREE.Object3D, cam: THREE.PerspectiveCamera, mirror: number | null, parts: (ViewParts | null | undefined)[]) {
    cam.updateMatrixWorld(); this.fr.setFromProjectionMatrix(this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const q of parts) q?.view(this.enabled ? (b) => this.fr.intersectsBox(b) : () => true);
    if (this.look-- <= 0) { this.look = 90; this.list = []; scene.traverse((o) => { onePass(o); const s = o.userData.viewSrc as ViewList | undefined; if (s) { s.kept = s.dirty = true; this.list.push(s); } }); }
    cam.getWorldPosition(this.p); cam.getWorldDirection(this.d); const zoom = cam.projectionMatrix.elements[0] + cam.projectionMatrix.elements[5] * 7, moved = this.at.distanceTo(this.p) > MOVE || this.dir.dot(this.d) < Math.cos(TURN) || zoom !== this.zoom || mirror !== this.level;
    if (!moved && !this.list.some((s) => s.dirty)) return; if (moved) { this.at.copy(this.p); this.dir.copy(this.d); this.zoom = zoom; this.level = mirror; this.fr.planes.slice(0, 4).forEach((q, i) => this.e.set([q.normal.x, q.normal.y, q.normal.z, q.constant], i * 4)); }
    const e = this.e, { x: X, y: Y, z: Z } = this.at, turn = Math.sin(TURN) * 1.5, inside = (x: number, y: number, z: number, r: number) => { for (let i = 0; i < 16; i += 4) if (e[i] * x + e[i + 1] * y + e[i + 2] * z + e[i + 3] < -r) return false; return true; };
    const see = (x: number, y: number, z: number, r: number) => { const w = r + MOVE + SLACK + turn * Math.sqrt((x - X) ** 2 + (y - Y) ** 2 + (z - Z) ** 2); return inside(x, y, z, w) || (mirror != null && inside(x, 2 * mirror - y, z, w)); };
    this.stats.all = this.stats.drawn = 0; for (const s of this.list) { if (moved || s.dirty) s.pack(this.enabled ? see : undefined, cam); this.stats.all += s.n; this.stats.drawn += s.mesh.count; } this.stats.packs++;
  }
}

// El Morro's lighthouse, after eight photos of the real one and its roof on the NOAA aerial: a grey painted brick tower of two floors. Downstairs the
// corners are cut off; they come back upstairs on corbelled brick. A lower wing wraps round two sides (the door is in its end). White string
// course, arches, sills and heavy cornices, four little turrets with pointed caps, and a black iron lantern with diamond panes, a gallery
// rail, a ladder and a weather vane. 16 m to the vane. All geometry is made here: nothing to download. The photos are not shipped.
import * as THREE from 'three';
import { Merge, tex, weathered } from './morro93';
import { rampart } from './morroPlan';

type P2 = [number, number];
/** Where it stands (map px on the lidar) and its turn: the side with the three-part window looks along (sin, cos) of `yaw` on the map. */
export const FARO = { at: [2294, 2026] as P2, yaw: -0.855, /** the lantern's light over the deck (m) */ light: 12.1, /** half the tower, how far the wing stands out (m) */ a: 2.85, e: 1.75 };

function canvas(n: number, draw: (c: CanvasRenderingContext2D, r: () => number) => void) {
  const cv = document.createElement('canvas'); cv.width = cv.height = n; let s = 77; draw(cv.getContext('2d')!, () => ((s = (s * 16807) % 2147483647) / 2147483647));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
/** Brick under many coats of slate grey paint (1.2 m a side: 16 courses). */
const brickTex = () => canvas(512, (c, r) => {
  c.fillStyle = '#4f575a'; c.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 16; y++) for (let x = -1; x < 6; x++) { const v = 104 + r() * 14, X = x * 102.4 + (y % 2) * 51.2; c.fillStyle = `rgb(${v | 0},${(v + 7) | 0},${(v + 10) | 0})`; c.fillRect(X + 1.5, y * 32 + 2, 99, 28.5); c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(X + 1.5, y * 32 + 2, 99, 4); c.fillStyle = 'rgba(0,0,0,0.1)'; c.fillRect(X + 1.5, y * 32 + 26, 99, 4.5); }
  for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '30,34,36' : '170,176,178'},${0.03 + r() * 0.05})`; c.beginPath(); c.ellipse(r() * 512, r() * 512, 10 + r() * 60, 6 + r() * 26, 0, 0, 7); c.fill(); }
});
/** Louvred shutters, one leaf. */
const louvreTex = () => canvas(128, (c) => { c.fillStyle = '#17181a'; c.fillRect(0, 0, 128, 128); for (let y = 0; y < 16; y++) { c.fillStyle = '#2b2d30'; c.fillRect(12, y * 8 + 1, 104, 4); c.fillStyle = '#3a3d40'; c.fillRect(12, y * 8 + 1, 104, 1); } c.fillStyle = '#1e2022'; c.fillRect(0, 0, 10, 128); c.fillRect(118, 0, 10, 128); });
/** The lantern's drum all the way round: diamond panes toward the sea, blackened plates with the same bars toward the land. */
const drumTex = () => { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const c = cv.getContext('2d')!; const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#6f8288'); g.addColorStop(0.5, '#b9c6c6'); g.addColorStop(1, '#7c8a8c'); c.fillStyle = g; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#1d2022'; c.fillRect(540, 0, 420, 128);
  c.lineWidth = 3.5; for (let i = 0; i < 12; i++) { const x = (i * 1024) / 12, w = 1024 / 12; c.strokeStyle = x > 530 && x < 950 ? '#3c4144' : '#121416'; c.beginPath(); for (const y of [0, 64]) { c.moveTo(x, y); c.lineTo(x + w, y + 64); c.moveTo(x + w, y); c.lineTo(x, y + 64); } c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 128); c.stroke(); c.lineWidth = 3.5; }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };

/** A polygon (local x, z) extruded from y0 to y1, grown outwards by `g` metres. */
function prism(P: P2[], y0: number, y1: number, g = 0, batter = 0): THREE.BufferGeometry {
  const grow = (k: number): P2[] => P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], n = (u: P2, v: P2): P2 => { const L = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [-(v[1] - u[1]) / L, (v[0] - u[0]) / L]; }, m = n(a, p), q = n(p, b), sx = m[0] + q[0], sy = m[1] + q[1], s = 2 / Math.max(0.3, sx * sx + sy * sy); return [p[0] + sx * s * k, p[1] + sy * s * k]; });
  const A = grow(g + batter), B = grow(g), pos: number[] = [], n = P.length, v = (p: P2, y: number) => pos.push(p[0], y, p[1]);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; v(A[i], y0); v(A[j], y0); v(B[j], y1); v(A[i], y0); v(B[j], y1); v(B[i], y1); }
  const sh = THREE.ShapeUtils.triangulateShape(B.map((p) => new THREE.Vector2(p[0], p[1])), []);
  for (const [a, b, c] of sh) { const ax = B[b][0] - B[a][0], ay = B[b][1] - B[a][1], bx = B[c][0] - B[a][0], by = B[c][1] - B[a][1], up = ax * by - ay * bx < 0; for (const q of up ? [a, b, c] : [a, c, b]) v(B[q], y1); for (const q of up ? [a, c, b] : [a, b, c]) v(A[q], y0); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); return geo;
}
/** `low`: a phone's version, with fewer sides and no small ironwork. The group's foot is the deck. */
export function faro(low = false): THREE.Group {
  const { a, e } = FARO, W = a + e, g = new THREE.Group(); g.name = 'faro'; const mg = new Merge(), bt = brickTex();
  const brick = new THREE.MeshStandardMaterial({ map: bt, bumpMap: bt, bumpScale: 1.1, roughness: 0.86 }), white = weathered(0xfaf7ee, tex('plaster'), 0.16, 0.04), black = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.5, metalness: 0.45 });
  white.map = null; white.color.set(0xefede6);
  const wood = new THREE.MeshStandardMaterial({ map: louvreTex(), roughness: 0.75 }), dark = new THREE.MeshStandardMaterial({ color: 0x0e0f10, roughness: 0.6 }), dome = new THREE.MeshStandardMaterial({ color: 0x4b4331, roughness: 0.8, metalness: 0.2 });
  const pane = drumTex(); const glass = new THREE.MeshStandardMaterial({ map: pane, emissive: 0xffdf9a, emissiveMap: pane, emissiveIntensity: 0.28, roughness: 0.15, metalness: 0.3 });
  const band = 4.2, N = low ? 14 : 28, cut = 1.45;
  // ---- plans (anticlockwise seen from above = outward sides first in prism()): the tower, and the wing round its back and door side
  const tower: P2[] = [[-a, a], [a, a], [a, -a], [-a, -a]], foot: P2[] = [[-a, a - cut], [-a + cut, a], [a - cut, a], [a, a - cut], [a, -a + cut], [a - cut, -a], [-a, -a]];
  const wing: P2[] = [[-W, 1.55], [-a + 0.3, 1.55], [-a + 0.3, -a + 0.3], [1.75, -a + 0.3], [1.75, -W], [-W + 0.9, -W], [-W, -W + 0.9]], wfoot: P2[] = [[-W, 1.55], [-a + 0.3, 1.55], [-a + 0.3, -a + 0.3], [1.75, -a + 0.3], [1.75, -W], [-W + 1.9, -W], [-W, -W + 1.9]];
  mg.add(prism(foot, -4, 0.05, 0.16), rampart(), 2.4); mg.add(prism(wfoot, -4, 0.05, 0.16), rampart(), 2.4);
  mg.add(prism(foot, 0, band, 0, 0.16), brick, 1.2); mg.add(prism(wfoot, 0, band, 0, 0.08), brick, 1.2);
  mg.add(prism(tower, band, 9.4), brick, 1.2); mg.add(prism(wing, band, 8.9), brick, 1.2);
  // corbels: brick steps, an upside-down triangle under every corner that juts out upstairs
  const corbel = (A: P2, B: P2, K: P2) => { const M: P2 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], n = low ? 6 : 13, h = 1.95; for (let i = 0; i < n; i++) { const k = 1 - i / n, y1 = band - (h * i) / n, q = (p: P2): P2 => [M[0] + (p[0] - M[0]) * k, M[1] + (p[1] - M[1]) * k], tri = [q(A), q(K), q(B)]; mg.add(prism(tri, y1 - h / n, y1), brick, 1.2); } };
  corbel([-a, a - cut], [-a + cut, a], [-a, a]); corbel([a - cut, a], [a, a - cut], [a, a]); corbel([a, -a + cut], [a - cut, -a], [a, -a]); corbel([-W + 1.9, -W], [-W, -W + 1.9], [-W + 0.45, -W + 0.45]);
  // ---- white work
  for (const P of [tower, wing]) { mg.add(prism(P, band - 0.02, band + 0.16, 0.16), white, 2.4); mg.add(prism(P, band + 0.16, band + 0.26, 0.09), white, 2.4); }
  for (const [y0, y1, o] of [[7.95, 8.2, 0.07], [8.2, 8.34, 0.2], [8.34, 8.82, 0.12], [8.82, 8.96, 0.26], [8.96, 9.12, 0.42], [9.12, 9.42, 0.32]]) mg.add(prism(wing, y0, y1, o), white, 2.4);
  for (const [y0, y1, o] of [[8.72, 8.98, 0.3], [8.98, 9.3, 0.24], [9.3, 9.44, 0.36], [9.44, 9.58, 0.48], [9.58, 9.86, 0.3]]) mg.add(prism(tower, y0, y1, o), white, 2.4);
  // one side of the tower or the wing: u = metres to the right along it, seen from outside; v = height; out = how far it stands off
  const side = (o: P2, n: P2) => new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1])).setPosition(o[0], 0, o[1]);
  const F = side([0, a], [0, 1]), E = side([a, 0], [1, 0]), D = side([-a - e / 2, 1.55], [0, 1]), L = side([-W, 0], [-1, 0]), B = side([0, -W], [0, -1]), S = side([-a, a], [-1, 0]), T = side([a, -a], [0, -1]);
  // the row of little arches under the tower's cornice
  const teeth = (m: THREE.Matrix4, u0: number, u1: number) => { const n = Math.max(1, Math.round((u1 - u0) / 0.37)); for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; mg.add(new THREE.BoxGeometry(0.19, 0.42, 0.26).translate(u, 8.53, 0.13), white, 2.4, m); mg.add(new THREE.CylinderGeometry(0.095, 0.095, 0.26, low ? 6 : 10).rotateX(Math.PI / 2).translate(u, 8.32, 0.13), white, 2.4, m); } };
  teeth(F, -a + 0.35, a - 0.35); teeth(E, -a + 0.35, a - 0.35); teeth(S, -1.15, -0.3); teeth(T, 0.3, 1.0);
  // low white blocks along the tower's parapet
  for (const m of [F, E, side([-a, 0], [-1, 0]), side([0, -a], [0, -1])]) for (let i = 0; i < 6; i++) mg.add(new THREE.BoxGeometry(0.62, 0.2, 0.3).translate(-2 + i * 0.8, 9.95, -0.02), white, 2.4, m);
  /** An arched opening: dark wood in it, a white hood over the arch with two short ears, a sill. */
  const hole = (m: THREE.Matrix4, u: number, v: number, w: number, h: number, kind: 'win' | 'three' | 'door') => {
    const r = w / 2, sp = v + h - r * (kind === 'three' ? 0.72 : 1), sq = kind === 'three' ? 0.72 : 1, shape = (q: number, y0: number) => { const s = new THREE.Shape(); s.moveTo(u - q, y0); s.lineTo(u - q, sp); s.absellipse(u, sp, q, q * sq, Math.PI, 0, true, 0); s.lineTo(u + q, y0); s.closePath(); return s; };
    const body = new THREE.ShapeGeometry(shape(r, v), low ? 8 : 16), p = body.attributes.position, uv = body.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, kind === 'three' ? ((p.getX(i) - u + r) / w) * 3 : ((p.getX(i) - u + r) / w) * 2, p.getY(i) / 0.9);
    mg.add(body.translate(0, 0, 0.025), wood, null, m);
    if (kind === 'three') for (const x of [-r / 3, r / 3]) mg.add(new THREE.BoxGeometry(0.09, h - 0.15, 0.1).translate(u + x, v + (h - 0.15) / 2, 0.05), dark, null, m);
    mg.add(new THREE.BoxGeometry(w, 0.08, 0.1).translate(u, sp, 0.05), dark, null, m);
    const k = 0.24, hood = new THREE.Shape(); hood.moveTo(u - r - k, sp - 0.3); hood.lineTo(u - r - k, sp); hood.absellipse(u, sp, r + k, (r + k) * sq, Math.PI, 0, true, 0); hood.lineTo(u + r + k, sp - 0.3); hood.lineTo(u + r, sp - 0.3); hood.lineTo(u + r, sp); hood.absellipse(u, sp, r, r * sq, 0, Math.PI, false, 0); hood.lineTo(u - r, sp - 0.3); hood.closePath();
    mg.add(new THREE.ExtrudeGeometry(hood, { depth: 0.13, bevelEnabled: false, curveSegments: low ? 8 : 18 }), white, 2.4, m);
    for (const x of [-1, 1]) mg.add(new THREE.BoxGeometry(0.34, 0.14, 0.15).translate(u + x * (r + k * 0.5 + 0.05), sp - 0.26, 0.075), white, 2.4, m);
    if (kind !== 'door') mg.add(new THREE.BoxGeometry(w + 0.62, 0.15, 0.22).translate(u, v - 0.06, 0.11), white, 2.4, m);
  };
  hole(F, 0, 5.3, 2.1, 2.3, 'three'); hole(E, 0, 5.3, 1, 2.15, 'win'); hole(D, 0, 5.3, 0.86, 2.15, 'win'); hole(L, -1.15, 5.3, 1, 2.15, 'win'); hole(B, 1.3, 5.3, 1, 2.15, 'win');
  hole(D.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.075)), -0.05, 0.02, 1.1, 2.75, 'door');
  mg.add(new THREE.BoxGeometry(0.86, 1.05, 0.1).translate(0.35, 1.95, 0.08), dark, null, F); mg.add(new THREE.BoxGeometry(0.7, 0.9, 0.04).translate(0.35, 1.95, 0.13), wood, [1, 1], F);
  // ---- turrets on the tower's corners
  const turret = new THREE.LatheGeometry(([[0, 8.25], [0.13, 8.3], [0.3, 8.55], [0.43, 8.85], [0.45, 9.05], [0.36, 9.12], [0.345, 10.5], [0.5, 10.62], [0.53, 10.74], [0.44, 10.82], [0.2, 11.08], [0.09, 11.26], [0.12, 11.36], [0.05, 11.48], [0, 11.66]] as P2[]).map(([x, y]) => new THREE.Vector2(x, y)), low ? 10 : 18);
  for (const [x, z] of tower) { mg.add(turret.clone().translate(x * 1.02, 0, z * 1.02), white, [1.4, 1.2]); for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI * 2 + Math.PI / 4; mg.add(new THREE.BoxGeometry(0.09, 0.5, 0.04).rotateY(t).translate(x * 1.02 + Math.sin(t) * 0.345, 9.95, z * 1.02 + Math.cos(t) * 0.345), dark, null); } }
  // ---- the lantern
  const lathe = (P: P2[], m: THREE.Material) => mg.add(new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(x, y)), N), m, [4, 1]);
  lathe([[1.42, 9.4], [1.42, 10.62], [1.55, 10.75], [1.82, 10.95], [1.88, 11.05], [1.88, 11.17], [1.34, 11.2]], black);
  mg.add(new THREE.CylinderGeometry(1.28, 1.28, 1.85, N, 1, true).translate(0, 12.1, 0), glass, null);
  mg.add(new THREE.CylinderGeometry(0.55, 0.55, 1.5, 12).translate(0, 12.1, 0), dome, null);
  lathe([[1.3, 12.98], [1.5, 13.04], [1.62, 13.2], [1.64, 13.42], [1.52, 13.62], [1.44, 13.68]], black); lathe([[1.46, 13.66], [1.3, 13.92], [0.95, 14.14], [0.45, 14.29], [0.2, 14.34], [0.18, 14.5]], dome);
  mg.add(new THREE.SphereGeometry(0.27, 14, 10).translate(0, 14.68, 0), black, null); mg.add(new THREE.CylinderGeometry(0.03, 0.04, 1.3, 6).translate(0, 15.5, 0), black, null);
  for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI * 2; mg.add(new THREE.BoxGeometry(0.03, 0.03, 0.62).translate(0, 0, 0.31).rotateY(t).translate(0, 15.25, 0), black, null); mg.add(new THREE.BoxGeometry(0.03, 0.13, 0.11).translate(0, 0, 0.66).rotateY(t).translate(0, 15.25, 0), black, null); }
  mg.add(new THREE.BoxGeometry(0.03, 0.04, 1.05).translate(0, 15.85, 0), black, null); mg.add(new THREE.ConeGeometry(0.1, 0.24, 4).rotateX(Math.PI / 2).translate(0, 15.85, 0.6), black, null); mg.add(new THREE.BoxGeometry(0.02, 0.26, 0.3).translate(0, 15.85, -0.5), black, null);
  if (!low) { // gallery rail on the dome's rim, and the ladder up the wing's side
    const ring = (r: number, y: number, t: number) => mg.add(new THREE.TorusGeometry(r, t, 5, 36).rotateX(Math.PI / 2).translate(0, y, 0), black, null); ring(1.56, 14.3, 0.02); ring(1.56, 14.02, 0.014);
    for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; mg.add(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 5).translate(Math.sin(t) * 1.56, 13.95, Math.cos(t) * 1.56), black, null); }
    for (const z of [-0.2, 0.2]) mg.add(new THREE.BoxGeometry(0.05, 4.7, 0.05).rotateZ(-0.05).translate(-1.95, 11.75, z), black, null); for (let y = 9.7; y < 14; y += 0.3) mg.add(new THREE.BoxGeometry(0.03, 0.03, 0.4).translate(-2.07 + (y - 9.5) * 0.05, y, 0), black, null);
  }
  g.userData.tris = mg.build(g, 'faro'); g.userData.lighthouse = true; return g;
}

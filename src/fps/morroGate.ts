// El Morro's front door, after photos of the real place: the classical gate in the land-front curtain (two pairs of Tuscan columns, an
// entablature with rosettes, a pediment, the crowned arms in white stone over a flat arch), the vaulted way in behind it, and the stone
// bridge over the dry moat on round arches with its thick parapets, grilles, and the lawn held up by a dark wall on the right.
// The lidar has one height per spot, so the bridge is solid to it: people, bugs and the navmesh walk on f.h (the deck), while the DRAWN
// heights (f.vis) drop to the moat's floor under it. Every arch is closed by what the height field stops you at: a grille or a wall.
// Geometry and stone are original / procedural; the photos are not shipped.
import * as THREE from 'three';
import { FORT, type FortGrid } from './morro3d';
import { Merge, archPath, extrude, frame, notchShape, tex, weathered } from './morro93';
import { ASHLAR_GLSL, masonrySkin } from './masonry';
import { groundTier } from './groundDetail';
import type { GlowLamp } from './nightGlow';

/** Map px (0.125 m) and metres above the sea. `y` = the axis of the bridge and the gate; all `d..` are distances from it. */
export const GATE = {
  y: 1610, /** deck height */ floor: 35.5,
  /** the bridge: from the esplanade to the gate's front; half width inside / outside the parapets */
  x0: 2010, x1: 2316, dIn: 20, dOut: 24, /** first x of the moat, and where its south side ends against the lawn */ moat: 2034, lawn: 2120,
  /** parapet height (m): low enough to hop onto */ parapet: 0.95,
  /** the steps up to the lawn, through the south parapet */ steps: [2150, 2174] as [number, number],
  /** the dark wall that holds the lawn by the gate */ retain: [2206, 2310] as [number, number],
  /** the gate's body: front, back of the front slab, back of its wings; half width; top of the entablature (m over the floor) */
  slab: 2324, back: 2336, dGate: 38, cornice: 8, /** the way over the tunnel (PASSAGES.roof) */ roof: 42.12, dRoof: 18,
  /** the new vault runs to here, where the older one over the inner end takes over */ vault: 2440,
};
/** Arches from the esplanade to the gate: centre (px), width (m), what is behind: open to the south moat, deep and dark, or walled up. */
const ARCHES: { x: number; w: number; kind: 'open' | 'deep' | 'shut' }[] = [
  { x: 2056, w: 4.1, kind: 'open' }, { x: 2099, w: 4.1, kind: 'open' }, { x: 2141, w: 3.9, kind: 'deep' }, { x: 2182, w: 3.6, kind: 'shut' },
  { x: 2221, w: 3.5, kind: 'deep' }, { x: 2259, w: 3.3, kind: 'deep' }, { x: 2291, w: 2.4, kind: 'deep' },
];
const CROWN = 34.86, FOOT = 31;
/** The steps to the lawn: metres up per px out, from 16 px to 32 px off the axis (a stair anyone can walk, bugs and squadmates too). */
const RISE = 0.0625;

/** Paved by the bridge: no grass, no lidar paving. */
export const onBridge = (x: number, y: number) => x > GATE.x0 - 4 && x < GATE.x1 + 8 && Math.abs(y - GATE.y) < GATE.dOut + 2;
/** The wall tracer (morroWalls) leaves the bridge, the gate's own front and the cut behind it alone. */
export function gateArea(x: number, y: number): boolean {
  const G = GATE, d = Math.abs(y - G.y);
  return (x > G.x0 - 20 && x < 2300 && d < 44) || (x >= 2300 && x < 2340 && d < 36) || (x >= 2322 && x < G.vault && d < 30);
}

/** Shape the heights, once, after the curtain wall has been traced: f.h is what one walks on, f.vis what is drawn. */
export function gateHeights(f: FortGrid & { vis?: Float32Array; gate?: boolean }): void {
  if (f.gate) return; f.gate = true;
  const G = GATE, C = FORT.cols, h = f.h, was = h.slice(), vis = (f.vis ??= h.slice()), fl = G.floor, at = (x: number, y: number) => was[Math.round((y - FORT.y0) / FORT.step) * C + Math.round((x - FORT.x0) / FORT.step)];
  const cut = 13; // the tunnel's half width (PASSAGES.gate.half), already cut
  for (let r = 0; r < FORT.rows; r++) for (let c = 0; c < C; c++) {
    const x = FORT.x0 + c * FORT.step, y = FORT.y0 + r * FORT.step, k = r * C + c, s = y - G.y, d = Math.abs(s); if (x < G.x0 - 8 || x > G.vault || d > 60) continue;
    const put = (v: number, seen = v) => { h[k] = v; vis[k] = seen; };
    if (x < G.x1 && d <= G.dOut) {
      const stair = s > 0 && x >= G.steps[0] && x <= G.steps[1], under = x >= G.moat && x < G.x1 - 8 ? Math.min(fl, at(x, 1578)) : fl - 0.08; // (the paving hides it)
      put(d < G.dIn || x < G.x0 + 8 ? fl : stair ? fl + (s - 16) * RISE : fl + G.parapet, stair ? fl - (s < 20 ? 1.6 : 0.3) : s === G.dOut && x >= G.lawn ? (x >= G.retain[0] - 8 ? 36 : x > 2142 ? 36.2 : Math.max(fl, was[k])) : s >= 16 && x > 2128 ? fl - (s < 20 ? 1.6 : 0.1) : under); // (behind the arches' back wall: no cliff, no sand, at the lawn's edge)
    } else if (x < G.x1 && s > G.dOut && s <= 44 && x > 2142) { // the lawn comes up to the wall
      if (x >= G.steps[0] && x <= G.steps[1] && s <= 32) put(fl + (s - 16) * RISE, fl + (s - 16) * RISE - (s < 32 ? 0.25 : 0));
      else if (x >= G.retain[0]) put(Math.max(was[k], s < 30 ? 37 : 36.9)); else put(Math.max(was[k], 36.45));
    } else if (x >= G.x1 && x < G.back) { // the gate's own body
      if (d < cut) { put(fl, fl - 0.08); continue; } // paved: see `sill` (the scan has the moat's floor under part of the arch)
      if (d > G.dGate) continue;
      put(x > G.slab && d <= G.dRoof ? G.roof : Math.max(was[k], fl + G.cornice - 0.05), d <= G.dRoof ? fl - 0.08 : Math.min(was[k], s < 0 ? 32 : 35.6));
    } else if (x >= G.back && d <= G.dRoof) { vis[k] = Math.min(h[k], fl);
      if (Math.abs(s + (x - G.x1) * 0.0183) < 14.2) { if (h[k] > fl + 0.5) h[k] = fl; } // as wide as the vault that is seen, which runs a degree off the axis: no wall where there is none
      else if (d >= cut) h[k] = Math.min(h[k], G.roof); }
  }
}

// ---------------------------------------------------------------- stone
/** Old lime render over sandstone, as the photos show it: bleached grey, ochre where the coat came off, black algae running down.
 *  uGs = block joints, ochre, black, white lime (0..1). One program for all of the gate's stones. */
const GATE_GLSL = ASHLAR_GLSL + `
uniform vec3 uGc; uniform vec4 uGs;
vec2 ntWS = vec2(0.0);
vec3 gateStone(vec3 wp, vec3 wdx, vec3 wdy, vec3 n) {
  bool flat_ = abs(n.y) > 0.7, ew = abs(n.x) > abs(n.z);
  float tun = step(uGs.x, -0.5);   // the vault runs along x: unrolled round its section, so it has no seams
  vec2 p = flat_ ? wp.xz : ew ? wp.zy : wp.xy, dx = flat_ ? wdx.xz : ew ? wdx.zy : wdx.xy, dy = flat_ ? wdy.xz : ew ? wdy.zy : wdy.xy, q = flat_ ? wp.xz : vec2(wp.x + wp.z, wp.y);
  if (tun > 0.5) { flat_ = false; p = q = vec2(wp.x, wp.y - abs(wp.z - ${(GATE.y * 0.125).toFixed(2)})); dx = dFdx(p); dy = dFdy(p); }
  float aa = max(abs(dx.x) + abs(dy.x), abs(dx.y) + abs(dy.y));
  float n1 = ntN(q / vec2(2.9, 2.3) + 1.3), n2 = ntN(q / vec2(0.83, 0.74) + 5.1), n3 = ntN(q * 4.7 + 2.2), n4 = ntN(q * 19.0);
  vec3 st = ntTexG(t_st, p / 2.6, dx / 2.6, dy / 2.6, NT_UPRIGHT).rgb; ntWS = ntSlope(t_st) * 0.6; float sl = ntLum(st);
  vec2 bl = ashlarA(p, n2 * 0.6 + n3 * 0.4, aa); float hb = ashH(ashCell + 11.0), jt = max(uGs.x, 0.0) * (flat_ ? 0.0 : 1.0);
  vec3 c = uGc * (0.62 + 0.9 * sl) * (0.84 + 0.32 * n1) * (0.9 + 0.2 * n4) * mix(1.0, bl.x, jt);
  float r1 = n1 * 0.44 + n2 * 0.30 + n3 * 0.18 + n4 * 0.08, r2 = ntN(q / 1.7 + 21.0) * 0.5 + n3 * 0.3 + n2 * 0.2;
  float och = clamp(smoothstep(0.50, 0.56, r1) * uGs.y + jt * 0.55 * smoothstep(0.35, 0.8, hb), 0.0, 1.0);
  c = mix(c, vec3(0.50, 0.305, 0.105) * (0.50 + 0.75 * n2) * (0.7 + 0.8 * sl), och * 0.85);
  c = mix(c, vec3(0.60, 0.565, 0.48) * (0.6 + 0.8 * sl), smoothstep(0.55, 0.575, r2) * uGs.w);
  float n5 = ntN(q * 11.0 + 7.0), col = ntN(vec2(q.x * 3.1, q.y * 0.16 + 3.0)) * 0.45 + ntN(vec2(q.x * 10.0, q.y * 0.5)) * 0.55;
  float b = (flat_ ? n1 * 0.25 + n2 * 0.3 + n3 * 0.45 + (n.y > 0.0 ? 0.08 : -0.1) : col * 0.62 + n2 * 0.13 + n3 * 0.25) + (n4 - 0.5) * 0.20 + (n5 - 0.5) * 0.24 + (n1 - 0.5) * 0.22;
  c *= 1.0 - uGs.z * 0.55 * smoothstep(0.25, 0.60, b);   // soot and old algae greys it all over
  c = mix(c, vec3(0.050, 0.050, 0.043) * (0.6 + 0.8 * n4), smoothstep(0.62 - 0.20 * uGs.z, 0.86 - 0.20 * uGs.z, b) * min(1.0, uGs.z * 1.5) * 0.92);
  return mix(c, vec3(0.075, 0.066, 0.050), bl.y * jt * 0.62);
}
`;
type Stone = [number, [number, number, number, number]];
const STONES: Record<'wall' | 'dressed' | 'column' | 'white' | 'vault' | 'bridge' | 'coping' | 'dark', Stone> = {
  wall: [0xc4b08a, [1, 0.7, 0.42, 0.1]], dressed: [0xc9bfa6, [0, 0.34, 0.6, 0.3]], column: [0xc4beb0, [0, 0.18, 0.74, 0.3]], white: [0xf6f4ee, [0, 0, 0.2, 0.3]],
  vault: [0x978e7c, [-1, 0.35, 0.35, 0.35]], bridge: [0xb0a894, [0, 0.55, 0.85, 0.5]], coping: [0xbdb7aa, [0, 0.1, 0.72, 0.4]], dark: [0x56544d, [0, 0.03, 0.8, 0.1]],
};
function stone(k: keyof typeof STONES): THREE.MeshStandardMaterial {
  if (k === 'white' && !groundTier()) return new THREE.MeshStandardMaterial({ color: 0xe8e4d9, roughness: 0.95 });
  const [color, s] = STONES[k], base = weathered(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45).getHex(), tex('mr_coral'), 0.15 + s[2] * 0.35, s[1] * 0.35); // (what the plainest tier shows)
  return masonrySkin(base, { world: true, own: { key: 'gate', glsl: GATE_GLSL, call: 'gateStone(vMsW, wx, wy, n)', uniforms: { uGc: { value: new THREE.Color(color) }, uGs: { value: new THREE.Vector4(...s) } } } });
}

// ---------------------------------------------------------------- pieces
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number, rot = 0, seg = 10) => new THREE.SphereGeometry(1, seg, Math.max(5, seg - 3)).scale(rx, ry, rz).rotateZ(rot).translate(x, y, z);
const poly = (p: [number, number][]) => { const s = new THREE.Shape(); p.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
/** A band that follows both slopes of a pediment (outer apex `top` over the base line y0, slope m), from `a` to `b` m below the outer line. */
const chevron = (y0: number, top: number, m: number, a: number, b: number) => { const x = (t: number) => (top - t) / m; return poly([[-x(a), y0], [0, y0 + top - a], [x(a), y0], [x(b), y0], [0, y0 + top - b], [-x(b), y0]]); };
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);

/** One Tuscan column with its plinth and capital: base at y0, top of the abacus at y1, diameter 2r. */
function column(add: (g: THREE.BufferGeometry) => void, x: number, z: number, y0: number, y1: number, r: number, seg: number) {
  add(box(x - r * 1.28, x + r * 1.28, y0, y0 + 0.13, z - r * 1.28, z + r * 1.28));
  const b = y0 + 0.13, t = y1 - 0.14, P: [number, number][] = [[r * 1.22, 0], [r * 1.26, 0.05], [r * 1.22, 0.11], [r * 1.07, 0.13], [r * 1.05, 0.18], [r, 0.26]];
  for (let i = 1; i <= 8; i++) { const u = i / 8; P.push([r * (1 - 0.15 * u * u), 0.26 + (t - b - 0.72) * u]); } // entasis
  const n = t - b; P.push([r * 0.94, n - 0.45], [r * 0.95, n - 0.41], [r * 0.86, n - 0.39], [r * 0.86, n - 0.2], [r * 0.95, n - 0.17], [r * 1.16, n - 0.03], [r * 1.18, n]);
  add(at(new THREE.LatheGeometry(P.map(([a, c]) => new THREE.Vector2(a, c)), seg), x, b, z));
  add(box(x - r * 1.24, x + r * 1.24, t, y1, z - r * 1.24, z + r * 1.24));
}

/** The royal arms over the arch: an oval shield in a scrolled cartouche with plumes, a lion's mask and a closed crown. About 1.4 x 2.1 m, bottom at y = 0. */
function arms(add: (g: THREE.BufferGeometry) => void, low: boolean) {
  const sg = low ? 7 : 11;
  const c = new THREE.Shape(); c.moveTo(0, 0.02); c.bezierCurveTo(0.26, 0.1, 0.2, 0.3, 0.34, 0.42); c.bezierCurveTo(0.62, 0.66, 0.74, 1.0, 0.64, 1.28); c.bezierCurveTo(0.52, 1.5, 0.3, 1.36, 0.28, 1.56);
  c.lineTo(-0.28, 1.56); c.bezierCurveTo(-0.3, 1.36, -0.52, 1.5, -0.64, 1.28); c.bezierCurveTo(-0.74, 1.0, -0.62, 0.66, -0.34, 0.42); c.bezierCurveTo(-0.2, 0.3, -0.26, 0.1, 0, 0.02);
  add(extrude(c, 0.13));
  add(ball(0, 0.86, 0.13, 0.31, 0.38, 0.13, 0, low ? 10 : 18)); add(at(new THREE.TorusGeometry(1, 0.11, 6, low ? 18 : 30).scale(0.34, 0.41, 0.42), 0, 0.86, 0.17));
  add(box(-0.3, 0.3, 0.85, 0.875, 0.2, 0.275)); add(box(-0.0125, 0.0125, 0.49, 1.23, 0.2, 0.275)); // quartered
  for (const [qx, qy] of [[-0.13, 1.02], [0.13, 0.7]]) { add(box(qx - 0.07, qx + 0.07, qy - 0.07, qy + 0.03, 0.2, 0.27)); for (const t of [-0.05, 0, 0.05]) add(box(qx + t - 0.017, qx + t + 0.017, qy + 0.03, qy + (t ? 0.07 : 0.1), 0.2, 0.265)); } // castles
  for (const [qx, qy] of [[0.13, 1.02], [-0.13, 0.7]]) { add(ball(qx, qy - 0.02, 0.24, 0.035, 0.07, 0.03, 0.5, 6)); add(ball(qx - 0.04, qy + 0.06, 0.245, 0.03, 0.035, 0.03, 0, 6)); add(ball(qx + 0.05, qy + 0.03, 0.235, 0.012, 0.06, 0.02, -0.6, 5)); } // lions
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) { const t = i / 6, a = 0.55 + t * 2.0, px = s * (0.45 + 0.12 * Math.sin(t * Math.PI)), py = 1.3 - t * 0.72; add(ball(px, py, 0.14, 0.055, 0.17 - 0.05 * t, 0.07, -s * a, sg)); } // plumes
    add(at(new THREE.TorusGeometry(0.1, 0.035, 6, 14), s * 0.24, 1.44, 0.15)); add(ball(s * 0.24, 1.44, 0.16, 0.035, 0.035, 0.05, 0, 6));
    add(at(new THREE.TorusGeometry(0.085, 0.032, 6, 14), s * 0.16, 0.25, 0.13)); add(ball(s * 0.16, 0.25, 0.14, 0.03, 0.03, 0.05, 0, 6));
    add(ball(s * 0.12, 1.47, 0.19, 0.045, 0.05, 0.04, 0, 6)); // ears
  }
  add(ball(0, 1.4, 0.17, 0.14, 0.15, 0.12, 0, sg)); add(ball(0, 1.34, 0.27, 0.07, 0.055, 0.06, 0, 8)); for (const s of [-1, 1]) add(ball(s * 0.055, 1.42, 0.27, 0.025, 0.02, 0.02, 0, 5)); // the lion's mask
  add(ball(0, 0.13, 0.13, 0.07, 0.13, 0.07, 0, sg)); add(ball(0, 0.02, 0.12, 0.045, 0.05, 0.045, 0, 6));
  const K = (g: THREE.BufferGeometry) => add(g.scale(1, 1, 0.55).translate(0, 0, 0.1)); // the crown, half sunk in the wall
  K(new THREE.CylinderGeometry(0.28, 0.25, 0.11, low ? 12 : 20).translate(0, 1.62, 0)); K(new THREE.TorusGeometry(0.265, 0.022, 5, low ? 12 : 20).rotateX(Math.PI / 2).translate(0, 1.57, 0)); K(ball(0, 1.72, 0, 0.25, 0.15, 0.25, 0, sg));
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI, x = Math.cos(a) * 0.29, z = Math.sin(a) * 0.29; K(ball(x, i % 2 ? 1.72 : 1.75, z, 0.035, i % 2 ? 0.05 : 0.09, 0.035, 0, 6)); K(ball(x * 0.98, 1.62, z * 0.98, 0.02, 0.02, 0.02, 0, 5)); }
  for (const a of [0, Math.PI / 4, Math.PI / 2, -Math.PI / 4]) K(new THREE.TorusGeometry(0.25, 0.022, 5, 12, Math.PI).scale(1, 0.8, 1).rotateY(a).translate(0, 1.72, 0));
  add(ball(0, 1.97, 0.1, 0.05, 0.05, 0.05, 0, 7)); add(box(-0.016, 0.016, 2, 2.14, 0.08, 0.12)); add(box(-0.05, 0.05, 2.06, 2.09, 0.08, 0.12));
}

/** The lamp posts by the gate stand this far (m) in front of it, clear of the columns' pedestals. */
const LAMP_IN = 1.72;
/** Iron lanterns: on the parapets' end posts (both ends of the bridge, and by the steps), one in the mouth of the gate, two in its vault.
 *  What they light is the gate itself (`gate` = what morroGate built): its own triangles in reach, on the side that faces the lamp. */
export function gateLamps(f: FortGrid & { vis?: Float32Array }, S: number, gate: THREE.Object3D): GlowLamp[] {
  const G = GATE, fl = G.floor, zc = G.y * S, zr = ((G.dIn + G.dOut) / 2) * S, X1 = G.x1 * S, out: GlowLamp[] = [];
  const solid: THREE.BufferGeometry[] = []; gate.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) solid.push(m.geometry); }); // (built in world space, no index)
  const lit = (l: THREE.Vector3, R: number) => {
    const P: number[] = [], N: number[] = [], F: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Triangle(a, b, c), q = new THREE.Vector3(), v = [a, b, c];
    for (const g of solid) { const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i += 3) {
        if (n.getY(i) > 0.99 && Math.abs(p.getY(i) - fl) < 0.06) continue; // the paving is in layers: one sheet lights it, see `deck`
        const d = [0, 0, 0]; let on = false; for (let k = 0; k < 3; k++) { const w = v[k].fromBufferAttribute(p, i + k); d[k] = Math.max(0, Math.min(1, ((l.x - w.x) * n.getX(i + k) + (l.y - w.y) * n.getY(i + k) + (l.z - w.z) * n.getZ(i + k)) / 0.15)); on ||= d[k] > 0; }
        if (!on || t.closestPointToPoint(l, q).distanceToSquared(l) > R * R) continue;
        for (let k = 0; k < 3; k++) { P.push(v[k].x, v[k].y, v[k].z); N.push(n.getX(i + k), n.getY(i + k), n.getZ(i + k)); F.push(d[k]); }
      } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('fade', new THREE.Float32BufferAttribute(F, 1)); g.userData.pull = 0.08; return g;
  };
  const deck = (x: number) => { const a = Math.max(G.x0 * S + 0.2, x - 7), b = Math.min((G.back + 3) * S, x + 7), L: THREE.BufferGeometry[] = [], add = (u: number, v: number, w: number) => { if (v > u) { const g = new THREE.PlaneGeometry(v - u, w).rotateX(-Math.PI / 2).translate((u + v) / 2, fl + 0.03, zc); g.userData.pull = 0.08; L.push(g); } };
    add(a, Math.min(b, X1), 2 * G.dIn * S); add(Math.max(a, X1), b, 3.6); return L; };
  /** the fort's own ground in a rectangle of map px */
  const ground = (x0: number, x1: number, y0: number, y1: number) => { const s = FORT.step, nx = Math.round((x1 - x0) / s), ny = Math.round((y1 - y0) / s), g = new THREE.PlaneGeometry(nx * s * S, ny * s * S, nx, ny).rotateX(-Math.PI / 2), c = Math.round((x0 - FORT.x0) / s), r = Math.round((y0 - FORT.y0) / s), h = f.vis ?? f.h, p = g.attributes.position;
    for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) p.setXYZ(k, (FORT.x0 + (c + i) * s) * S, h[(r + j) * FORT.cols + c + i] + 0.07, (FORT.y0 + (r + j) * s) * S);
    g.computeVertexNormals(); g.userData.pull = 0.5; return g; };
  const lamp = (p: THREE.Vector3, body: 'stand' | 'hang', power: number, R = 6.8, more: THREE.BufferGeometry[] = []) => out.push({ p, body, flame: true, power, surf: [lit(p, R), ...deck(p.x), ...more] });
  const stand = (x: number, s: number, more?: THREE.BufferGeometry[]) => lamp(new THREE.Vector3(x, fl + 1.56, zc + s * zr), 'stand', 1.5, 6.8, more);
  for (const s of [-1, 1]) { stand((G.x0 + 6) * S, s); stand(X1 - LAMP_IN, s); }
  for (const x of G.steps) stand(x * S, 1, [ground(x - 52, x + 52, G.y + 24, G.y + 80)]);
  const hang = (m: number, a: number, b: number) => { const x = X1 + m; lamp(new THREE.Vector3(x, fl + 3.25, zc - 0.0183 * m), 'hang', 1.2, 6.4, [ground(G.x1 + a / S, G.x1 + b / S, G.y - 16, G.y + 16)]); };
  hang(0.5, 2.6, 5.6); hang(6.2, 2.6, 11.6); hang(10.2, 4.1, 15.6);
  return out;
}

/** Everything that stands: call after gateHeights(). */
export function morroGate(f: FortGrid, S: number): THREE.Group {
  const G = GATE, low = !groundTier(), grp = new THREE.Group(); grp.name = 'morro_gate';
  const M = { wall: stone('wall'), dressed: stone('dressed'), column: stone('column'), white: stone('white'), vault: stone('vault'), bridge: stone('bridge'), coping: stone('coping'), dark: stone('dark'),
    iron: new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.75, metalness: 0.5 }), pave: new THREE.MeshStandardMaterial({ map: tex('mr_deck'), color: 0xd9d3c8, roughness: 0.94 }), pave2: new THREE.MeshStandardMaterial({ map: tex('mr_deck'), color: 0xb7b0a4, roughness: 0.94 }),
    brick: new THREE.MeshStandardMaterial({ map: tex('mr_brick'), color: 0xa88478, roughness: 0.92 }), bronze: new THREE.MeshStandardMaterial({ color: 0x3d5d4b, roughness: 0.7, metalness: 0.35 }) };
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const mg = new Merge(), zc = G.y * S;

  // ---- the gate: x to the right, y up from the deck, z out towards the bridge
  const F = frame(new THREE.Vector3(G.x1 * S, G.floor, zc), 0, 1), put = (mat: THREE.Material) => (g: THREE.BufferGeometry) => mg.add(g, mat, 2.4, F);
  const wall = put(M.wall), dr = put(M.dressed), col = put(M.column), W = 4.5, dS = (G.slab - G.x1) * S, dB = (G.back - G.x1) * S, sp = 2.25;
  { const s = poly([[-W, -4.6], [W, -4.6], [W, 8], [-W, 8]]); s.holes.push(archPath(0, 3.2, 0, sp)); wall(extrude(s, dS).translate(0, 0, -dS)); }
  for (const s of [-1, 1]) wall(box(s > 0 ? 2.4 : -W, s > 0 ? W : -2.4, -4.6, 7.98, -dB, -dS + 0.01));
  { const s = poly([[-1.86, 0], [1.86, 0], [1.86, 4.06], [-1.86, 4.06]]); s.holes.push(archPath(0, 3.2, 0, sp)); dr(extrude(s, 0.05)); } // the panel the arch is cut in
  for (const s of [-1, 1]) { dr(box(Math.min(s * 1.8, s * 2.02), Math.max(s * 1.8, s * 2.02), 0, 4.06, 0, 0.13)); dr(box(Math.min(s * 2.02, s * 2.27), Math.max(s * 2.02, s * 2.27), 0, 4.06, 0, 0.2)); }
  dr(box(-2.02, 2.02, 3.94, 4.06, 0, 0.13));
  for (let i = 0; i < 15; i++) { const u = (k: number) => -2.02 + (4.04 * k) / 15, a = u(i) + 0.012, b = u(i + 1) - 0.012, k = 1.16, e = rnd() * 0.02; (i % 3 === 1 ? wall : dr)(extrude(poly([[a, 4.06], [b, 4.06], [b * k, 4.56 + e], [a * k, 4.56 + e]]), 0.15 + rnd() * 0.03)); } // flat arch
  arms((g) => mg.add(g, M.white, 2.4, new THREE.Matrix4().multiplyMatrices(F, new THREE.Matrix4().makeTranslation(0, 4.4, 0.0))), low);
  for (const s of [-1, 1]) {
    const lr = (a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a]);
    dr(box(...lr(2.18, 4.5), -4.6, 0.6, 0, 0.98)); dr(box(...lr(2.12, 4.56), 0.6, 0.7, 0, 1.05)); dr(box(...lr(2.18, 4.66), -4.6, -0.35, 0, 1.3)); // the pedestal goes down into the moat
    for (const x of [2.66, 3.72]) column(col, s * x, 0.5, 0.7, 6.56, 0.375, low ? 12 : 22);
    col(box(...lr(4.16, 4.5), 0.7, 6.32, 0, 0.2)); dr(box(...lr(4.12, 4.54), 6.32, 6.56, 0, 0.27)); dr(box(...lr(4.12, 4.54), 0.7, 0.9, 0, 0.27)); // the pilaster behind
  }
  // entablature
  dr(box(-4.5, 4.5, 6.56, 6.74, -dS, 0.84)); dr(box(-4.53, 4.53, 6.74, 6.92, -dS, 0.88)); dr(box(-4.58, 4.58, 6.92, 6.99, -dS, 0.95)); wall(box(-4.5, 4.5, 6.99, 7.56, -dS, 0.8));
  const gly = (x: number) => { for (const t of [-0.12, 0, 0.12]) dr(box(x + t - 0.045, x + t + 0.045, 7.0, 7.5, 0.78, 0.86)); dr(box(x - 0.18, x + 0.18, 7.5, 7.56, 0.78, 0.88)); for (let i = -2; i <= 2; i++) dr(box(x + i * 0.07 - 0.02, x + i * 0.07 + 0.02, 6.86, 6.92, 0.86, 0.92)); };
  for (let i = -3; i <= 3; i++) gly(i * 1.25); gly(-4.3); gly(4.3);
  for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 1.25; dr(at(new THREE.TorusGeometry(0.2, 0.035, 6, low ? 12 : 20), x, 7.27, 0.81)); dr(ball(x, 7.27, 0.81, 0.06, 0.06, 0.06, 0, 7)); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; dr(ball(x + Math.cos(a) * 0.11, 7.27 + Math.sin(a) * 0.11, 0.8, 0.055, 0.03, 0.035, a, 6)); } }
  for (let x = -4.45; x <= 4.46; x += 0.178) dr(box(x - 0.05, x + 0.05, 7.6, 7.7, 0.78, 0.94));
  dr(box(-4.5, 4.5, 7.56, 7.7, -dS, 0.84)); dr(box(-4.66, 4.66, 7.7, 7.78, -dS, 1.02)); dr(box(-4.86, 4.86, 7.78, 7.92, -dS, 1.2)); mg.add(box(-4.94, 4.94, 7.92, 8, -dS, 1.28), M.coping, 2.4, F);
  // pediment
  { const top = 2.46, m = top / 4.98, y0 = 8; wall(extrude(poly([[-4.6, y0], [4.6, y0], [0, y0 + top - 0.18]]), dS + 0.66).translate(0, 0, -dS));
    for (const [a, b, z, mat] of [[0, 0.12, 1.3, M.coping], [0.12, 0.28, 1.2, M.dressed], [0.28, 0.37, 1.04, M.dressed], [0.37, 0.5, 0.86, M.dressed], [0.72, 0.8, 0.74, M.dressed]] as [number, number, number, THREE.Material][]) mg.add(extrude(chevron(y0, top, m, a, b), z + dS).translate(0, 0, -dS), mat, 2.4, F);
    dr(box(-0.13, 0.13, y0, y0 + top - 0.4, 0.5, 0.78)); dr(box(-3.3, 3.3, y0, y0 + 0.1, 0.5, 0.74));
    if (!low) for (let i = 1; i < 26; i++) for (const s of [-1, 1]) { const x = s * i * 0.155; dr(box(x - 0.04, x + 0.04, y0 + top - m * Math.abs(x) - 0.52, y0 + top - m * Math.abs(x) - 0.43, 0.6, 0.93)); } } // dentils up the slopes
  // the vaulted way in, under the walk that now goes right across it
  { const L = (G.vault - G.slab) * S, sh = new THREE.Matrix4().set(1, 0, 0.0183, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); // (the tunnel runs a degree off the square)
    mg.add(extrude(notchShape(6, 6.56, [{ c: 0, w: 3.6, spring: 2.4 }], -0.4), L).translate(0, 0, -dS - L), M.vault, 2.4, new THREE.Matrix4().multiplyMatrices(F, sh));
    for (const x of [2352, 2380, 2408]) { const g = notchShape(3.66, 4.25, [{ c: 0, w: 3.36, spring: 2.38 }], 0); mg.add(extrude(g, 0.42).translate(0, 0, -(x - G.x1) * S), M.dressed, 2.4, new THREE.Matrix4().multiplyMatrices(F, sh)); } } // ribs

  // ---- the bridge: world axes
  const br = (g: THREE.BufferGeometry, mat: THREE.Material = M.bridge, uv: number | null = 2.4) => mg.add(g, mat, uv), zN = (G.y - G.dOut) * S, zS = (G.y + G.dOut) * S, X0 = G.x0 * S, X1 = G.x1 * S, xm = (X0 + X1) / 2, fl = G.floor;
  const spring = (w: number) => CROWN - w / 2;
  br(extrude(notchShape(X1 - X0, fl - 0.05, ARCHES.map((a) => ({ c: a.x * S - xm, w: a.w, spring: spring(a.w) })), FOOT), zS - zN).translate(xm, 0, zN));
  for (const a of ARCHES) {
    const c = a.x * S, r = a.w / 2, y = spring(a.w), south = a.kind === 'open';
    for (const z of south ? [zN, zS] : [zN]) { // a ring of voussoirs, flush with worn render in places
      const n = Math.round((Math.PI * (r + 0.15)) / 0.42); for (let i = 0; i < n; i++) { const t0 = (i / n) * Math.PI + 0.008, t1 = ((i + 1) / n) * Math.PI - 0.008, R = r + 0.34 + (i % 2) * 0.07, o = 0.05 + rnd() * 0.035, P = (q: number, t: number): [number, number] => [Math.cos(t) * q, Math.sin(t) * q];
        br(extrude(poly([P(r, t0), P(R, t0), P(R, t1), P(r, t1)]), o).translate(c, y, z === zN ? z - o : z), M.bridge); } }
    if (a.kind !== 'open') br(box(c - r - 0.1, c + r + 0.1, FOOT, CROWN + 0.05, a.kind === 'shut' ? zN + 0.22 : zS - 0.55, zS - 0.05), a.kind === 'shut' ? M.vault : M.bridge);
    if (a.kind === 'shut') continue;
    for (const z of south ? [zN + 0.32, zS - 0.32] : [zN + 0.32]) { // the grille
      const n = Math.round(a.w / 0.17), ft = 31.2; for (let i = 1; i < n; i++) { const x = -r + (i / n) * a.w, t = y + Math.sqrt(Math.max(0, r * r - x * x)), th = i === n >> 1 ? 0.03 : 0.013; br(box(c + x - th, c + x + th, ft, t, z - 0.013, z + 0.013), M.iron); }
      for (const v of [31.85, 32.7, y + 0.45]) { const k = v > y ? Math.sqrt(r * r - (v - y) ** 2) : r; br(box(c - k, c + k, v - 0.025, v + 0.025, z - 0.018, z + 0.018), M.iron); }
    }
  }
  { const south = (G.lawn + 4) * S; br(box(X0, X1 - 0.9, fl - 0.34, fl - 0.1, zN - 0.1, zN), M.coping); br(box(X0, south, fl - 0.34, fl - 0.1, zS, zS + 0.1), M.coping); } // string course
  for (let i = 0; i <= ARCHES.length; i++) { // drains between the arches, and what ran out of them
    const A = ARCHES[i - 1], B = ARCHES[i], x = (A && B ? (A.x + A.w / 2 / S + B.x - B.w / 2 / S) / 2 : A ? A.x + A.w / 2 / S + 5 : B.x - B.w / 2 / S - 8) * S;
    for (const z of i < 3 ? [-1, 1] : [-1]) { const w = z < 0 ? zN : zS; br(box(x - 0.13, x + 0.13, fl - 0.62, fl - 0.5, Math.min(w, w + z * 0.3), Math.max(w, w + z * 0.3)), M.coping); br(box(x - 0.17, x + 0.17, FOOT, fl - 0.62, Math.min(w, w + z * 0.07), Math.max(w, w + z * 0.07)), M.dark); }
  }
  // parapets: a thick wall under a wide sloped coping
  const prof: [number, number][] = [[-0.25, -0.1], [0.25, -0.1], [0.25, 0.62], [-0.25, 0.62]], cope: [number, number][] = [[-0.34, 0.6], [0.34, 0.6], [0.34, 0.69], [0.2, 0.86], [0.07, 0.94], [-0.07, 0.94], [-0.2, 0.86], [-0.34, 0.69]];
  const along = (p: [number, number][], x0: number, x1: number, z: number, mat: THREE.Material) => br(extrude(poly(p), x1 - x0).rotateY(Math.PI / 2).translate(x0, fl, z), mat);
  const rail = (x0: number, x1: number, side: number) => { const z = zc + side * ((G.dIn + G.dOut) / 2) * S; along(prof, x0, x1, z, M.bridge); for (let x = x0; x < x1 - 0.01;) { const e = x + 1.5 + rnd() * 0.9 > x1 - 0.7 ? x1 : x + 1.5 + rnd() * 0.9; along(cope.map(([a, b]) => [a, b + (b > 0.61 ? rnd() * 0.012 : 0)]), x + 0.006, e - 0.006, z, rnd() < 0.3 ? M.dressed : M.coping); x = e; } };
  const end = (x: number, side: number, w = 0.36) => { const z = zc + side * ((G.dIn + G.dOut) / 2) * S; br(box(x - w, x + w, fl - 0.1, fl + 1.02, z - w, z + w)); br(new THREE.ConeGeometry((w + 0.07) * Math.SQRT2, 0.24, 4, 1).rotateY(Math.PI / 4).translate(x, fl + 1.14, z), M.coping); };
  for (const s of [-1, 1]) end(G.x1 * S - LAMP_IN, s);
  const pe = X1 - 0.98; rail((G.x0 + 6) * S, pe, -1); rail((G.x0 + 6) * S, G.steps[0] * S, 1); rail(G.steps[1] * S, pe, 1);
  for (const s of [-1, 1]) end((G.x0 + 6) * S, s); for (const x of G.steps) end(x * S, 1, 0.3);
  // steps up to the lawn, and the dark wall that holds it beside the gate
  { const [a, b] = G.steps, z0 = zc + 16 * S, n = 6, H = 16 * RISE, t = (16 * S) / n; for (let i = 0; i < n; i++) br(box(a * S, b * S, fl - 0.4, fl + (H * (i + 0.5)) / n + 0.02, z0 + i * t, z0 + (i + 1) * t + 0.02), M.coping);
    for (const x of [a * S - 0.2, b * S]) br(box(x, x + 0.2, fl - 0.4, fl + 0.98, zS, zS + 1.2), M.bridge);
    const [c, d] = G.retain, zr = zc + 24.4 * S; br(box(c * S, d * S, fl - 0.3, fl + 1.5, zr, zr + 0.65), M.dark); br(box(c * S - 0.04, d * S, fl + 1.5, fl + 1.58, zr - 0.05, zr + 0.71), M.coping); br(box(c * S, c * S + 0.4, fl - 0.3, fl + 1.5, zr + 0.4, zr + 2.2), M.dark); }
  // the deck: old brick, and what is left of the grey slabs on top of it
  { const w = G.dIn * S, x0 = X0 + 0.2; br(new THREE.PlaneGeometry(X1 - x0 + 0.1, 2 * w).rotateX(-Math.PI / 2).translate((x0 + X1 + 0.1) / 2, fl - 0.02, zc), M.brick, 1.1);
    const nx = 24, nz = 4, px = (X1 - x0) / nx, pz = (2 * w) / nz, worn = (i: number, j: number) => Math.sin(i * 0.9 + j * 2.1) + Math.sin(i * 0.37 - j * 1.3) + (j === 1 || j === 2 ? 0.5 : -0.5) + (rnd() - 0.5) * 1.1;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const q = Math.max(worn(i, j), rnd() < 0.05 ? 0.5 : -9); if (q > 1.05) continue; // gone
      const P: [number, number][] = [], bad = q > 0.1 ? 0.42 : q > -0.6 ? 0.12 : 0.015, cx = x0 + (i + 0.5) * px, cz = zc - w + (j + 0.5) * pz, hx = px / 2 - 0.004, hz = pz / 2 - 0.004;
      const side = (ax: number, az: number, bx: number, bz: number) => { for (let k = 0; k < 4; k++) { const t = k / 4, inn = 1 - bad * (k ? rnd() * 0.5 : 0.35 + rnd() * 0.5); P.push([(ax + (bx - ax) * t) * inn, (az + (bz - az) * t) * inn]); } };
      side(-hx, -hz, hx, -hz); side(hx, -hz, hx, hz); side(hx, hz, -hx, hz); side(-hx, hz, -hx, -hz);
      br(new THREE.ShapeGeometry(poly(P)).rotateX(-Math.PI / 2).translate(cx, fl + 0.012 + rnd() * 0.006, cz), rnd() < 0.35 ? M.pave2 : M.pave, 2.5);
    } }
  // sill: the paving goes on through the gate, slabs as wide as the way in
  { const a = X1 - 1, b = (G.back + 3) * S, n = 4, l = (b - a) / n; br(new THREE.PlaneGeometry(b - a, 3.7).rotateX(-Math.PI / 2).translate((a + b) / 2, fl - 0.015, zc), M.brick, 1.1);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (i * s !== 1) br(new THREE.PlaneGeometry(l - 0.03, 1.72).rotateX(-Math.PI / 2).translate(a + (i + 0.5) * l, fl + 0.02, zc + s * 0.88), i % 2 ? M.pave2 : M.pave, 2.5); }
  // two green bronze mortars on stone blocks, out on the lawn
  for (const [x, y] of [[2236, 1716], [2262, 1722]]) {
    const gy = f.h[Math.round((y - FORT.y0) / FORT.step) * FORT.cols + Math.round((x - FORT.x0) / FORT.step)], o = new THREE.Matrix4().makeTranslation(x * S, gy, y * S).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 + 0.12)), a = (g: THREE.BufferGeometry, m: THREE.Material) => mg.add(g, m, 2.4, o);
    for (const s of [-0.62, 0.62]) a(box(s - 0.42, s + 0.42, -0.2, 0.62, -0.6, 0.6), M.coping);
    a(box(-0.5, 0.5, 0.62, 0.8, -0.62, 0.62), M.bronze); for (const s of [-0.4, 0.4]) a(extrude(poly([[-0.45, 0], [0.45, 0], [0.18, 0.42], [-0.18, 0.42]]), 0.1).rotateY(Math.PI / 2).translate(s - 0.05, 0.8, 0), M.bronze);
    a(new THREE.LatheGeometry([[0, -0.42], [0.2, -0.4], [0.27, -0.2], [0.27, 0.05], [0.24, 0.08], [0.24, 0.5], [0.31, 0.56], [0.31, 0.66], [0.17, 0.66], [0.16, 0.2], [0, 0.2]].map(([r, v]) => new THREE.Vector2(r, v)), low ? 10 : 18).rotateX(0.75).translate(0, 1.16, 0.05), M.bronze);
  }
  grp.userData.tris = mg.build(grp, 'morro_gate');
  return grp;
}

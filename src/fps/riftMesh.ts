// The Rift Lancer and its dropship, as plain numbers: no three.js in here, so the same shapes make the 3D models (rift3d.ts) and,
// through art_src/rift/, the painted 2D sprites. Metres; both face +x, y is up. Every face is flat; bevels are lighter than the plates
// they edge, so black armour still reads against dark ground.
export type V3 = readonly [number, number, number];
export interface RiftPart { /** plates */ pos: number[]; nor: number[]; col: number[]; /** what shines by itself */ gpos: number[]; gcol: number[] }
interface Look { c: number; /** bevel */ e?: number; glow?: boolean }

const BLACK: Look = { c: 0x17181f, e: 0x4a4860 }, PLATE: Look = { c: 0x23242e, e: 0x6a6684 }, JOINT: Look = { c: 0x0c0d11, e: 0x24252d }, STEEL: Look = { c: 0x3b3d49, e: 0x8f8ca6 };
export const RIFT_GLOW = 0xb46bff, WARDEN_GLOW = 0x66deff;
const rgb = (h: number): V3 => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

class Kit {
  readonly part: RiftPart = { pos: [], nor: [], col: [], gpos: [], gcol: [] };
  /** 1, or -1 to build the mirrored side */
  side = 1;
  private n = 0;
  private tri(a: V3, b: V3, c: V3, col: V3, glow?: boolean) {
    const s = this.side, m = (p: V3): V3 => [p[0], p[1], p[2] * s], A = m(a), B = s > 0 ? m(b) : m(c), C = s > 0 ? m(c) : m(b), n = cross(sub(B, A), sub(C, A));
    if (Math.hypot(...n) < 1e-9) return; const u = unit(n), P = this.part;
    for (const p of [A, B, C]) { if (glow) { P.gpos.push(...p); P.gcol.push(...col); } else { P.pos.push(...p); P.nor.push(...u); P.col.push(...col); } }
  }
  /** A flat convex face; `mid` = a point inside the body, to know which way is out. */
  face(p: V3[], hex: number, mid: V3, glow?: boolean) {
    const q = p.reduce<V3>((s, v) => [s[0] + v[0] / p.length, s[1] + v[1] / p.length, s[2] + v[2] / p.length], [0, 0, 0]); let n: V3 = [0, 0, 0];
    for (let i = 0; i < p.length; i++) { const c = cross(sub(p[i], q), sub(p[(i + 1) % p.length], q)); n = [n[0] + c[0], n[1] + c[1], n[2] + c[2]]; }
    const d = sub(q, mid), out = n[0] * d[0] + n[1] * d[1] + n[2] * d[2] >= 0, v = glow ? 1 : 0.94 + ((this.n++ * 37) % 13) / 100, col = rgb(hex).map((x) => Math.min(1, x * v)) as unknown as V3;
    for (let i = 1; i + 1 < p.length; i++) if (out) this.tri(p[0], p[i], p[i + 1], col, glow); else this.tri(p[0], p[i + 1], p[i], col, glow);
  }
  /** Rings of points joined up; `edge` marks the bands that are bevels. */
  loft(rings: V3[][], look: Look, edge: (i: number) => boolean = () => false) {
    const mids = rings.map((r) => r.reduce<V3>((s, v) => [s[0] + v[0] / r.length, s[1] + v[1] / r.length, s[2] + v[2] / r.length], [0, 0, 0])), e = look.e ?? look.c;
    for (let i = 0; i + 1 < rings.length; i++) { const a = rings[i], b = rings[i + 1], mid = lerp(mids[i], mids[i + 1], 0.5); for (let j = 0; j < a.length; j++) { const k = (j + 1) % a.length; this.face([a[j], a[k], b[k], b[j]], edge(i) || (a.length === 8 && j % 2 === 1) ? e : look.c, mid, look.glow); } }
    const z = rings.length - 1; this.face(rings[0], look.c, mids[1], look.glow); this.face(rings[z], look.c, mids[z - 1], look.glow);
  }
  /** A plate: a box with cut corners, narrowing to `top` (x, z) at its upper end, turned by rot (x, y, z). */
  slab(at: V3, size: V3, look: Look, o: { rot?: V3; top?: [number, number]; shift?: number; b?: number } = {}) {
    const [w, h, d] = [size[0] / 2, size[1] / 2, size[2] / 2], b = Math.min(o.b ?? 0.18 * Math.min(...size), w * 0.9, h * 0.9, d * 0.9), [tx, tz] = o.top ?? [1, 1], [rx, ry, rz] = o.rot ?? [0, 0, 0];
    const turn = (p: V3): V3 => { let [x, y, z] = p; [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)]; [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)]; [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)]; return [x + at[0], y + at[1], z + at[2]]; };
    const ring = (y: number, inset: number): V3[] => { const t = (y / h + 1) / 2, X = w * (1 + (tx - 1) * t) - inset, Z = d * (1 + (tz - 1) * t) - inset, c = Math.min(b, X * 0.8, Z * 0.8), s = (o.shift ?? 0) * t; return ([[X - c, Z], [-X + c, Z], [-X, Z - c], [-X, -Z + c], [-X + c, -Z], [X - c, -Z], [X, -Z + c], [X, Z - c]] as const).map(([x, z]) => turn([x + s, y, z])); };
    this.loft([ring(-h, b), ring(-h + b, 0), ring(h - b, 0), ring(h, b)], look, (i) => i !== 1);
  }
  /** A bar along a path; `r` its half thickness at each point. */
  tube(path: V3[], r: number[], look: Look, seg = 6, flat = 1) {
    this.loft(path.map((p, i) => { const f = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])), s = unit(cross(Math.abs(f[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], f)), u = cross(f, s); return Array.from({ length: seg }, (_, k) => { const a = (k / seg) * Math.PI * 2, x = Math.cos(a) * r[i] * flat, y = Math.sin(a) * r[i]; return [p[0] + s[0] * x + u[0] * y, p[1] + s[1] * x + u[1] * y, p[2] + s[2] * x + u[2] * y] as V3; }); }), look);
  }
  /** A blade: a diamond section (chord along the first axis given, thickness across) following a path. */
  blade(st: { at: V3; chord: V3; up: V3 }[], look: Look) {
    this.loft(st.map(({ at, chord, up }) => ([[1, 0], [0.12, 1], [-1, 0], [0.12, -1]] as const).map(([c, u]) => [at[0] + chord[0] * c + up[0] * u, at[1] + chord[1] * c + up[1] * u, at[2] + chord[2] * c + up[2] * u] as V3)), look);
  }
  both(f: (s: 1 | -1) => void) { for (const s of [1, -1] as const) { this.side = s; f(s); } this.side = 1; }
}
const G = (c: number): Look => ({ c, glow: true });

export interface LancerParts { body: RiftPart; arms: RiftPart; /** hip at the origin; drawn at ±LANCER.hipZ */ leg: RiftPart }
export const LANCER = { hipY: 1.02, hipZ: 0.17, height: 2.25 } as const;
/** The trooper. `warden` carries a bolt rifle instead of the lance. */
export function lancerMesh(warden = false): LancerParts {
  const glow = warden ? WARDEN_GLOW : RIFT_GLOW, hot = G(warden ? 0xc4f4ff : 0xe6c8ff), g = G(glow), b = new Kit();
  // hips and waist
  b.slab([0, 1.03, 0], [0.28, 0.2, 0.3], JOINT); b.slab([0, 1.2, 0], [0.22, 0.2, 0.26], JOINT); b.slab([0.12, 1.02, 0], [0.09, 0.24, 0.16], BLACK, { top: [1, 1.5] });
  b.both(() => { b.slab([0.05, 0.9, 0.235], [0.27, 0.32, 0.07], PLATE, { rot: [-0.24, 0, 0], top: [0.75, 1] }); b.slab([-0.15, 0.92, 0.12], [0.07, 0.34, 0.17], BLACK, { rot: [0, 0, 0.26] }); });
  // chest: a wedge with the rift core burning in it
  b.slab([0.02, 1.48, 0], [0.31, 0.42, 0.36], BLACK, { top: [1.12, 1.4], b: 0.06 });
  b.both(() => { b.slab([0.17, 1.55, 0.13], [0.1, 0.24, 0.21], PLATE, { rot: [0, -0.3, -0.12], top: [0.9, 1.15], b: 0.03 }); b.slab([0.15, 1.33, 0.09], [0.08, 0.13, 0.14], BLACK, { rot: [0, -0.2, 0.2] }); });
  b.loft([[[0.215, 1.6, 0], [0.225, 1.47, 0.055], [0.205, 1.31, 0], [0.225, 1.47, -0.055]], [[0.24, 1.55, 0], [0.25, 1.47, 0.025], [0.235, 1.37, 0], [0.25, 1.47, -0.025]]], hot);
  b.slab([-0.03, 1.72, 0], [0.24, 0.1, 0.26], JOINT);
  // helmet: a long skull with a crest swept back, and one slit of light
  const sec = (x: number, y: number, h: number, w: number): V3[] => [[x, y + h, w * 0.45], [x, y + h * 0.45, w], [x, y - h * 0.5, w * 0.8], [x, y - h, w * 0.35], [x, y - h, -w * 0.35], [x, y - h * 0.5, -w * 0.8], [x, y + h * 0.45, -w], [x, y + h, -w * 0.45]];
  b.loft([sec(0.25, 1.85, 0.05, 0.05), sec(0.18, 1.88, 0.11, 0.1), sec(0.02, 1.92, 0.16, 0.135), sec(-0.13, 1.95, 0.13, 0.115), sec(-0.24, 1.99, 0.06, 0.06)], PLATE);
  b.both(() => {
    b.face([[0.274, 1.885, 0], [0.274, 1.85, 0], [0.205, 1.862, 0.098], [0.075, 1.905, 0.146], [0.2, 1.915, 0.1]], glow, [0, 1.9, 0], true); b.face([[0.279, 1.876, 0], [0.279, 1.858, 0], [0.212, 1.872, 0.1], [0.212, 1.9, 0.1]], warden ? 0xe4faff : 0xf4e6ff, [0, 1.9, 0], true);
    b.blade([{ at: [0.1, 2.03, 0.075], chord: [0.07, 0, 0], up: [0, 0, 0.02] }, { at: [-0.16, 2.13, 0.11], chord: [0.07, -0.02, 0], up: [0, 0, 0.018] }, { at: [-0.42, 2.17, 0.15], chord: [0.02, 0, 0], up: [0, 0, 0.004] }], BLACK);
  });
  b.blade([{ at: [0.12, 2.04, 0], chord: [0, 0.05, 0], up: [0, 0, 0.022] }, { at: [-0.12, 2.13, 0], chord: [0, 0.085, 0], up: [0, 0, 0.024] }, { at: [-0.44, 2.24, 0], chord: [0, 0.012, 0], up: [0, 0, 0.005] }], STEEL);
  // shoulders: three plates each, the top one a hook
  b.both(() => {
    b.slab([-0.01, 1.7, 0.34], [0.34, 0.12, 0.25], PLATE, { rot: [0.32, 0, 0], top: [0.72, 0.7], b: 0.035 }); b.slab([-0.01, 1.59, 0.41], [0.29, 0.1, 0.17], BLACK, { rot: [0.55, 0, 0], b: 0.03 }); b.slab([-0.01, 1.5, 0.44], [0.23, 0.09, 0.12], BLACK, { rot: [0.75, 0, 0], b: 0.025 });
    b.blade([{ at: [0.03, 1.73, 0.42], chord: [0.12, 0, 0], up: [0, 0.035, 0.02] }, { at: [-0.12, 1.88, 0.52], chord: [0.09, -0.03, 0], up: [0, 0.02, 0.02] }, { at: [-0.32, 2.02, 0.55], chord: [0.015, 0, 0], up: [0, 0.004, 0.004] }], STEEL);
    b.slab([0.165, 1.695, 0.34], [0.012, 0.018, 0.15], g, { rot: [0.32, 0, 0], b: 0.003 });
    // drop thrusters on the back
    b.slab([-0.24, 1.53, 0.12], [0.18, 0.36, 0.15], BLACK, { rot: [0, 0, -0.12], top: [0.8, 0.9], b: 0.035 }); b.slab([-0.27, 1.335, 0.12], [0.1, 0.03, 0.1], hot, { b: 0.01 });
    b.blade([{ at: [-0.28, 1.6, 0.18], chord: [0, 0.14, 0], up: [0.012, 0, 0.02] }, { at: [-0.5, 1.72, 0.3], chord: [0.02, 0.1, 0], up: [0.01, 0, 0.016] }, { at: [-0.72, 1.92, 0.4], chord: [0, 0.015, 0], up: [0.003, 0, 0.003] }], PLATE);
    b.slab([-0.335, 1.55, 0.12], [0.012, 0.2, 0.03], g, { rot: [0, 0, -0.12], b: 0.003 });
  });
  // arms and weapon, in one piece: they thrust together
  const a = new Kit(), L = warden ? 1.28 : 1.3;
  const arm = (sh: V3, el: V3, ha: V3) => { a.tube([sh, lerp(sh, el, 0.5), el], [0.06, 0.07, 0.05], JOINT, 6); a.tube([lerp(sh, el, 0.2), lerp(sh, el, 0.75)], [0.085, 0.07], BLACK, 8); a.tube([el, lerp(el, ha, 0.35), lerp(el, ha, 0.92)], [0.06, 0.085, 0.055], PLATE, 8); a.slab(el, [0.12, 0.13, 0.11], STEEL, { b: 0.03 }); a.slab(ha, [0.11, 0.09, 0.09], JOINT, { b: 0.025 }); };
  arm([-0.01, 1.58, 0.36], [-0.14, 1.27, 0.42], [0.12, L - 0.01, 0.24]); arm([-0.01, 1.58, -0.36], [0.2, 1.3, -0.34], [0.52, L + 0.035, 0.16]);
  if (warden) {
    a.slab([0.42, 1.33, 0.2], [0.78, 0.13, 0.09], BLACK, { b: 0.025 }); a.slab([0.3, 1.42, 0.2], [0.34, 0.06, 0.06], PLATE, { b: 0.015 }); a.slab([-0.02, 1.29, 0.2], [0.26, 0.15, 0.07], PLATE, { rot: [0, 0, 0.16], b: 0.02 }); a.slab([0.28, 1.2, 0.2], [0.09, 0.18, 0.06], JOINT, { rot: [0, 0, 0.2] });
    for (const y of [1.3, 1.37]) a.tube([[0.78, y, 0.2], [1.14, y, 0.2]], [0.022, 0.017], STEEL, 6); a.slab([0.55, 1.335, 0.248], [0.4, 0.03, 0.012], g, { b: 0.003 }); a.slab([1.16, 1.335, 0.2], [0.03, 0.09, 0.03], hot, { b: 0.008 });
  } else {
    a.tube([[-1.02, 1.17, 0.27], [0.1, 1.29, 0.235], [1.12, 1.4, 0.2]], [0.024, 0.03, 0.028], STEEL, 6); a.tube([[-0.06, 1.273, 0.24], [0.26, 1.307, 0.229]], [0.042, 0.042], JOINT, 8); a.tube([[0.4, 1.322, 0.225], [0.66, 1.35, 0.216]], [0.042, 0.042], JOINT, 8);
    // the head: a split leaf of black steel round a burning edge
    for (const s of [1, -1]) a.blade([{ at: [1.04, 1.39 + s * 0.05, 0.202], chord: [0, 0.055, 0], up: [0, 0, 0.026] }, { at: [1.32, 1.42 + s * 0.12, 0.194], chord: [0.02, 0.062, 0], up: [0, 0, 0.022] }, { at: [1.72, 1.463 + s * 0.055, 0.18], chord: [0, 0.035, 0], up: [0, 0, 0.012] }, { at: [2.02, 1.495 + s * 0.012, 0.17], chord: [0, 0.006, 0], up: [0, 0, 0.003] }], PLATE);
    a.blade([{ at: [1.08, 1.395, 0.2], chord: [0, 0.03, 0], up: [0, 0, 0.012] }, { at: [1.4, 1.43, 0.19], chord: [0, 0.075, 0], up: [0, 0, 0.012] }, { at: [2.1, 1.503, 0.166], chord: [0, 0.008, 0], up: [0, 0, 0.003] }], hot);
    a.blade([{ at: [0.98, 1.385, 0.205], chord: [0.05, 0, 0], up: [0, 0.03, 0] }, { at: [0.9, 1.52, 0.207], chord: [0.035, 0, 0], up: [0, 0.006, 0.014] }, { at: [0.76, 1.66, 0.21], chord: [0.006, 0, 0], up: [0, 0, 0.003] }], STEEL); a.blade([{ at: [0.98, 1.385, 0.205], chord: [0.05, 0, 0], up: [0, 0.03, 0] }, { at: [0.93, 1.25, 0.203], chord: [0.035, 0, 0], up: [0, 0.006, 0.014] }, { at: [0.82, 1.1, 0.2], chord: [0.006, 0, 0], up: [0, 0, 0.003] }], STEEL);
    a.blade([{ at: [-0.98, 1.174, 0.268], chord: [0, 0.05, 0], up: [0, 0, 0.014] }, { at: [-1.24, 1.146, 0.276], chord: [0, 0.075, 0], up: [0, 0, 0.012] }, { at: [-1.46, 1.123, 0.283], chord: [0, 0.006, 0], up: [0, 0, 0.003] }], g);
  }
  // one leg, bent back at the hock like an insect's
  const l = new Kit(), kn: V3 = [0.19, -0.42, 0.02], ho: V3 = [-0.17, -0.69, 0.02], an: V3 = [0.03, -0.95, 0.02];
  l.tube([[0, 0, 0], kn], [0.095, 0.06], JOINT, 6); l.tube([lerp([0, 0, 0], kn, 0.1), lerp([0, 0, 0], kn, 0.5), lerp([0, 0, 0], kn, 0.93)], [0.1, 0.12, 0.075], BLACK, 8); l.slab([0.13, -0.24, 0.02], [0.07, 0.3, 0.14], PLATE, { rot: [0, 0, 0.42], b: 0.025 });
  l.slab([0.21, -0.42, 0.02], [0.13, 0.16, 0.13], STEEL, { rot: [0, 0, -0.3], top: [0.8, 0.8], b: 0.035 }); l.tube([kn, ho], [0.06, 0.05], JOINT, 6); l.tube([lerp(kn, ho, 0.12), lerp(kn, ho, 0.55), lerp(kn, ho, 0.95)], [0.075, 0.09, 0.06], BLACK, 8); l.tube([ho, an], [0.055, 0.045], JOINT, 6);
  l.slab([-0.045, -0.81, 0.02], [0.07, 0.27, 0.11], PLATE, { rot: [0, 0, 0.62], b: 0.025 }); l.blade([{ at: [-0.17, -0.68, 0.02], chord: [0.05, 0.05, 0], up: [0, 0, 0.03] }, { at: [-0.34, -0.57, 0.02], chord: [0.006, 0.006, 0], up: [0, 0, 0.004] }], STEEL);
  l.slab([0.07, -0.975, 0.02], [0.2, 0.09, 0.14], BLACK, { b: 0.03 }); for (const z of [-0.035, 0.075]) l.blade([{ at: [0.14, -0.975, z], chord: [0, 0.035, 0], up: [0, 0, 0.032] }, { at: [0.29, -1.005, z * 1.3], chord: [0, 0.006, 0], up: [0, 0, 0.006] }], STEEL);
  l.slab([0.2, -0.3, 0.094], [0.02, 0.13, 0.012], g, { rot: [0, 0, 0.42], b: 0.003 });
  return { body: b.part, arms: a.part, leg: l.part };
}

export interface CarrierParts { hull: RiftPart; /** hinge along x at the origin, the leaf reaches in to -z (the other one is its mirror image) */ door: RiftPart }
export const CARRIER = { doorY: -0.98, doorZ: 0.95, doorX: -0.5, /** the four engines: where the flames sit */ engines: [[1.9, -0.5, 3], [1.9, -0.5, -3], [-3.7, -0.15, 2.5], [-3.7, -0.15, -2.5]] as V3[], length: 13 } as const;
/** The dropship: a black crescent with its horns forward, four burning engines and a bay in its belly. */
export function carrierMesh(): CarrierParts {
  const k = new Kit(), g = G(RIFT_GLOW), hot = G(0xe6c8ff);
  const sec = (x: number, y: number, up: number, dn: number, w: number): V3[] => [[x, y + up, w * 0.34], [x, y + up * 0.55, w * 0.8], [x, y, w], [x, y - dn * 0.7, w * 0.72], [x, y - dn, w * 0.4], [x, y - dn, -w * 0.4], [x, y - dn * 0.7, -w * 0.72], [x, y, -w], [x, y + up * 0.55, -w * 0.8], [x, y + up, -w * 0.34]];
  k.loft([sec(6.4, -0.32, 0.1, 0.08, 0.16), sec(5.2, -0.16, 0.42, 0.34, 0.66), sec(3.3, 0.02, 0.86, 0.72, 1.24), sec(0.9, 0.12, 1.12, 1.02, 1.62), sec(-1.8, 0.18, 1.16, 1.04, 1.7), sec(-4.2, 0.36, 0.9, 0.72, 1.3), sec(-5.9, 0.62, 0.36, 0.26, 0.6)], BLACK);
  // plates over the back, each overlapping the next
  for (const [x, y, w, d] of [[3.6, 0.76, 1.5, 1.2], [2.0, 1.02, 1.7, 1.7], [0.2, 1.24, 1.8, 2.0], [-1.7, 1.33, 1.8, 2.0], [-3.4, 1.22, 1.5, 1.6]] as const) k.slab([x, y, 0], [w, 0.2, d], PLATE, { rot: [0, 0, x > 1 ? -0.17 : x < -3 ? 0.14 : -0.04], top: [0.82, 0.72], shift: -0.12, b: 0.07 });
  k.blade([{ at: [1.4, 1.2, 0], chord: [0.7, 0.1, 0], up: [0, 0, 0.11] }, { at: [-1.4, 1.9, 0], chord: [0.8, 0, 0], up: [0, 0, 0.09] }, { at: [-4.4, 2.5, 0], chord: [0.12, 0, 0], up: [0, 0, 0.02] }], STEEL);
  k.both(() => {
    // the pilot's slit
    k.loft([[[5.35, 0.1, 0.18], [5.42, -0.02, 0.2], [5.42, -0.04, 0.14], [5.35, 0.08, 0.126]], [[4.35, 0.36, 0.86], [4.42, 0.18, 0.93], [4.42, 0.16, 0.651], [4.35, 0.34, 0.602]]], hot);
    k.slab([4.6, -0.36, 0.45], [1.7, 0.26, 0.26], PLATE, { rot: [0, 0.3, 0.05], b: 0.07 });
    // the crescent: out, back and round to a horn that points forward
    const wing: { at: V3; chord: V3; up: V3 }[] = [
      { at: [-0.6, 0.35, 1.3], chord: [2.5, 0, 0], up: [0, 0.5, 0.06] }, { at: [-1.5, 0.62, 2.9], chord: [2.0, 0, -0.35], up: [0, 0.4, 0.08] }, { at: [-1.8, 0.86, 4.4], chord: [1.45, 0, -0.5], up: [0, 0.31, 0.06] },
      { at: [-0.9, 0.8, 5.6], chord: [0.75, 0, -0.85], up: [0, 0.25, 0] }, { at: [0.8, 0.5, 6.1], chord: [0.12, 0, -0.72], up: [0, 0.2, 0] }, { at: [2.9, 0.06, 5.75], chord: [0, 0, -0.42], up: [0, 0.12, 0] }, { at: [4.9, -0.34, 4.9], chord: [0, 0, -0.04], up: [0, 0.02, 0] }];
    k.blade(wing, BLACK);
    k.blade([{ at: [0.5, 0.86, 1.6], chord: [0.75, 0, 0], up: [0, 0.1, 0] }, { at: [-0.9, 1.04, 3.2], chord: [0.75, 0, -0.1], up: [0, 0.09, 0] }, { at: [-1.5, 1.13, 4.6], chord: [0.45, 0, 0.15], up: [0, 0.05, 0] }], PLATE); // armour along the leading edge
    k.tube([[-3.36, 0.52, 2.4], [-3.52, 0.64, 3.3], [-3.27, 0.88, 4.9], [-1.66, 0.82, 6.46], [0.7, 0.52, 6.84], [2.4, 0.18, 6.36]], [0.03, 0.055, 0.06, 0.06, 0.05, 0.015], g, 5); // the light along its outer edge
    k.slab([-3.7, 1.3, 1.1], [1.9, 0.08, 0.5], STEEL, { rot: [-0.5, 0, 0.1], b: 0.03 }); k.blade([{ at: [-4.4, 0.85, 0.95], chord: [0.8, 0, 0], up: [0, 0.03, 0.08] }, { at: [-5.6, 1.7, 1.75], chord: [0.5, 0, 0], up: [0, 0.03, 0.06] }, { at: [-6.9, 2.5, 2.2], chord: [0.06, 0, 0], up: [0, 0.01, 0.01] }], PLATE);
    // engines, two a side: a black ring with fire in its belly, and an exhaust behind
    for (const [x, y, z, s] of [[1.9, -0.05, 3.0, 1], [-3.7, 0.25, 2.5, 0.9]] as const) {
      const ring = (yy: number, r: number): V3[] => Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * Math.PI * 2; return [x + Math.cos(a) * r * 1.25 * s, y + yy * s, z + Math.sin(a) * r * s]; });
      k.loft([ring(-0.46, 0.62), ring(-0.34, 0.74), ring(0.3, 0.72), ring(0.52, 0.46)], PLATE, (i) => i === 0); k.loft([ring(-0.5, 0.5), ring(-0.4, 0.56)], hot); k.slab([x - 0.95 * s, y + 0.06, z], [0.5 * s, 0.5 * s, 0.6 * s], JOINT, { b: 0.1 }); k.slab([x - 1.22 * s, y + 0.06, z], [0.06, 0.3 * s, 0.4 * s], g, { b: 0.02 });
      k.slab([x, y + 0.5 * s, z], [1.0 * s, 0.14, 0.5 * s], STEEL, { b: 0.05 }); k.slab([x + 0.1, y + 0.05, z - 0.85 * s], [0.6 * s, 0.26, 1.1 * s], JOINT, { b: 0.06 });
    }
    k.slab([-0.5, -0.86, 1.1], [3.4, 0.24, 0.2], STEEL, { b: 0.05 }); k.slab([-0.5, -0.9, 1.215], [2.8, 0.05, 0.02], g, { b: 0.006 }); // the rails of the bay
    k.slab([2.7, -0.86, 0.5], [0.14, 0.1, 0.14], G(0xfff0c8), { b: 0.03 });
  });
  k.slab([-0.5, -0.88, 0], [2.9, 0.06, 1.7], G(0x7a3fc4), { b: 0.02 }); // the bay's own light, seen when the doors are open
  const d = new Kit(); d.slab([0, -0.05, -0.46], [3.0, 0.1, 0.92], PLATE, { b: 0.035 }); d.slab([0, -0.1, -0.46], [2.2, 0.06, 0.4], BLACK, { b: 0.02 }); d.slab([0.9, -0.115, -0.46], [0.5, 0.03, 0.06], g, { b: 0.006 }); d.slab([-0.9, -0.115, -0.46], [0.5, 0.03, 0.06], g, { b: 0.006 });
  return { hull: k.part, door: d.part };
}

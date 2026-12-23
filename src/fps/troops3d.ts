// t201: Vanguard infantry sculpted in code after their 2D art (marine / odst / spartan x 3 tiers): armoured soldiers with a real walk.
// The legs are modelled straight; the stance and the stride come from the rig in creature.ts (aGait 0 = braced stance, 1 = walking).
import * as THREE from 'three';
import { Sculpt, creatureMaterial, filmMaterial, clamp01, mixN, noise3, type V3, type Surf } from './creature';

interface Look { armor: number; edge: number; cloth: number; visor: number; glow?: number; camo?: number; trim?: number; bulk: number; h: number; metal?: number; helmet?: number; pack?: boolean; patch?: number; nades?: boolean; gun: 'rifle' | 'scope' | 'launcher'; shield?: boolean; mark?: number }
const LOOK: Record<string, Look> = {
  unit_marine_0: { armor: 0x4b4a30, edge: 0x8a8560, cloth: 0x35341f, visor: 0xffa81e, camo: 0.35, bulk: 1, h: 1.8, gun: 'rifle' },
  unit_marine_1: { armor: 0x4d4c33, edge: 0x918b66, cloth: 0x3a3923, visor: 0xffa81e, camo: 0.6, bulk: 1, h: 1.8, gun: 'scope', helmet: 0x7d6f4b, pack: true, patch: 0x2f7fd6 },
  unit_marine_2: { armor: 0x22242a, edge: 0x646974, cloth: 0x17181c, visor: 0xff2a18, glow: 0.5, bulk: 1.04, h: 1.8, gun: 'scope', pack: true, nades: true, mark: 0xb02018 },
  unit_odst_0: { armor: 0x26282d, edge: 0x6c717b, cloth: 0x17181c, visor: 0x2a323e, bulk: 1.03, h: 1.82, gun: 'rifle', pack: true },
  unit_odst_1: { armor: 0x2a2d34, edge: 0x727885, cloth: 0x191a1f, visor: 0x1f6dff, glow: 0.45, bulk: 1.03, h: 1.82, gun: 'scope', pack: true, mark: 0x2458c8 },
  unit_odst_2: { armor: 0x25262b, edge: 0x6a6f79, cloth: 0x17181c, visor: 0xff2c1c, glow: 0.5, bulk: 1.05, h: 1.82, gun: 'scope', pack: true, trim: 0x9a6a2c, nades: true, mark: 0x9a6a2c },
  unit_spartan_0: { armor: 0x4d5136, edge: 0x99a074, cloth: 0x1c1d19, visor: 0xffa81e, metal: 0.3, bulk: 1.15, h: 1.94, gun: 'rifle' },
  unit_spartan_1: { armor: 0x5d6a59, edge: 0xb0bca8, cloth: 0x1c1f20, visor: 0xffa81e, metal: 0.4, bulk: 1.15, h: 1.94, gun: 'scope', patch: 0x3fa0ff, mark: 0x3f7fd0, shield: true },
  unit_spartan_2: { armor: 0x474a2f, edge: 0x92935f, cloth: 0x1c1d19, visor: 0x35e8ff, glow: 0.6, metal: 0.35, bulk: 1.18, h: 1.94, gun: 'launcher', trim: 0xa8712c },
};
type Row = [y: number, x: number, hx: number, hz: number, pow?: number, shade?: number];

function soldier(L: Look, d: number): THREE.Group {
  const k = new Sculpt(d), B = L.bulk, m = L.metal ?? 0.12, A: Surf = { c: L.armor, c2: L.edge, rough: 0.5, metal: m, camo: L.camo }, C: Surf = { c: L.cloth, c2: L.edge, rough: 0.92, camo: (L.camo ?? 0) * 0.8 }, T: Surf = L.trim ? { c: L.trim, rough: 0.35, metal: 0.6 } : { ...A, c: L.edge, camo: 0 };
  const DK: Surf = { c: 0x141516, c2: 0x3c3e40, rough: 0.6, metal: 0.1 }, GUN: Surf = { c: 0x1d1f21, c2: 0x54585c, rough: 0.42, metal: 0.5 }, near = d > 0.8;
  /** stacked cross-sections (x half-depth, z half-width, super-ellipse) */
  const loft = (rows: Row[], s: Surf, o: { z?: number; seg?: number; knee?: (y: number) => number; fold?: number; rows?: number; edge?: boolean } = {}) => {
    const seg = k.n(o.seg ?? 14, 8), N = k.n(o.rows ?? rows.length * 2, rows.length), at = (t: number) => { const u = t * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(u)), f = u - i, a = rows[i], b = rows[i + 1]; return [0, 1, 2, 3, 4, 5].map((q) => mixN(a[q] ?? (q === 4 ? 2.4 : 1), b[q] ?? (q === 4 ? 2.4 : 1), f)); };
    return k.grid(N + 2, seg, (r, c) => { const cap = r === 0 || r === N + 1, t = clamp01((r - 1) / (N - 1)), [y, x, hx, hz, pw, sh] = at(t), a = (c / seg) * Math.PI * 2, e = 2 / pw, ca = Math.cos(a), sa = Math.sin(a), f = o.fold ? (noise3(y * 26 + Math.sin(a) * 2, Math.cos(a) * 2, x * 9) - 0.5) * o.fold : 0, g = cap ? 0.001 : 1 + f;
      return { p: [x + Math.sign(ca) * Math.abs(ca) ** e * hx * g, y, (o.z ?? 0) + Math.sign(sa) * Math.abs(sa) ** e * hz * g], shade: sh * (1 + f * 2.2), knee: o.knee?.(y), mix: o.edge && (r <= 1 || r >= N) ? 0.8 : 0.08 }; }, s, true, rows[0][0] > rows[rows.length - 1][0]);
  };
  const hipY = 0.93, knY = 0.49;
  for (const sd of [-1, 1]) { // ---- legs
    const z = 0.1 * B * sd; k.rig = { hip: [0, hipY, z], knee: [0.01, knY, z], code: sd < 0 ? 3 : 3.5 };
    loft([[0.99, 0, 0.095 * B, 0.085 * B], [0.9, 0.005, 0.1 * B, 0.09 * B], [0.75, 0.012, 0.09 * B, 0.082 * B], [0.6, 0.008, 0.075 * B, 0.07 * B], [0.49, 0.004, 0.066 * B, 0.063 * B], [0.42, -0.008, 0.068 * B, 0.064 * B]], C, { z, fold: 0.13, rows: 13, knee: (y) => clamp01((knY + 0.035 - y) / 0.07) });
    loft([[0.47, -0.006, 0.064 * B, 0.062 * B], [0.35, -0.016, 0.072 * B, 0.066 * B], [0.2, -0.008, 0.056 * B, 0.054 * B], [0.1, 0, 0.055 * B, 0.052 * B]], C, { z, fold: 0.1, knee: () => 1 });
    k.slab([0.055 * B, 0.77, z + 0.02 * sd], [0.055 * B, 0.115, 0.072 * B], A, { pow: 7, rot: [0, -0.25 * sd, 0.05] }); // thigh plate
    k.slab([0.012, 0.79, z + 0.075 * B * sd], [0.062 * B, 0.1, 0.026], A, { pow: 7 });
    k.slab([0.068 * B, 0.5, z], [0.036, 0.062, 0.057 * B], A, { pow: 5.5, knee: 0.5 }); k.slab([0.092 * B, 0.505, z], [0.018, 0.034, 0.034 * B], T, { pow: 7, knee: 0.5, seg: 10, rings: 6 }); // knee
    k.slab([0.03 * B, 0.29, z], [0.057 * B, 0.135, 0.064 * B], A, { pow: 5.5, knee: 1, rot: [0, 0, 0.05] }); k.slab([0.076 * B, 0.3, z], [0.02, 0.1, 0.03], A, { pow: 7, knee: 1, shade: 1.12, seg: 10, rings: 6 }); // greave + shin ridge
    k.slab([-0.052 * B, 0.3, z], [0.03, 0.1, 0.045 * B], A, { pow: 3, knee: 1, shade: 0.8, seg: 10, rings: 6 });
    loft([[0.17, 0.0, 0.066 * B, 0.057 * B], [0.1, 0.012, 0.076 * B, 0.057 * B], [0.045, 0.045, 0.125 * B, 0.057 * B, 3], [0.022, 0.05, 0.132 * B, 0.06 * B, 3.4]], DK, { z, knee: () => 1, seg: 14 }); k.brick([0.05, 0.012, z], [0.122 * B, 0.012, 0.05 * B], { c: 0x0c0c0c, rough: 0.95 }, { knee: 1, b: 0.004 });
    k.slab([0.12 * B, 0.075, z], [0.055, 0.034, 0.053 * B], A, { pow: 3, knee: 1, shade: 0.85, seg: 10, rings: 6 }); // toe cap
  }
  k.rig = { hip: [0, 0, 0], knee: [0, 0, 0], code: 0 };
  // ---- torso: cloth core, belt, plate carrier
  loft([[0.9, 0, 0.1 * B, 0.12 * B], [0.98, 0, 0.115 * B, 0.165 * B], [1.1, 0.0, 0.1 * B, 0.145 * B], [1.25, 0.005, 0.12 * B, 0.17 * B], [1.42, -0.005, 0.118 * B, 0.18 * B], [1.5, -0.008, 0.085 * B, 0.12 * B], [1.56, 0.01, 0.055, 0.056]], C, { fold: 0.08, seg: 18, rows: 14 });
  loft([[1.0, 0.0, 0.122 * B, 0.175 * B, 3], [1.055, 0.0, 0.122 * B, 0.172 * B, 3]], DK, { seg: 18, rows: 3, edge: true });
  k.slab([0.095 * B, 0.93, 0], [0.035, 0.075, 0.06 * B], A, { pow: 3, rot: [0, 0, -0.15] }); // groin plate
  loft([[1.12, 0.012, 0.105 * B, 0.13 * B, 3, 0.8], [1.2, 0.018, 0.125 * B, 0.155 * B, 3], [1.32, 0.022, 0.152 * B, 0.186 * B, 3.2], [1.42, 0.012, 0.145 * B, 0.182 * B, 3], [1.49, 0.0, 0.1 * B, 0.13 * B, 2.6, 1.1]], A, { seg: 20, rows: 11, edge: true });
  for (const sd of [-1, 1]) { k.slab([0.148 * B, 1.345, 0.075 * B * sd], [0.03, 0.078, 0.07 * B], A, { pow: 7, rot: [0, -0.32 * sd, 0.12], shade: 1.12 }); if (L.trim) k.brick([0.176 * B, 1.41, 0.075 * B * sd], [0.008, 0.008, 0.055], T, { rot: [0, -0.32 * sd, 0.12], b: 0.003 }); k.slab([0.02, 1.2, 0.15 * B * sd], [0.07 * B, 0.055, 0.02], A, { pow: 7, shade: 0.85, seg: 10, rings: 6 }); k.brick([-0.02, 1.49, 0.1 * B * sd], [0.1, 0.014, 0.026], DK, { rot: [0, 0, 0.1] }); }
  for (let i = 0; i < 3; i++) k.slab([0.115 * B - i * 0.004, 1.165 - i * 0.045, 0], [0.024, 0.02, 0.075 * B], A, { pow: 7, shade: 0.9, seg: 10, rings: 5 }); // abs segments
  for (let i = -2; i <= 2; i++) if (i || !near) k.brick([0.118 * B - Math.abs(i) * 0.016, 1.03, i * 0.062 * B], [0.026, 0.046, 0.026], { ...C, c: L.nades ? 0x2c2e30 : L.cloth }, { rot: [0, -i * 0.24, 0], shade: 1.25 });
  for (const sd of [-1, 1]) { k.brick([-0.02, 1.0, 0.185 * B * sd], [0.05, 0.062, 0.03], C, { shade: 1.2, rot: [0.08 * sd, 0, 0] }); if (L.nades) for (const x of [0.03, 0.085]) k.ball([x, 1.12, 0.168 * B * sd], [0.022, 0.032, 0.022], { c: 0x2f3a22, c2: 0x9a9a8a, rough: 0.5, metal: 0.4 }, 8, 6, { mix: (n) => (n[1] > 0.7 ? 1 : 0) }); }
  k.slab([-0.13 * B, 1.32, 0], [0.035, 0.12, 0.12 * B], A, { pow: 7, shade: 0.85 }); // back plate
  if (L.pack) { k.brick([-0.21 * B, 1.33, 0], [0.065, 0.15, 0.125 * B], { ...C, c: L.armor }, { b: 0.03, shade: 0.9 }); k.brick([-0.285 * B, 1.27, 0], [0.022, 0.075, 0.09 * B], C, { b: 0.014, shade: 1.2 }); k.tube([[-0.2 * B, 1.51, -0.13], [-0.2 * B, 1.51, 0.13]], [0.042, 0.042], C, { seg: 9, shade: () => 1.2 }); if (near) k.tube([[-0.24, 1.45, -0.1], [-0.26, 1.78, -0.11]], [0.006, 0.003], DK, { seg: 4 }); }
  else if (B > 1.1) { k.slab([-0.19 * B, 1.36, 0], [0.05, 0.1, 0.11], A, { pow: 5, shade: 1.05 }); k.brick([-0.235 * B, 1.36, 0], [0.012, 0.05, 0.05], T); }
  // ---- arms: shoulder, elbow, wrist per side, hands on the weapon
  const gy = 1.405, gz = 0.085, arms: [V3, V3, V3][] = L.gun === 'launcher' ? [[[-0.01, 1.43, 0.215 * B], [-0.02, 1.2, 0.33], [0.25, 1.2, 0.16]], [[0.01, 1.43, -0.215 * B], [0.26, 1.2, -0.27], [0.5, 1.2, 0.0]]] : [[[-0.01, 1.43, 0.215 * B], [-0.02, 1.2, 0.34], [0.24, 1.27, 0.13]], [[0.01, 1.43, -0.215 * B], [0.27, 1.21, -0.25], [0.53, 1.33, 0.02]]];
  arms.forEach(([s, e, w], ai) => {
    const sd = ai ? -1 : 1, P = (a: V3, b: V3, t: number): V3 => [mixN(a[0], b[0], t), mixN(a[1], b[1], t), mixN(a[2], b[2], t)], fold = (t: number, a: number) => (noise3(t * 9 + ai * 5, Math.cos(a) * 1.6, Math.sin(a) * 1.6) - 0.5) * 0.16;
    k.tube([s, P(s, e, 0.25), P(s, e, 0.5), P(s, e, 0.75), e], [0.07 * B, 0.066 * B, 0.06 * B, 0.055 * B, 0.053 * B], C, { seg: 10, disp: fold }); k.ball(e, 0.054 * B, C, 9, 6);
    k.tube([e, P(e, w, 0.3), P(e, w, 0.65), w], [0.052 * B, 0.054 * B, 0.044 * B, 0.036 * B], C, { seg: 10, disp: fold });
    k.tube([P(e, w, 0.14), P(e, w, 0.2), P(e, w, 0.45), P(e, w, 0.8), P(e, w, 0.88)], [0.05 * B, 0.066 * B, 0.067 * B, 0.053 * B, 0.044 * B], A, { seg: 12, shade: (t) => (t < 0.15 || t > 0.9 ? 1.2 : 0.95), mix: (t) => (t < 0.1 ? 0.3 : 0) }); // gauntlet
    k.slab([e[0] - 0.03, e[1] - 0.012, e[2] + 0.02 * sd], [0.042, 0.05, 0.042], A, { pow: 3, seg: 10, rings: 6 }); // elbow pad
    k.slab([s[0], s[1] + 0.012, s[2] + 0.028 * sd], [0.093 * B, 0.082 * B, 0.062 * B], A, { pow: 3, rot: [-0.32 * sd, 0, 0], shade: 1.05 }); k.slab([s[0] - 0.004, s[1] - 0.075 * B, s[2] + 0.052 * sd], [0.078 * B, 0.045, 0.05 * B], A, { pow: 5.5, rot: [-0.22 * sd, 0, 0], shade: 0.85 }); // pauldron, two tiers
    if (L.trim) k.slab([s[0], s[1] - 0.05 * B, s[2] + 0.046 * sd], [0.09 * B, 0.01, 0.062 * B], T, { pow: 7, rot: [-0.32 * sd, 0, 0], seg: 12, rings: 5 });
    if (L.patch || L.mark) k.slab([s[0] + 0.01, s[1] + 0.012, s[2] + 0.08 * B * sd], [0.03, L.patch ? 0.03 : 0.012, 0.014], { c: L.patch ?? L.mark!, rough: 0.5, glow: 0.12 }, { pow: 2.2, rot: [-0.32 * sd, 0, 0], seg: 12, rings: 5 });
    const h: V3 = [w[0] + 0.035, w[1] + 0.005, w[2]]; k.slab(h, [0.05, 0.042, 0.036], DK, { pow: 3, seg: 10, rings: 6, shade: 1.3 }); // glove + fingers round the grip
    if (near) for (let i = 0; i < 4; i++) { const x = h[0] - 0.024 + i * 0.022; k.tube(ai ? [[x, h[1] - 0.02, h[2] - 0.03], [x + 0.004, h[1] - 0.012, h[2] + 0.055], [x + 0.004, h[1] + 0.03, h[2] + 0.092]] : [[h[0] + 0.03, h[1] + 0.03 - i * 0.022, h[2] + 0.02], [h[0] + 0.062, h[1] + 0.03 - i * 0.022, h[2] - 0.02], [h[0] + 0.03, h[1] + 0.03 - i * 0.022, h[2] - 0.05]], [0.0125, 0.0125, 0.009], DK, { seg: 5, shade: () => 1.25 }); }
    if (near) k.brick([h[0] - 0.005, h[1] + (ai ? 0 : 0.03), h[2] + (ai ? -0.036 : 0.034)], [0.03, 0.022, 0.006], A);
  });
  // ---- head: sealed helmet, wrap-round visor, brow, jaw guard, ear cups
  const hc: V3 = [0.055, 1.665, 0], HA: Surf = { ...A, c: L.helmet ?? L.armor }, R = 0.125;
  k.ball(hc, [R * 1.08, R * 1.02, R * 0.9], HA, 24, 16, { disp: (n) => 0.06 * Math.exp(-n[2] * n[2] * 40) * Math.max(0, n[1] + 0.2) + (n[1] < -0.35 ? -0.16 * (-n[1] - 0.35) * (n[0] > 0 ? 0.2 : 1.4) : 0) + (n[0] > 0.45 && Math.abs(n[1]) < 0.35 ? -0.04 : 0), shade: (n) => 0.8 + 0.3 * Math.max(0, n[1]), mix: (n) => 0.5 * Math.exp(-n[2] * n[2] * 90) * Math.max(0, n[1]) });
  const vis: Surf = { c: L.visor, c2: 0xffffff, rough: 0.1, metal: 0.35, glow: L.glow ?? 0.2 };
  const VR = k.n(6, 4), VC = k.n(17, 9), band = (r0: number, la0: number, la1: number, w0: number, w1: number, s: Surf, f = 0) => k.grid(VR, VC, (r, c) => { const t = r / (VR - 1), u = c / (VC - 1) * 2 - 1, la = mixN(la0, la1, t) + f * u * u, lo = u * mixN(w0, w1, t), q = r0 * (r === 0 || r === VR - 1 || c === 0 || c === VC - 1 ? 0.95 : 1), cl = Math.cos(la); return { p: [hc[0] + Math.cos(lo) * cl * R * 1.08 * q, hc[1] + Math.sin(la) * R * 1.02 * q, Math.sin(lo) * cl * R * 0.9 * q], shade: 0.6 + 0.65 * t * (1 - 0.35 * u * u), mix: t > 0.55 && t < 0.8 && Math.abs(u + 0.35) < 0.3 ? 0.35 : 0 }; }, s);
  band(1.07, -0.46, 0.17, 0.72, 1.22, vis, 0.1); band(1.13, 0.15, 0.36, 1.3, 1.2, HA, 0.05); band(1.12, -0.95, -0.46, 0.75, 0.72, HA, 0.12); // visor, brow, chin
  k.slab([hc[0] + R * 1.02, hc[1] + R * 0.32, 0], [0.04, 0.012, 0.07], HA, { pow: 3, rot: [0, 0, -0.22], shade: 1.15, seg: 12, rings: 6 });
  k.slab([hc[0] + R * 0.86, hc[1] - R * 0.72, 0], [0.034, 0.028, 0.045], HA, { pow: 3, rot: [0, 0, 0.3], shade: 0.8, seg: 12, rings: 6 }); // breather
  for (const sd of [-1, 1]) { k.slab([hc[0] - 0.005, hc[1] - 0.02, R * 0.9 * sd], [0.045, 0.05, 0.018], HA, { pow: 3, shade: 0.9, seg: 12, rings: 6 }); k.slab([hc[0] + 0.06, hc[1] - 0.065, R * 0.72 * sd], [0.05, 0.028, 0.016], HA, { pow: 3, rot: [0, 0.5 * sd, 0.2], seg: 10, rings: 6 }); if (B > 1.1 || L.trim) k.slab([hc[0] - 0.005, hc[1] - 0.01, R * 1.04 * sd], [0.024, 0.026, 0.008], T, { pow: 2.4, seg: 10, rings: 5 }); if (L.mark && !L.trim) k.slab([hc[0] + 0.02, hc[1] + R * 0.35, R * 0.86 * sd], [0.045, 0.007, 0.008], { c: L.mark, rough: 0.5 }, { pow: 5, rot: [0.35 * sd, 0, 0], seg: 10, rings: 5 }); }
  // ---- weapon along +X
  const b = (x: number, y: number, hx: number, hy: number, hz: number, s = GUN, o: Parameters<Sculpt['brick']>[3] = {}) => k.brick([x, gy + y, gz], [hx, hy, hz], s, { b: 0.006, ...o }), pipe = (x0: number, x1: number, r: number, y = 0, s = GUN, seg = 8) => k.tube([[x0, gy + y, gz], [x1, gy + y, gz]], [r, r], s, { seg });
  if (L.gun === 'launcher') {
    const y0 = -0.07, O: Surf = { ...A, metal: 0.45, camo: 0 }; b(0.3, y0, 0.2, 0.062, 0.055, O, { b: 0.018 }); b(0.28, y0 + 0.075, 0.14, 0.018, 0.026); b(0.06, y0 - 0.01, 0.06, 0.05, 0.035); b(0.27, y0 - 0.1, 0.02, 0.05, 0.02);
    for (let i = 0; i < 4; i++) k.tube([[0.5 + i * 0.1, gy + y0, gz], [0.592 + i * 0.1, gy + y0, gz]], [0.083 - i * 0.008, 0.077 - i * 0.008], i % 2 ? T : O, { seg: 14, shade: (t) => 0.8 + t * 0.4 }); pipe(0.88, 0.95, 0.047, y0, GUN, 14); k.ball([0.953, gy + y0, gz], [0.012, 0.037, 0.037], { c: 0xff3018, rough: 0.2, glow: 1.6 }, 12, 6); b(0.55, y0 - 0.1, 0.06, 0.02, 0.022);
  } else {
    b(0.3, 0, 0.14, 0.036, 0.022); b(0.32, 0.042, 0.13, 0.008, 0.012); b(0.55, -0.002, 0.12, 0.028, 0.024, GUN, { shade: 1.15 }); for (let i = 0; i < (near ? 4 : 0); i++) b(0.47 + i * 0.05, -0.002, 0.012, 0.018, 0.0262, { c: 0x060606, rough: 0.9 });
    b(0.11, -0.012, 0.055, 0.03, 0.017); b(0.045, -0.02, 0.014, 0.052, 0.02, DK); b(0.35, -0.09, 0.028, 0.062, 0.014, DK, { rot: [0, 0, 0.12] }); b(0.24, -0.07, 0.018, 0.045, 0.015, DK, { rot: [0, 0, -0.3] }); pipe(0.66, 0.86, 0.0105); pipe(0.82, 0.89, 0.017); b(0.65, 0.045, 0.008, 0.018, 0.005);
    if (L.gun === 'scope') { pipe(0.22, 0.4, 0.02, 0.083); pipe(0.385, 0.43, 0.028, 0.083, GUN, 10); pipe(0.2, 0.235, 0.025, 0.083, GUN, 10); b(0.3, 0.06, 0.03, 0.012, 0.01); k.ball([0.431, gy + 0.083, gz], [0.004, 0.023, 0.023], { c: L.mark ?? 0x3a6ea8, rough: 0.05, glow: 0.3 }, 10, 5); } else b(0.22, 0.06, 0.012, 0.014, 0.012);
  }
  const g = new THREE.Group(), geo = k.geometry(); g.add(new THREE.Mesh(geo, creatureMaterial({ grain: 34 }))); g.children[0].name = 'creature';
  if (L.shield) { const w = new Sculpt(d); w.grid(10, 9, (r, c) => { const t = r / 9, u = c / 8 * 2 - 1, wd = 0.27 * (1 - 0.55 * Math.abs(t - 0.45) ** 1.6 * 2.2), a = u * 0.75; return { p: [0.62 + Math.cos(a) * 0.12, 0.95 + t * 0.78, -0.3 + Math.sin(a) * wd * 1.4], shade: r === 0 || r === 9 || c === 0 || c === 8 ? 2.2 : 0.7 + 0.5 * ((r + c) % 2) }; }, { c: 0x9ed4ff, rough: 0.2 }); const f = new THREE.Mesh(w.geometry(), filmMaterial(0x5aa8ff, 0.4, 0.55)); f.renderOrder = 3; g.add(f); }
 g.userData.tris = k.tris; return g;
}
function scaleRig(g: THREE.BufferGeometry, f: number) { g.scale(f, f, f); for (const n of ['aRig', 'aRig2']) { const a = g.getAttribute(n); for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * f, a.getY(i) * f, a.getZ(i) * f); } g.computeBoundingBox(); g.computeBoundingSphere(); }
export const TROOP_BUILD: Record<string, (d: number) => THREE.Group> = Object.fromEntries(Object.entries(LOOK).map(([id, L]) => [id, (d: number) => { const g = soldier(L, d); if (L.h !== 1.8) for (const c of g.children) scaleRig((c as THREE.Mesh).geometry, L.h / 1.8); return g; }]));

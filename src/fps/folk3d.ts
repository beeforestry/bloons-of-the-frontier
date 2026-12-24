// t219: the troops without a Vanguard uniform, sculpted in code after their 2D art: Monkey Soldiers, Rangers, Paladins and the
// Line Watch. Same tools and walking rig as troops3d.ts (faces +x, 1 unit = 1 m; the legs stride in the vertex shader).
import * as THREE from 'three';
import { Sculpt, creatureMaterial, clamp01, mixN, noise3, type V3, type Surf } from './creature';

interface Folk {
  h: number; bulk: number; skin: number; torso: Surf; legs: Surf; boots: number; fore: Surf;
  monkey?: boolean; plate?: Surf; trim?: Surf; tunic?: Surf; hem?: number; cape?: Surf; belt?: number; quiver?: boolean; pouches?: number;
  hat: 'cap' | 'bandana' | 'goggles' | 'hood' | 'hair' | 'plume' | 'kettle' | 'helm' | 'wide'; hatC: number; crest?: number; hair?: number;
  arm: 'dart' | 'bow' | 'hammer' | 'sword' | 'musket'; armC?: number; glow?: number; shield?: { kind: 'round' | 'kite'; c: number; rim: number; sun?: number };
}
const S = (c: number, c2: number, rough = 0.9, metal = 0): Surf => ({ c, c2, rough, metal });
const FUR = S(0x5d3f26, 0x8a6440, 0.95), STEEL = S(0x7d8288, 0xc4c9cf, 0.36, 0.55), GOLD = S(0xb58a3a, 0xf0d088, 0.34, 0.6), LEATHER = S(0x4a3222, 0x7a5836, 0.8), OLIVE = S(0x55603a, 0x8b9462), DARK = S(0x26282c, 0x5e636b, 0.5, 0.25);
const monkey = { h: 1.42, bulk: 0.94, skin: 0xdcb48e, legs: FUR, boots: 0xb98a66, fore: FUR, monkey: true, arm: 'dart' as const };
const FOLK: Record<string, Folk> = {
  unit_monkey_soldier_0: { ...monkey, torso: FUR, plate: OLIVE, pouches: 0x6a7048, hat: 'cap', hatC: 0x5f6b40 },
  unit_monkey_soldier_1: { ...monkey, torso: FUR, plate: { ...S(0x58583a, 0x8d8a5e), camo: 0.6 }, fore: LEATHER, pouches: 0x4d5030, quiver: true, hat: 'bandana', hatC: 0x5a6038 },
  unit_monkey_soldier_2: { ...monkey, torso: S(0x1f2023, 0x44474c), legs: S(0x1f2023, 0x44474c), plate: DARK, trim: S(0x8a6a34, 0xc9a45c, 0.4, 0.5), fore: DARK, pouches: 0x7a1f1a, hat: 'goggles', hatC: 0x26282c, armC: 0xd8a83a },
  unit_ranger_0: { h: 1.78, bulk: 0.95, skin: 0xc08f6c, torso: LEATHER, tunic: S(0x5c3f28, 0x8a6642), hem: 0.62, legs: S(0x3a2c20, 0x5e4a36), boots: 0x3b2618, fore: LEATHER, cape: S(0x4a6632, 0x7e9a56), belt: 0x2c1d12, quiver: true, hat: 'hood', hatC: 0x4a6632, hair: 0x3a2618, arm: 'bow', armC: 0x6e4524 },
  unit_ranger_1: { h: 1.78, bulk: 0.95, skin: 0xc79a76, torso: S(0x4c4f48, 0x7c8076), tunic: S(0x474a44, 0x9a6f3c), hem: 0.6, legs: S(0x4a3a2a, 0x6c5640), boots: 0x3b2618, fore: LEATHER, belt: 0x5a3418, quiver: true, pouches: 0x5a3a20, hat: 'hair', hatC: 0x4a2e1a, hair: 0x4a2e1a, arm: 'bow', armC: 0x7a4c26 },
  unit_ranger_2: { h: 1.82, bulk: 0.98, skin: 0xc79a76, torso: S(0x1f4a2a, 0x4e8a54), plate: S(0x2f6a3a, 0x7fb06a, 0.42, 0.35), trim: GOLD, tunic: S(0x1e5a30, 0xc9a44a), hem: 0.55, legs: S(0x1f4a2a, 0x4e8a54), boots: 0x2c5a34, fore: S(0x2f6a3a, 0xc9a44a, 0.42, 0.35), cape: S(0x14502c, 0x2f8a4c), belt: 0x5a3a18, quiver: true, hat: 'wide', hatC: 0x1e4a2a, crest: 0xd2b04a, hair: 0x2c1c12, arm: 'bow', armC: 0xcaa03c, glow: 0.35 },
  unit_paladin_0: { h: 1.92, bulk: 1.16, skin: 0xc08f6c, torso: STEEL, plate: STEEL, trim: S(0x5e646b, 0x9ba1a8, 0.4, 0.5), tunic: S(0x23407c, 0xd8b050), hem: 0.52, legs: STEEL, boots: 0x6c7177, fore: STEEL, belt: 0x3a2616, hat: 'helm', hatC: 0x8a9097, arm: 'hammer', armC: 0x70757b, shield: { kind: 'round', c: 0x6a4426, rim: 0x8a9097 } },
  unit_paladin_1: { h: 1.94, bulk: 1.18, skin: 0xc08f6c, torso: STEEL, plate: S(0x9a9a92, 0xe0dccb, 0.32, 0.55), trim: GOLD, tunic: S(0x23407c, 0xd8b050), hem: 0.52, legs: S(0x9a9a92, 0xe0dccb, 0.32, 0.55), boots: 0x8a8678, fore: S(0x9a9a92, 0xe0dccb, 0.32, 0.55), belt: 0x5a3a18, hat: 'plume', hatC: 0xa8a698, crest: 0x2c56b4, arm: 'hammer', armC: 0x8a8f95, shield: { kind: 'kite', c: 0x28508f, rim: 0xc9a044, sun: 0xf0cc60 } },
  unit_paladin_2: { h: 1.97, bulk: 1.2, skin: 0xc08f6c, torso: S(0xcbb890, 0xfff0cc, 0.32, 0.5), plate: S(0xd6c6a0, 0xfff4d6, 0.3, 0.5), trim: { ...GOLD, glow: 0.12 }, tunic: S(0xe6dfcc, 0xf0cc60), hem: 0.52, legs: S(0xcbb890, 0xfff0cc, 0.32, 0.5), boots: 0xb8a47c, fore: S(0xd6c6a0, 0xfff4d6, 0.3, 0.5), belt: 0x8a6428, hat: 'plume', hatC: 0xdccba4, crest: 0xf4f0e6, arm: 'hammer', armC: 0xffb838, glow: 1.1, shield: { kind: 'kite', c: 0xe4dcc6, rim: 0xd2a63e, sun: 0xffc840 } },
  unit_line_watch_0: { h: 1.78, bulk: 1.04, skin: 0xc08f6c, torso: S(0x6a4e2c, 0x9a7a4c), tunic: S(0x74562f, 0xa88856), hem: 0.66, legs: S(0x4a3826, 0x6c563c), boots: 0x4a2f1a, fore: LEATHER, belt: 0x2e1d10, hat: 'kettle', hatC: 0x8b9198, hair: 0x3a2618, arm: 'sword', shield: { kind: 'round', c: 0x6e4826, rim: 0x5a6066 } },
  unit_line_watch_1: { h: 1.82, bulk: 1.1, skin: 0xc08f6c, torso: STEEL, plate: STEEL, trim: S(0x5e646b, 0x9ba1a8, 0.4, 0.5), legs: STEEL, boots: 0x6c7177, fore: STEEL, belt: 0x3a2616, hat: 'helm', hatC: 0x8a9097, arm: 'sword', shield: { kind: 'kite', c: 0x2c4f7c, rim: 0x9aa0a6, sun: 0xb8d2c4 } },
  unit_line_watch_2: { h: 1.8, bulk: 1.02, skin: 0xc08f6c, torso: S(0x2a4a7c, 0x5a80b4), plate: S(0x5a4632, 0x8a7050, 0.6, 0.2), tunic: S(0x27456f, 0xb08a4a), hem: 0.58, legs: S(0x2c3038, 0x4c525c), boots: 0x53331c, fore: S(0x2a4a7c, 0xc4a46a), belt: 0x4a2c16, pouches: 0x4a2c16, hat: 'wide', hatC: 0x3a2a1c, hair: 0x2c1c12, arm: 'musket', armC: 0x6a3f20 },
  unit_line_watch_3: { h: 1.82, bulk: 1.05, skin: 0xc08f6c, torso: S(0x7a2430, 0xb05a5a), plate: STEEL, trim: GOLD, tunic: S(0x742030, 0xd8b050), hem: 0.56, legs: S(0x24262c, 0x4c525c), boots: 0x3a2418, fore: S(0x7a2430, 0xd8b050), belt: 0x4a2c16, pouches: 0x4a2c16, hat: 'wide', hatC: 0x1d1a1c, crest: 0xe8e2d4, hair: 0x2c1c12, arm: 'musket', armC: 0x4a2c18 },
};

function folk(F: Folk, d: number): THREE.Group {
  const k = new Sculpt(d), B = F.bulk, near = d > 0.8, M = !!F.monkey, SK: Surf = { c: F.skin, c2: 0xf0c8a4, rough: 0.75 }, BT: Surf = { c: F.boots, c2: 0x8a6a4a, rough: M ? 0.8 : 0.7, metal: F.plate?.metal && !M && F.legs.metal ? 0.4 : 0 }, P = F.plate, T = F.trim ?? P;
  const mixV = (a: V3, b: V3, t: number): V3 => [mixN(a[0], b[0], t), mixN(a[1], b[1], t), mixN(a[2], b[2], t)], plated = !!P?.metal && P.metal > 0.3;
  const hipY = 0.93, knY = 0.49, loft = k.loft.bind(k);
  const cloth = (rows: number, cols: number, f: Parameters<Sculpt['grid']>[2], q: Surf) => { k.grid(rows, cols, f, q); k.grid(rows, cols, f, q, false, true); }; // seen from both sides
  for (const sd of [-1, 1]) { // legs: thigh, shin, boot or bare foot, knee plates on the armoured ones
    const z = 0.1 * B * sd; k.rig = { hip: [0, hipY, z], knee: [0.01, knY, z], code: sd < 0 ? 3 : 3.5 };
    loft([[0.99, 0, 0.098 * B, 0.09 * B], [0.88, 0.005, 0.105 * B, 0.094 * B], [0.72, 0.012, 0.088 * B, 0.08 * B], [0.58, 0.008, 0.07 * B, 0.066 * B], [0.49, 0.004, 0.062 * B, 0.06 * B], [0.42, -0.008, 0.062 * B, 0.058 * B]], F.legs, { z, fold: plated ? 0.02 : 0.12, rows: 12, knee: (y) => clamp01((knY + 0.035 - y) / 0.07) });
    loft([[0.47, -0.006, 0.06 * B, 0.058 * B], [0.34, -0.018, 0.068 * B, 0.06 * B], [0.2, -0.006, 0.05 * B, 0.047 * B], [0.09, 0, 0.046 * B, 0.044 * B]], F.legs, { z, fold: plated ? 0.02 : 0.08, knee: () => 1 });
    if (M) { // monkey feet: long toes; greaves on the commando
      k.slab([0.05, 0.035, z], [0.11, 0.034, 0.05], SK, { knee: 1, pow: 2.6, seg: 14, rings: 8 }); k.tube([[0, 0.14, z], [0.012, 0.05, z]], [0.046, 0.044], SK, { seg: 9, knee: () => 1 }); if (P?.metal) { k.slab([0.03, 0.29, z], [0.052, 0.13, 0.062], P, { pow: 5, knee: 1 }); k.slab([0.06, 0.5, z], [0.036, 0.055, 0.055], T!, { pow: 4, knee: 0.5 }); } if (near) for (let i = -1; i <= 1; i++) k.tube([[0.12, 0.034, z + i * 0.03], [0.18, 0.024, z + i * 0.036]], [0.018, 0.013], SK, { seg: 6, knee: () => 1 });
    } else {
      loft([[0.34, -0.012, 0.074 * B, 0.069 * B], [0.31, -0.012, 0.076 * B, 0.07 * B], [0.18, -0.002, 0.064 * B, 0.057 * B], [0.1, 0.012, 0.074 * B, 0.054 * B], [0.045, 0.045, 0.122 * B, 0.054 * B, 3], [0.012, 0.05, 0.13 * B, 0.056 * B, 3.4]], BT, { z, knee: () => 1, seg: 14 });
      k.brick([0.05, 0.008, z], [0.122 * B, 0.01, 0.05 * B], { c: 0x120d0a, rough: 0.95 }, { knee: 1, b: 0.004 });
    }
    if (plated && P) { k.slab([0.055 * B, 0.76, z], [0.052 * B, 0.12, 0.074 * B], P, { pow: 5 }); k.slab([0.07 * B, 0.5, z], [0.036, 0.062, 0.057 * B], T!, { pow: 4, knee: 0.5 }); k.slab([0.032 * B, 0.28, z], [0.055 * B, 0.13, 0.062 * B], P, { pow: 5, knee: 1 }); }
  }
  k.rig = { hip: [0, 0, 0], knee: [0, 0, 0], code: 0 };
  // torso
  loft([[0.9, 0, 0.1 * B, 0.125 * B], [0.98, 0, 0.115 * B, 0.165 * B], [1.1, 0, (M ? 0.125 : 0.1) * B, 0.145 * B], [1.25, 0.005, 0.125 * B, 0.17 * B], [1.42, -0.005, 0.118 * B, 0.18 * B], [1.5, -0.008, 0.085 * B, 0.12 * B], [1.57, 0.012, 0.055, 0.056]], F.torso, { fold: plated ? 0.02 : 0.08, seg: 18, rows: 14 });
  if (P) { // vest or breastplate
    loft([[1.04, 0.0, 0.126 * B, 0.16 * B, 3, 0.8], [1.2, 0.012, 0.136 * B, 0.166 * B, 3], [1.34, 0.018, 0.15 * B, 0.188 * B, 3], [1.43, 0.008, 0.138 * B, 0.176 * B, 3], [1.49, 0, 0.1 * B, 0.13 * B, 2.6, 1.1]], P, { seg: 20, rows: 11, edge: true });
    if (T && T !== P) k.tube(Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * Math.PI * 2; return [0.012 + Math.cos(a) * 0.14 * B, 1.1, Math.sin(a) * 0.178 * B]; }), Array(13).fill(0.012), T, { seg: 6 });
    if (M) { k.brick([0.153 * B, 1.24, 0], [0.006, 0.17, 0.008], { c: 0x17160f, rough: 0.6 }); for (const sd of [-1, 1]) k.brick([0.148 * B, 1.35, 0.085 * B * sd], [0.02, 0.04, 0.046], P, { shade: 1.2, b: 0.008 }); }
  }
  const belt = F.belt ?? 0x2c2116; loft([[1.0, 0, 0.13 * B, 0.18 * B, 3], [1.055, 0, 0.13 * B, 0.178 * B, 3]], { c: belt, c2: 0x8a6a3a, rough: 0.7 }, { seg: 18, rows: 3, edge: true }); k.brick([0.134 * B, 1.028, 0], [0.012, 0.03, 0.034], T && T !== P ? T : GOLD, { b: 0.006 });
  if (F.pouches) for (const i of [-1, 1]) for (const j of [0, 1]) k.brick([0.1 * B - j * 0.07, 0.985, (0.085 + j * 0.085) * B * i], [0.028, 0.044, 0.032], { c: F.pouches, c2: 0x9a8a60, rough: 0.8 }, { rot: [0, -i * (0.4 + j * 0.8), 0], b: 0.008, shade: 1.15 });
  if (F.tunic) { // skirt of the tunic, open at the front so the legs can stride; hem = its lowest y
    const R = k.n(8, 5), C = k.n(34, 18), hem = F.hem ?? 0.6;
    for (const sd of [-1, 1]) cloth(R, C / 2 | 0, (r, c) => { const t = r / (R - 1), n = (C / 2 | 0) - 1, a = sd * mixN(0.12 + t * 0.16, Math.PI - 0.02, c / n), w = 1 + t * 0.42, f = 1 + Math.sin(a * 9) * 0.05 * t; return { p: [Math.cos(a) * 0.128 * B * w * f - t * 0.01, mixN(1.02, hem, t) + (Math.cos(a) > 0.3 ? 0.03 * t : 0), Math.sin(a) * 0.178 * B * w * f], shade: 0.75 + 0.35 * (0.5 + 0.5 * Math.sin(a * 9)), mix: r === R - 1 ? 0.9 : 0 }; }, F.tunic!);
    if (plated) cloth(R, k.n(6, 4), (r, c) => { const n = k.n(6, 4) - 1, t = r / (R - 1), u = c / n * 2 - 1; return { p: [0.15 * B + t * 0.03 - u * u * 0.02, mixN(1.0, 0.56, t), u * 0.075 * B], shade: 0.9 + 0.15 * Math.sin(u * 7), mix: r === R - 1 || c === 0 || c === n ? 0.9 : 0 }; }, F.tunic!);
  }
  if (F.cape) { // from the shoulders to the calves, folds that fan out
    const R = k.n(12, 7), C = k.n(22, 11);
    cloth(R, C, (r, c) => { const t = r / (R - 1), u = c / (C - 1) * 2 - 1, a = Math.PI + u * mixN(1.5, 0.95, t), w = mixN(0.21, 0.3, t) * B, f = 1 + Math.sin(u * 13) * 0.07 * t; return { p: [Math.cos(a) * mixN(0.15, 0.34, t) * B * f, mixN(1.52, 0.34, t) + 0.03 * Math.sin(u * 13) * (r === R - 1 ? 1 : 0), Math.sin(a) * w * 1.05 * f], shade: 0.7 + 0.4 * (0.5 + 0.5 * Math.sin(u * 13)), mix: r === R - 1 ? 0.6 : 0 }; }, F.cape);
    k.tube(Array.from({ length: 11 }, (_, i): V3 => { const a = (i / 10) * Math.PI * 2; return [0.005 + Math.cos(a) * 0.115, 1.51 - Math.cos(a) * 0.02, Math.sin(a) * 0.17 * B]; }), Array(11).fill(0.035), F.cape, { seg: 8 });
  }
  if (F.quiver) { k.tube([[-0.2 * B, 1.12, 0.06], [-0.215 * B, 1.52, -0.09]], [0.052, 0.062], LEATHER, { seg: 10, shade: (t) => (t > 0.85 ? 1.3 : 1) }); if (near) for (let i = 0; i < 5; i++) { const o = (i - 2) * 0.02; k.tube([[-0.21 * B + o, 1.5, -0.09 + o * 0.6], [-0.225 * B + o, 1.68, -0.15 + o]], [0.006, 0.006], { c: 0xb08a58, rough: 0.8 }, { seg: 4 }); k.brick([-0.224 * B + o, 1.67, -0.148 + o], [0.003, 0.035, 0.016], { c: 0x6e8a4a, rough: 0.9 }); } }

  // ---- arms and what they hold (right = +z)
  const bow = F.arm === 'bow', gun = F.arm === 'musket', long = M ? 1.12 : 1;
  const R0: V3 = [-0.01, 1.43, 0.215 * B], L0: V3 = [0.01, 1.43, -0.215 * B];
  const arms: [V3, V3, V3][] = bow ? [[R0, [-0.06, 1.4, 0.45], [0.12, 1.47, 0.18]], [L0, [0.3, 1.41, -0.25], [0.58, 1.43, -0.14]]]
    : gun ? [[R0, [-0.02, 1.2, 0.36], [0.2, 1.33, 0.14]], [L0, [0.27, 1.21, -0.25], [0.55, 1.36, 0.02]]]
    : [[R0, [-0.05, 1.16, 0.33 * B], [0.24 * long, M ? 1.16 : 1.02, 0.29 * B]], [L0, [0.0, 1.16, -0.33 * B], F.shield ? [0.25, 1.16, -0.24 * B] : [-0.1, 0.92, -0.33 * B]]];
  arms.forEach(([s, e, w], ai) => {
    const sd = ai ? -1 : 1, fold = (t: number, a: number) => plated ? 0 : (noise3(t * 9 + ai * 5, Math.cos(a) * 1.6, Math.sin(a) * 1.6) - 0.5) * 0.14, U = M && !P?.metal ? FUR : F.torso;
    k.tube([s, mixV(s, e, 0.3), mixV(s, e, 0.7), e], [0.072 * B, 0.067 * B, 0.058 * B, 0.053 * B], U, { seg: 10, disp: fold }); k.ball(e, 0.054 * B, U, 9, 6); k.ball([s[0], s[1] - 0.004, s[2] - 0.012 * sd], [0.082 * B, 0.08 * B, 0.072 * B], U, 14, 9);
    k.tube([e, mixV(e, w, 0.3), mixV(e, w, 0.7), w], [0.053 * B, 0.057 * B, 0.046 * B, 0.036 * B], F.fore, { seg: 10, disp: fold, shade: (t) => (t > 0.85 ? 1.2 : 1) });
    if (plated && P) { k.slab([s[0], s[1] + 0.015, s[2] + 0.03 * sd], [0.105 * B, 0.09 * B, 0.075 * B], P, { pow: 2.6, rot: [-0.32 * sd, 0, 0] }); k.slab([s[0], s[1] - 0.06, s[2] + 0.055 * sd], [0.1 * B, 0.03, 0.066 * B], T!, { pow: 4, rot: [-0.32 * sd, 0, 0] }); k.slab(e, [0.056, 0.056, 0.056], T!, { pow: 3, seg: 10, rings: 6 }); }
    const hs: Surf = plated ? { ...P!, c: P!.c } : M || bow && ai === 1 ? SK : F.belt ? SK : LEATHER; k.slab([w[0] + 0.03, w[1], w[2]], [0.05, 0.043, 0.04], hs, { pow: 2.6, seg: 10, rings: 7 });
    if (near) for (let i = 0; i < 4; i++) k.tube([[w[0] + 0.045, w[1] + 0.03 - i * 0.021, w[2] - 0.034 * sd], [w[0] + 0.078, w[1] + 0.03 - i * 0.021, w[2]], [w[0] + 0.045, w[1] + 0.03 - i * 0.021, w[2] + 0.034 * sd]], [0.0125, 0.013, 0.0125], hs, { seg: 5 });
  });
  const rw = arms[0][2], lw = arms[1][2], hx = rw[0] + 0.045, G = F.glow ?? 0, wood = (c: number): Surf => ({ c, c2: 0xb48a58, rough: 0.7 });
  if (F.arm === 'dart') { // a throwing dart held point forward, level with the chest
    const c = F.armC ?? 0x7c8a4a; k.tube([[hx - 0.13, rw[1] + 0.01, rw[2]], [hx + 0.22, rw[1] + 0.05, rw[2]]], [0.013, 0.013], wood(0x6a4a2a), { seg: 6 }); k.tube([[hx + 0.2, rw[1] + 0.048, rw[2]], [hx + 0.24, rw[1] + 0.052, rw[2]], [hx + 0.36, rw[1] + 0.066, rw[2]]], [0.014, 0.034, 0.002], F.armC ? { c, c2: 0xffe08a, rough: 0.3, metal: 0.6 } : STEEL, { seg: 8 });
    for (const r of [0, 1.05, 2.1]) k.brick([hx - 0.12, rw[1] + 0.012, rw[2]], [0.05, 0.034, 0.003], { c, rough: 0.9 }, { rot: [r, 0, 0.1], b: 0.002 });
  } else if (bow) {
    const c: Surf = { ...wood(F.armC!), glow: G * 0.5, metal: G ? 0.4 : 0, rough: G ? 0.35 : 0.6 }, bx = lw[0] + 0.05, by = lw[1], bz = lw[2], H = 0.68;
    k.tube([-1, -0.92, -0.7, -0.4, -0.1, 0.1, 0.4, 0.7, 0.92, 1].map((t): V3 => [bx + 0.03 - 0.3 * t * t + (Math.abs(t) > 0.95 ? 0.05 : 0), by + t * H, bz]), [0.008, 0.011, 0.016, 0.019, 0.021, 0.021, 0.019, 0.016, 0.011, 0.008], c, { seg: 7 });
    const tip = (t: number): V3 => [bx - 0.25, by + t * H * 0.96, bz], nock: V3 = [rw[0] + 0.07, rw[1] - 0.01, rw[2] - 0.03]; for (const t of [-1, 1]) k.tube([tip(t), nock], [0.0035, 0.0035], { c: 0xe8e0cc, rough: 0.6, glow: G }, { seg: 4 }); // drawn string
    k.tube([nock, [bx + 0.16, by + 0.012, bz + 0.02]], [0.006, 0.006], wood(0xa8804e), { seg: 5 }); k.tube([[bx + 0.15, by + 0.012, bz + 0.02], [bx + 0.23, by + 0.012, bz + 0.02]], [0.018, 0.001], { ...STEEL, glow: G * 1.5 }, { seg: 6 });
  } else if (gun) {
    const y = 1.41, z = 0.1, wd = wood(F.armC!); k.tube([[-0.03, y - 0.055, z], [0.14, y - 0.03, z], [0.3, y, z]], [0.044, 0.034, 0.026], wd, { seg: 8 }); k.brick([0.6, y - 0.01, z], [0.36, 0.018, 0.018], wd, { b: 0.008 }); k.tube([[0.28, y + 0.016, z], [1.2, y + 0.016, z]], [0.0155, 0.0125], STEEL, { seg: 8 });
    k.brick([0.3, y + 0.022, z + 0.024], [0.045, 0.016, 0.008], GOLD); k.tube([[0.29, y + 0.03, z + 0.03], [0.265, y + 0.075, z + 0.03]], [0.008, 0.012], STEEL, { seg: 6 }); for (const x of [0.52, 0.76, 0.94]) k.brick([x, y, z], [0.01, 0.028, 0.024], GOLD, { b: 0.005 });
    k.tube([[1.17, y - 0.008, z], [1.55, y - 0.008, z]], [0.012, 0.002], STEEL, { seg: 4 }); // bayonet
  } else if (F.arm === 'hammer') { // held low in front, head up and forward
    const a: V3 = [hx - 0.16, rw[1] + 0.2, rw[2] + 0.01], b: V3 = [hx + 0.34, rw[1] - 0.38, rw[2] + 0.02], ang = 0.71; k.tube([a, b], [0.02, 0.02], wood(0x4a2f1a), { seg: 8 }); k.ball(a, 0.032, T!, 8, 6); const HM: Surf = { c: F.armC!, c2: G ? 0xfff0b0 : 0xc8ccd0, rough: 0.35, metal: G ? 0.2 : 0.6, glow: G };
    k.brick(b, [0.17, 0.09, 0.09], HM, { rot: [0, 0, ang], b: 0.022 }); for (const t of [-1, 1]) k.brick([b[0] + Math.cos(ang) * 0.17 * t, b[1] + Math.sin(ang) * 0.17 * t, b[2]], [0.022, 0.107, 0.107], T!, { rot: [0, 0, ang], b: 0.016 });
  } else { // arming sword, point up and forward
    const a: V3 = [hx, rw[1], rw[2]], n: V3 = [0.62, 0.785, 0], at = (t: number): V3 => [a[0] + n[0] * t, a[1] + n[1] * t, a[2]]; k.tube([at(-0.1), at(0.07)], [0.015, 0.015], LEATHER, { seg: 7 }); k.ball(at(-0.12), 0.026, GOLD, 8, 6); k.brick(at(0.08), [0.014, 0.014, 0.1], GOLD, { rot: [0, 0, 0.9], b: 0.005 });
    k.slab(at(0.47), [0.4, 0.028, 0.007], STEEL, { pow: 2.4, rot: [0, 0, 0.902], seg: 12, rings: 10, shade: 1.2 });
  }
  if (F.shield) { // a dished plate strapped to the left arm, facing forward and out
    const sh = F.shield, kite = sh.kind === 'kite', C = k.n(28, 16), R = k.n(8, 5), cx = 0.36, cy = kite ? 1.1 : 1.12, cz = -0.32 * B, yaw = 0.45, H = kite ? 0.52 : 0.36, W = kite ? 0.3 : 0.36;
    const pt = (r: number, a: number, off: number): V3 => { const ya = Math.sin(a), w = kite ? (ya > 0 ? Math.min(1, 1.25 - ya * 0.3) : 1 - 0.55 * ya * ya) : 1, u = Math.cos(a) * W * w * r, v = (kite && ya > 0 ? Math.min(ya * 1.4, 1) * 0.72 : ya) * H * r, dp = off + 0.075 * (1 - r * r); return [cx + Math.cos(yaw) * dp + Math.sin(yaw) * u, cy + v, cz - Math.sin(yaw) * dp + Math.cos(yaw) * u]; };
    const FS: Surf = { c: sh.c, c2: kite ? sh.sun ?? sh.rim : 0x9a7040, rough: kite ? 0.45 : 0.75, metal: kite ? 0.25 : 0 };
    for (const [off, sg] of [[0.012, 1], [-0.012, -1]] as const) k.grid(R, C + 1, (r, c) => { const q = r / (R - 1), a = sg * (c / C) * Math.PI * 2, ray = kite && sg > 0 && sh.sun ? clamp01((0.62 * (0.55 + 0.45 * Math.abs(Math.cos(a * 4))) - q) * 9) : 0; return { p: pt(q, a, off), shade: kite ? 1 : 0.8 + 0.3 * Math.abs(Math.sin(pt(q, a, 0)[2] * 40)), mix: ray }; }, FS);
    k.tube(Array.from({ length: C + 1 }, (_, i) => pt(1, (i / C) * Math.PI * 2, 0)), Array(C + 1).fill(0.021), { c: sh.rim, c2: 0xffffff, rough: 0.4, metal: 0.5 }, { seg: 6 }); k.ball(pt(0, 0, 0.02), [0.055, 0.055, 0.055], { c: sh.rim, c2: 0xffffff, rough: 0.35, metal: 0.55 }, 12, 8);
  }

  // ---- head
  const hr = M ? 0.205 : 0.112, hc: V3 = M ? [0.07, 1.74, 0] : [0.035, 1.68, 0], HC: Surf = { c: F.hatC, c2: plated || F.hat === 'kettle' ? 0xd8dce0 : 0xa0a070, rough: plated || F.hat === 'kettle' ? 0.35 : 0.9, metal: plated || F.hat === 'kettle' ? 0.55 : 0 }, at = (x: number, y: number, z: number): V3 => [hc[0] + x * hr, hc[1] + y * hr, z * hr];
  if (!M) k.tube([[0.005, 1.5, 0], [0.02, 1.62, 0]], [0.056, 0.052], SK, { seg: 10 });
  if (M) {
    k.ball(hc, [hr, hr, hr * 0.95], FUR, 20, 14); k.ball(at(0.5, -0.02, 0), [hr * 0.62, hr * 0.74, hr * 0.78], SK, 18, 12); k.ball(at(0.86, -0.36, 0), [hr * 0.5, hr * 0.36, hr * 0.5], SK, 16, 10, { shade: (n) => 0.9 + 0.2 * n[1] }); // face and muzzle
    k.tube([at(1.24, -0.5, -0.3), at(1.35, -0.54, 0), at(1.24, -0.5, 0.3)], [0.005, 0.007, 0.005], { c: 0x3a2018, rough: 0.8 }, { seg: 5 });
    for (const sd of [-1, 1]) { k.ball(at(0, 0, 1.02 * sd), [hr * 0.24, hr * 0.36, hr * 0.14], SK, 12, 8); k.ball(at(1.06, 0.12, 0.3 * sd), hr * 0.12, { c: 0x120c08, rough: 0.1 }, 10, 7); k.ball(at(1.32, -0.2, 0.11 * sd), hr * 0.05, { c: 0x3a2018, rough: 0.7 }, 6, 4); k.slab(at(1.0, 0.36, 0.3 * sd), [0.014, 0.013, 0.034], FUR, { pow: 2.4, seg: 8, rings: 5, shade: 0.7 }); }
  } else if (F.hat !== 'helm' && F.hat !== 'plume') { // a face
    k.ball(hc, [hr * 0.98, hr * 1.18, hr * 0.86], SK, 20, 14, { disp: (n) => (n[1] < -0.3 && n[0] < 0.2 ? -0.12 : 0) + (n[0] > 0.6 && n[1] < -0.5 ? 0.05 : 0) });
    k.slab(at(1.02, -0.08, 0), [0.022, 0.026, 0.014], SK, { pow: 2, rot: [0, 0, 0.3], seg: 8, rings: 6 });
    for (const sd of [-1, 1]) { k.ball(at(0.86, 0.14, 0.33 * sd), hr * 0.13, { c: 0xe8e0d6, rough: 0.2 }, 8, 6); k.ball(at(0.95, 0.14, 0.34 * sd), hr * 0.075, { c: 0x1c120c, rough: 0.1 }, 6, 5); k.slab(at(0.93, 0.36, 0.34 * sd), [0.01, 0.007, 0.026], { c: F.hair ?? 0x3a2618, rough: 0.9 }, { pow: 2.4, seg: 8, rings: 4 }); k.ball(at(0, 0.02, 0.88 * sd), [0.018, 0.03, 0.012], SK, 8, 6); }
    const HR: Surf = { c: F.hair ?? 0x3a2618, c2: 0x7a5434, rough: 0.95 }; k.ball(at(-0.12, 0.22, 0), [hr * 1.0, hr * 1.08, hr * 0.97], HR, 18, 12, { disp: (n) => (n[0] > 0.35 && n[1] < 0.55 ? -0.4 : 0) + 0.06 * Math.sin(n[2] * 26) }); // hair, short beard
    k.ball(at(0.42, -0.72, 0), [hr * 0.52, hr * 0.44, hr * 0.62], HR, 14, 9, { disp: (n) => 0.05 * Math.sin(n[2] * 22) }); k.slab(at(0.95, -0.46, 0), [0.01, 0.007, 0.026], { c: 0x8a4a3a, rough: 0.7 }, { pow: 2.4, seg: 8, rings: 4 });
  }
  const brim = (y: number, rx: number, rz: number, up: number, tri = 0) => { const C = k.n(32, 18); for (const sg of [1, -1]) k.grid(4, C + 1, (r, c) => { const t = r / 3, a = sg * (c / C) * Math.PI * 2, w = 1 - tri * 0.2 * (0.5 + 0.5 * Math.cos(a * 3)); return { p: [hc[0] - 0.01 + Math.cos(a) * hr * mixN(0.8, rx * w, t), hc[1] + hr * y + t * t * hr * (up + tri * (0.5 + 0.5 * Math.cos(a * 3 + Math.PI)) * 0.0 + tri * (0.5 + 0.5 * Math.cos(a * 3)) * 0.55) + (sg > 0 ? 0.004 : -0.004), Math.sin(a) * hr * mixN(0.8, rz * w, t)], shade: sg > 0 ? 1 : 0.6, mix: r === 3 ? 0.4 : 0 }; }, HC); };
  if (F.hat === 'cap') { k.ball(at(-0.04, 0.42, 0), [hr * 1.06, hr * 0.8, hr * 1.02], HC, 20, 10, { disp: (n) => (n[1] < -0.1 ? -0.1 : n[1] > 0.6 ? -0.12 : 0) }); k.slab(at(1.12, 0.42, 0), [hr * 0.52, 0.01, hr * 0.62], HC, { pow: 2.4, rot: [0, 0, -0.2], seg: 14, rings: 6, shade: 0.85 }); }
  else if (F.hat === 'bandana') { k.ball(at(-0.04, 0.34, 0), [hr * 1.07, hr * 0.82, hr * 1.03], { ...HC, camo: 0.7 }, 20, 10); for (const z of [-0.02, 0.03]) k.tube([at(-1, 0.2, 0), [hc[0] - hr * 1.5, hc[1] - 0.02, z * 2], [hc[0] - hr * 1.9, hc[1] - 0.1, z * 3]], [0.02, 0.018, 0.006], { ...HC, camo: 0.7 }, { seg: 6 }); }
  else if (F.hat === 'goggles') { k.ball(at(-0.05, 0.26, 0), [hr * 1.08, hr * 0.96, hr * 1.04], { ...HC, metal: 0.3, rough: 0.4 }, 20, 12, { disp: (n) => (n[0] > 0.3 && n[1] < 0.1 ? -0.3 : 0) }); for (const sd of [-1, 1]) { k.ball(at(0.98, 0.2, 0.35 * sd), [hr * 0.2, hr * 0.27, hr * 0.33], DARK, 14, 8); k.ball(at(1.08, 0.2, 0.36 * sd), [hr * 0.16, hr * 0.2, hr * 0.26], { c: 0xffa020, c2: 0xffe0a0, rough: 0.08, glow: 0.35 }, 14, 8); } }
  else if (F.hat === 'hood') { const R = k.n(12, 7), C = k.n(24, 13); cloth(R, C, (r, c) => { const t = r / (R - 1), a = (c / (C - 1) * 2 - 1) * 2.35 + Math.PI, el = mixN(1.5, -1.25, t), cl = Math.cos(el), drop = t > 0.75 ? (t - 0.75) * 0.5 : 0; return { p: [hc[0] - 0.012 + Math.cos(a) * cl * hr * 1.35 - (t < 0.4 ? (0.4 - t) * 0.03 : 0), hc[1] + Math.sin(el) * hr * 1.42 + 0.008, Math.sin(a) * cl * hr * (1.2 + drop * 1.6)], shade: 0.75 + 0.3 * Math.abs(Math.cos(a * 2)), mix: c === 0 || c === C - 1 ? 0.6 : 0 }; }, HC); }
  else if (F.hat === 'kettle') { k.ball(at(-0.02, 0.5, 0), [hr * 1.05, hr * 0.9, hr * 1.0], HC, 20, 11, { disp: (n) => 0.05 * Math.exp(-n[2] * n[2] * 50) * Math.max(0, n[1]) }); brim(0.42, 1.65, 1.5, -0.16); }
  else if (F.hat === 'wide') { k.ball(at(-0.04, 0.66, 0), [hr * 0.98, hr * 0.72, hr * 0.94], HC, 18, 10); brim(0.42, 2.0, 1.9, 0.16, 0.8); k.tube(Array.from({ length: 13 }, (_, i): V3 => at(-0.04 + Math.cos(i / 12 * 6.283) * 1.0, 0.5, Math.sin(i / 12 * 6.283) * 0.96)), Array(13).fill(0.011), F.crest ? GOLD : LEATHER, { seg: 5 }); if (F.crest) k.tube([at(-0.2, 0.7, 0.9), at(-0.9, 1.5, 1.2), at(-2, 1.35, 1.1)], [0.012, 0.034, 0.006], { c: F.crest, c2: 0xffffff, rough: 0.95 }, { seg: 8 }); }
  else if (F.hat === 'helm' || F.hat === 'plume') { // close helm: skull, beaked visor with two slits, neck guard
    k.ball(hc, [hr * 1.24, hr * 1.38, hr * 1.12], HC, 24, 16, { disp: (n) => 0.05 * Math.exp(-n[2] * n[2] * 60) * Math.max(0, n[1]) + (n[1] < -0.5 ? 0.06 : 0) }); k.ball(at(0.5, -0.1, 0), [hr * 0.98, hr * 0.72, hr * 0.9], HC, 20, 12, { disp: (n) => 0.22 * Math.max(0, n[0]) * Math.exp(-n[2] * n[2] * 5), shade: (n) => 0.92 + 0.12 * n[1] });
    for (const sd of [-1, 1]) { k.slab(at(1.22, 0.3, 0.42 * sd), [0.03, 0.008, 0.036], { c: 0x050506, rough: 0.9 }, { pow: 3, rot: [0, -0.55 * sd, 0], seg: 10, rings: 5 }); k.ball(at(0.1, 0.12, 1.1 * sd), 0.02, T!, 8, 6); if (near) for (let i = 0; i < 3; i++) k.ball(at(1.42 - i * 0.12, -0.34, (0.2 + i * 0.16) * sd), 0.006, { c: 0x050506, rough: 0.9 }, 5, 4); }
    loft([[1.5, 0.0, 0.1 * B, 0.12 * B], [1.56, 0.012, 0.085, 0.09], [1.6, 0.02, 0.1, 0.1]], HC, { seg: 16, rows: 4, edge: true });
    if (F.crest) k.tube([at(0.6, 1.15, 0), at(0.45, 1.62, 0), at(0.05, 1.9, 0), at(-0.45, 1.98, 0), at(-0.95, 1.8, 0), at(-1.35, 1.35, 0), at(-1.55, 0.75, 0), at(-1.6, 0.1, 0)], [0.012, 0.04, 0.054, 0.06, 0.058, 0.05, 0.038, 0.008], { c: F.crest, c2: 0xffffff, rough: 0.95 }, { seg: 10, disp: (t, a) => 0.16 * Math.sin(a * 5 + t * 30) });
  }
  const g = new THREE.Group(), m = new THREE.Mesh(k.geometry(), creatureMaterial({ grain: 34 })); m.name = 'creature'; g.add(m); g.userData.tris = k.tris; return g;
}
export const FOLK_LOOKS: Record<string, { h: number; build: (d: number) => THREE.Group }> = Object.fromEntries(Object.entries(FOLK).map(([id, F]) => [id, { h: F.h, build: (d: number) => folk(F, d) }]));

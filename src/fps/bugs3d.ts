// t201: the hive's walking bugs, sculpted in code after their 2D art: overlapping shell plates, jointed spiny legs, jaws and eyes.
import * as THREE from 'three';
import { apiarist } from './apiarist3d';
import { Sculpt, noise3, clamp01, sstep, mixN, creatureMaterial, filmMaterial, type V3, type Surf } from './creature';

/** Body profile along the bug: t = 0 tail, 1 = head end. */
interface Prof { x0: number; x1: number; y: (t: number) => number; up: (t: number) => number; dn: (t: number) => number; w: (t: number) => number }
const hump = (t: number, peak: number, k = 1) => { const u = t < peak ? t / peak : (1 - t) / (1 - peak); return Math.pow(Math.max(0, Math.sin(u * Math.PI / 2)), k); };
const at = (P: Prof, t: number, a: number, off = 0): V3 => { const c = Math.cos(a), s = Math.sin(a), v = c > 0 ? P.up(t) : P.dn(t); return [mixN(P.x0, P.x1, t), P.y(t) + c * (v + off), s * (P.w(t) + off)]; };

function belly(k: Sculpt, P: Prof, s: Surf, seg = 18, rings = 14) { seg = k.n(seg, 8); rings = k.n(rings, 6); // soft underbody with segment creases
  k.grid(rings, seg, (r, c) => { const t = r / (rings - 1), a = (c / seg) * Math.PI * 2, cr = 0.5 + 0.5 * Math.cos(t * Math.PI * 2 * 7); return { p: at(P, t, a, -0.012 - cr * 0.008), shade: 0.55 + 0.3 * cr }; }, s, true, true);
}
/** Overlapping back plates; each one flares over the plate behind it, with a pale worn rim and a dark underside lip. */
function plates(k: Sculpt, P: Prof, s: Surf, cuts: number[], o: { arc?: number; lip?: number; ridge?: number; rough?: number; keel?: number; scallop?: number } = {}) {
  const arc = o.arc ?? 1.85, lip = o.lip ?? 0.035, C = k.n(19, 9), R = k.n(6, 3);
  for (let i = cuts.length - 2; i >= 0; i--) {
    const a0 = cuts[i], a1 = cuts[i + 1] + (i < cuts.length - 2 ? 0.035 : 0); // a0 = rear edge (free), a1 = front (tucked in)
    k.grid(R + 2, C, (r, c) => {
      const u = c / (C - 1) * 2 - 1, a = u * arc, q = r < 2 ? 0 : (r - 2) / (R - 1), sc = (o.scallop ?? 0) * (1 - Math.abs(Math.sin(u * Math.PI * 2.5))) * (1 - q) * 0.05;
      const t = clamp01(mixN(a0, a1, q) - sc), free = 1 - q, off = r === 0 ? 0.002 : r === 1 ? lip * 0.55 : lip * (0.15 + 0.85 * free * free) + (o.ridge ?? 0) * Math.abs(Math.sin(u * 9)) * free;
      const keel = (o.keel ?? 0) * Math.exp(-u * u * 60) * (0.4 + free * 0.6), n = (noise3(t * 14, u * 9, i * 3.7) - 0.5) * (o.rough ?? 0.012), rim = sstep(0.82, 1, Math.abs(u));
      return { p: at(P, t, a, off + keel + n), shade: r === 0 ? 0.1 : r === 1 ? 1.15 : (0.4 + 0.62 * free) * (1 - 0.45 * q), mix: Math.max(r === 1 ? 0.75 : sstep(0.78, 1, free) * 0.75, rim * 0.6) };
    }, s, false, true);
  }
}
/** Six jointed legs, each section ringed with flaring collars like the shell. hip z is on the body side; the foot lands at `reach`. */
function legs(k: Sculpt, o: { hips: V3[]; reach: number[]; fan: number[]; knee: number; r: number; s: Surf; claw: Surf; spines?: number; sharp?: boolean }) {
  const band = (t: number, n: number) => (t * n) % 1, N = k.n(13, 6);
  o.hips.forEach(([x, y, z], i) => { for (const sd of [-1, 1]) {
    const f = o.fan[i], R = o.reach[i], r = o.r, hip: V3 = [x, y, z * sd], kn: V3 = [x + f * 0.45, y + o.knee, (z + (R - z) * 0.5) * sd], foot: V3 = [x + f, 0.0, R * sd];
    k.rig = { hip, knee: kn, code: 1.0001 + (((i % 2 === 0) === (sd > 0) ? 0 : 0.5) + i * 0.04) % 1 };
    const seg = (a: V3, b: V3, bow: V3, r0: number, r1: number, n: number, end: number, knee: number, from = 0) => { const pts: V3[] = [], rad: number[] = [];
      for (let q = 0; q <= N; q++) { const t = from + (q / N) * (end - from), w = 4 * t * (1 - t); pts.push([mixN(a[0], b[0], t) + bow[0] * w, mixN(a[1], b[1], t) + bow[1] * w, mixN(a[2], b[2], t) + bow[2] * w]); rad.push(mixN(r0, r1, t) * (0.8 + 0.34 * band(t * 0.999, n)) * (0.85 + 0.25 * Math.sin(t * Math.PI))); }
      k.tube(pts, rad, o.s, { seg: 7, flat: 0.86, shade: (u) => 0.35 + 0.75 * band(mixN(from, end, u) * 0.999, n), mix: (u, an) => band(mixN(from, end, u) * 0.999, n) ** 5 * 0.8 + Math.max(0, Math.cos(an)) * 0.15, knee: () => knee }); return pts; };
    const up = seg(hip, kn, [0, 0.035, 0], r * 1.15, r * 1.3, 3, 1, 0), dn = seg(kn, foot, [f * 0.06, 0.03, 0.05 * sd], r * 1.2, r * 0.42, 4, o.sharp ? 0.72 : 0.88, 1);
    const an = dn[dn.length - 1], pv = dn[dn.length - 3];
    if (o.sharp) k.horn(an, [foot[0] + f * 0.05, 0.0, foot[2] - 0.02 * sd], r * 0.72, o.claw, [f * 0.03, 0.01, 0.035 * sd], 7, 5, 1.1, 1);
    else for (const q of [-1, 0, 1]) k.horn([an[0], an[1] - 0.005, an[2]], [foot[0] + 0.02 + (q ? 0.035 : 0.06), 0.0, foot[2] + (q ? 0.02 : 0.045) * sd + q * 0.035], r * 0.36, o.claw, [0.01, 0.03, 0.01 * sd], 5, 3, 1, 1);
    void pv; for (let j = 0; j < (o.spines ?? 3); j++) { const b = dn[Math.round(2 + j * (N - 4) / (o.spines ?? 3))], c = up[Math.round(3 + j * (N - 4) / (o.spines ?? 3))];
      k.horn(b, [b[0] - 0.03, b[1] + 0.03, b[2] + (r * 1.6 + 0.045) * sd], r * 0.42, o.claw, [0, 0, 0], 4, 2, 0.85, 1); k.horn([c[0], c[1] + r * 0.6, c[2]], [c[0] - 0.03, c[1] + r * 1.7 + 0.05, c[2] + 0.015 * sd], r * 0.45, o.claw, [0, 0, 0], 4, 2, 0.85); }
  } });
  k.rig = { hip: [0, 0, 0], knee: [0, 0, 0], code: 0 };
}
/** Wedge head tucked under the shell: a shield plate running down to a snout, sunken eyes under its edge, hooked jaws and feelers. */
function head(k: Sculpt, c: V3, r: number, s: Surf, jaw: Surf, eye: Surf, o: { jaw?: number; horns?: number; feel?: number; crest?: number; len?: number; dip?: number } = {}) {
  const [x, y] = c, J = o.jaw ?? 1, L = o.len ?? 1.9, dip = o.dip ?? 0.75;
  const H: Prof = { x0: x - r * 0.75, x1: x + r * (L - 0.75), y: (t) => y - r * dip * t * t, up: (t) => r * (0.92 * (1 - t) ** 0.7 + 0.1), dn: (t) => r * (0.55 * (1 - t) ** 0.8 + 0.06), w: (t) => r * (1.12 * (1 - t ** 2.2) ** 0.8 * (0.72 + 0.28 * Math.sin(Math.min(1, t * 2.2) * Math.PI)) + 0.1) };
  belly(k, H, { c: 0x1a100c, c2: s.c, rough: 0.6 }, 12, 9); plates(k, H, s, [0.02, 0.36, 0.99].reverse().map((q) => 1 - q + 0.0).sort((a, b) => a - b), { lip: r * 0.2, arc: 1.75, keel: r * 0.32, rough: r * 0.12, scallop: 1.4 });
  for (const sd of [-1, 1]) {
    const e = at(H, 0.5, sd * 1.75, r * 0.1); k.ball([e[0], e[1] - r * 0.05, e[2]], [r * 0.24, r * 0.17, r * 0.14], eye, 8, 6); const e2 = at(H, 0.68, sd * 1.7, r * 0.06); k.ball([e2[0], e2[1], e2[2]], r * 0.085, eye, 6, 4);
    const w = [0.75, 0.62, 0.42]; for (let q = 0; q < (J > 0 ? 3 : 0); q++) { const b = at(H, 0.62 + q * 0.08, sd * 2.25, 0), k0 = J * r * (1 - q * 0.25); // three pairs of mouth hooks
      k.tube([b, [b[0] + k0 * 0.35, b[1] - k0 * 0.12, b[2] + sd * k0 * (0.45 - q * 0.1)], [b[0] + k0 * 0.75, b[1] - k0 * 0.45, b[2] + sd * k0 * (0.36 - q * 0.12)], [b[0] + k0 * 0.95, b[1] - k0 * 0.95, sd * r * (0.3 - q * 0.08)]], [r * 0.2 * w[q] * 1.4, r * 0.22 * w[q] * 1.3, r * 0.15 * w[q] * 1.3, r * 0.015], jaw, { seg: 6, shade: (t) => 0.5 + 0.7 * t, mix: (t) => t * 0.8 }); }
    if (o.feel) { const f = o.feel, b = at(H, 0.55, sd * 0.8, 0); k.tube([b, [b[0] + r * f * 0.5, b[1] + r * f * 0.6, b[2] + sd * r * f * 0.3], [b[0] + r * f * 1.3, b[1] + r * f * 0.6, b[2] + sd * r * f * 0.7], [b[0] + r * f * 1.9, b[1] + r * f * 0.15, b[2] + sd * r * f]], [r * 0.09, r * 0.07, r * 0.05, r * 0.015], s, { seg: 5 }); }
    if (o.horns) k.horn(at(H, 0.3, sd * 1.25), [x + r * (0.5 + o.horns), y + r * (0.3 + o.horns * 0.75), sd * r * (1 + o.horns * 0.5)], r * 0.3, jaw, [0, r * -0.25, sd * r * 0.5], 7, 6);
  }
  if (o.crest) k.horn(at(H, 0.22, 0), [x - r * o.crest * 0.7, y + r * (0.9 + o.crest * 0.8), 0], r * 0.42, s, [r * 0.12, r * 0.05, 0], 7, 4);
}
function spines(k: Sculpt, P: Prof, s: Surf, list: [number, number, number][], r = 0.022, lean = 0.05) { for (const [t, a, len] of list) { const b = at(P, t, a, 0), e = at(P, t, a, len); k.horn(b, [e[0] - lean, e[1], e[2]], r, s, [0.012, 0, 0], 6, 3); } }
const EYE_RED: Surf = { c: 0xff2a14, rough: 0.15, glow: 1.6 }, EYE_AMB: Surf = { c: 0xffa62a, rough: 0.15, glow: 1.5 };
const finish = (k: Sculpt) => { const g = new THREE.Group(), m = new THREE.Mesh(k.geometry(), creatureMaterial()); m.name = 'creature'; g.add(m); g.userData.tris = k.tris; return g; };

function scavenger(d: number) { // crusty rust-coloured diamond back
  const k = new Sculpt(d), shell: Surf = { c: 0x64260c, c2: 0xb0652f, rough: 0.6 }, leg: Surf = { c: 0x5a240e, c2: 0xa05226, rough: 0.6 }, claw: Surf = { c: 0x431b0c, c2: 0x9a6a44, rough: 0.45 };
  const P: Prof = { x0: -0.5, x1: 0.4, y: (t) => 0.37 - 0.05 * t, up: (t) => 0.34 * hump(t, 0.3, 0.9) + 0.02, dn: (t) => 0.12 * hump(t, 0.5, 0.6) + 0.01, w: (t) => 0.33 * hump(t, 0.4, 0.8) + 0.02 };
  belly(k, P, { c: 0x2a120a, rough: 0.7 }); plates(k, P, shell, [0.02, 0.13, 0.25, 0.37, 0.5, 0.64, 0.98], { lip: 0.045, keel: 0.06, scallop: 1.8, rough: 0.07 });
  for (let i = 0; i < 6; i++) { const t = 0.1 + i * 0.13; spines(k, P, claw, [[t, 0, 0.17 - 0.012 * i], [t + 0.04, 0.62, 0.13], [t + 0.04, -0.62, 0.13], [t, 1.25, 0.12], [t, -1.25, 0.12], [t + 0.03, 1.75, 0.1], [t + 0.03, -1.75, 0.1]], 0.03, 0.06); }
  head(k, [0.42, 0.35, 0], 0.14, shell, claw, EYE_RED, { jaw: 0.9, feel: 0.5 });
  legs(k, { hips: [[0.24, 0.3, 0.2], [0.02, 0.3, 0.24], [-0.2, 0.3, 0.2]], reach: [0.72, 0.84, 0.74], fan: [0.32, 0.02, -0.36], knee: 0.27, r: 0.036, s: leg, claw, spines: 4, sharp: true }); return finish(k);
}
function hunter(d: number) { // reared-up mantis: four walking legs, two serrated bone scythes
  const k = new Sculpt(d), shell: Surf = { c: 0x420f0c, c2: 0x96432c, rough: 0.5 }, bone: Surf = { c: 0x7e6846, c2: 0xe6d6b4, rough: 0.5 }, claw: Surf = { c: 0x3a0e0b, c2: 0xa87a5a, rough: 0.45 };
  const P: Prof = { x0: -0.86, x1: 0.02, y: (t) => 0.47 + 0.2 * t, up: (t) => 0.15 * hump(t, 0.45, 0.8) + 0.012, dn: (t) => 0.13 * hump(t, 0.45, 0.8) + 0.01, w: (t) => 0.19 * hump(t, 0.45, 0.8) + 0.012 };
  belly(k, P, { c: 0x260a08, rough: 0.7 }); plates(k, P, shell, [0.02, 0.14, 0.26, 0.38, 0.5, 0.64, 0.98], { lip: 0.045, arc: 2.3, keel: 0.045, scallop: 2, rough: 0.03 });
  for (let i = 0; i < 6; i++) spines(k, P, claw, [[0.12 + i * 0.13, 0, 0.13], [0.12 + i * 0.13, 1.1, 0.12], [0.12 + i * 0.13, -1.1, 0.12]], 0.022, 0.07);
  const T: V3[] = [], TR: number[] = []; for (let i = 0; i <= 20; i++) { const t = i / 20; T.push([-0.05 + 0.3 * t - 0.05 * Math.sin(t * Math.PI), 0.64 + 0.56 * t, 0]); TR.push((0.085 + 0.045 * Math.sin(t * Math.PI * 1.35 + 0.25) ** 2) * (1.18 - 0.36 * ((t * 6) % 1)) * (t > 0.9 ? 0.75 : 1)); }
  k.tube(T, TR, shell, { seg: 13, shade: (t) => 0.95 - 0.7 * ((t * 6) % 1), mix: (t) => ((t * 6) % 1 < 0.12 ? 0.8 : 0.1) });
  for (let i = 0; i < 6; i++) { const t = 0.12 + i * 0.16, q = T[Math.round(t * 20)] ?? T[20]; k.horn(q, [q[0] - 0.24 + t * 0.05, q[1] + 0.12, 0], 0.045, shell, [0, 0.015, 0], 6, 3, 1.1); for (const sd of [-1, 1]) k.horn([q[0], q[1], 0.06 * sd], [q[0] - 0.12, q[1] + 0.1, 0.2 * sd], 0.03, claw, [0, 0, 0.01 * sd], 5, 3); }
  head(k, [0.3, 1.27, 0], 0.115, shell, claw, EYE_RED, { crest: 1.7, jaw: 0.8, len: 2.3, dip: 1.0 });
  for (const sd of [-1, 1]) { // raptorial arms
    const sh: V3 = [0.16, 1.06, 0.09 * sd], el: V3 = [0.26, 0.92, 0.36 * sd], wr: V3 = [0.36, 1.36, 0.5 * sd], part = (a: V3, b: V3, r: number) => { const pts: V3[] = [], rad: number[] = []; for (let q = 0; q <= 12; q++) { const t = q / 12; pts.push([mixN(a[0], b[0], t), mixN(a[1], b[1], t), mixN(a[2], b[2], t)]); rad.push(r * (0.78 + 0.4 * ((t * 2.99) % 1)) * (0.8 + 0.35 * Math.sin(t * Math.PI))); } k.tube(pts, rad, shell, { seg: 7, shade: (t) => 0.4 + 0.7 * ((t * 2.99) % 1), mix: (t) => ((t * 2.99) % 1) ** 5 * 0.8 }); };
    part(sh, el, 0.046); part(el, wr, 0.046);
    for (let j = 0; j < 6; j++) { const t = 0.12 + j * 0.15; k.horn([mixN(el[0], wr[0], t), mixN(el[1], wr[1], t), mixN(el[2], wr[2], t)], [mixN(el[0], wr[0], t) + 0.1, mixN(el[1], wr[1], t) + 0.03, mixN(el[2], wr[2], t) - 0.02 * sd], 0.018, claw, [0, 0, 0], 4, 2); }
    k.horn(wr, [wr[0] - 0.1, wr[1] + 0.12, wr[2] + 0.05 * sd], 0.034, shell, [0, 0, 0], 6, 3);
    const cv = new THREE.CatmullRomCurve3([[0.36, 1.36], [0.5, 1.5], [0.68, 1.53], [0.86, 1.42], [0.96, 1.2], [0.98, 0.96]].map(([a, b], q) => new THREE.Vector3(a, b, (0.5 - q * 0.03) * sd)));
    k.grid(20, 6, (r, c) => { const t = r / 19, p = cv.getPoint(t), tg = cv.getTangent(t), nx = -tg.y, ny = tg.x, w = 0.06 * Math.sin(Math.min(1, t * 1.6 + 0.35) * Math.PI / 2) * (1 - t ** 3) + 0.003, a = (c / 6) * Math.PI * 2, u = Math.cos(a), inn = u < -0.5, ser = inn ? 1 + 0.45 * ((r % 2) ? 1 : 0) : 1; // blade: thick back, toothed inner edge
      return { p: [p.x + nx * u * w * ser, p.y + ny * u * w * ser, p.z + Math.sin(a) * w * 0.3], shade: inn ? 1.1 : 0.55 + 0.3 * Math.abs(Math.sin(a)) + 0.15 * t, mix: inn ? 1 : 0.35 + 0.3 * noise3(t * 20, a, 0) }; }, bone, true, true);
  }
  legs(k, { hips: [[0.0, 0.62, 0.09], [-0.2, 0.58, 0.12]], reach: [0.74, 0.78], fan: [0.42, -0.42], knee: 0.27, r: 0.036, s: { c: 0x4a110e, c2: 0x9a4630, rough: 0.5 }, claw, spines: 4 }); return finish(k);
}
function charger(d: number) { // bone battering shell over the head, amber sac behind
  const k = new Sculpt(d), bone: Surf = { c: 0x6f6757, c2: 0xd6ccb4, rough: 0.7 }, dark: Surf = { c: 0x1c1614, c2: 0x5a4a40, rough: 0.5 }, horn: Surf = { c: 0x5c5344, c2: 0xddd2ba, rough: 0.5 };
  const P: Prof = { x0: -0.3, x1: 0.66, y: (t) => 0.52 - 0.2 * t * t, up: (t) => 0.35 * hump(t, 0.25, 0.7) + 0.03, dn: (t) => 0.14 * hump(t, 0.4, 0.6) + 0.02, w: (t) => 0.37 * hump(t, 0.3, 0.6) + 0.05 }, B: Prof = { x0: -0.55, x1: 0.42, y: () => 0.42, up: (t) => 0.2 * hump(t, 0.5), dn: (t) => 0.17 * hump(t, 0.5, 0.6), w: (t) => 0.3 * hump(t, 0.5, 0.5) };
  belly(k, B, { c: 0x171110, rough: 0.7 }); belly(k, P, { c: 0x171110, rough: 0.7 });
  const am: Surf = { c: 0x6a1c03, c2: 0xe8751a, rough: 0.2, glow: 0.06 }, A: Prof = { x0: -0.84, x1: 0.05, y: (t) => 0.52 + 0.02 * t, up: (t) => 0.33 * hump(t, 0.5, 0.55) + 0.01, dn: (t) => 0.27 * hump(t, 0.5, 0.55) + 0.01, w: (t) => 0.36 * hump(t, 0.5, 0.55) + 0.01 };
  { const AR = k.n(43, 22), AC = k.n(24, 10); k.grid(AR, AC, (r, c) => { const t = r / (AR - 1), a = (c / AC) * Math.PI * 2, b = (t * 7) % 1, cr = Math.sin(b * Math.PI) ** 0.5; return { p: at(A, t, a, 0.035 * cr - 0.02 + 0.012 * noise3(t * 20, Math.cos(a) * 5, Math.sin(a) * 5)), shade: 0.3 + 0.75 * cr, mix: cr * (0.15 + 0.95 * noise3(t * 9, Math.cos(a) * 3.5 + 5, Math.sin(a) * 3.5)) }; }, am, true, true); }
  plates(k, P, bone, [0.0, 0.17, 0.34, 0.5, 0.67, 0.99], { lip: 0.06, arc: 1.95, keel: 0.05, scallop: 2.6, rough: 0.05, ridge: 0.012 });
  for (let i = 0; i < 5; i++) spines(k, P, horn, [[0.06 + i * 0.16, 0, 0.2 - i * 0.02], [0.02 + i * 0.16, 0.75, 0.17], [0.02 + i * 0.16, -0.75, 0.17], [0.02 + i * 0.16, 1.4, 0.18], [0.02 + i * 0.16, -1.4, 0.18]], 0.04, 0.06);
  for (const sd of [-1, 1]) { k.horn(at(P, 0.55, sd * 1.3), [0.78, 0.78, 0.4 * sd], 0.06, horn, [0.02, -0.06, 0.06 * sd], 8, 7); k.horn(at(P, 0.75, sd * 1.4), [0.98, 0.5, 0.3 * sd], 0.052, horn, [0.0, -0.06, 0.05 * sd], 8, 7); }
  head(k, [0.56, 0.3, 0], 0.13, dark, horn, EYE_AMB, { jaw: 1.2 });
  legs(k, { hips: [[0.32, 0.36, 0.22], [0.08, 0.35, 0.27], [-0.16, 0.35, 0.24]], reach: [0.72, 0.84, 0.78], fan: [0.3, 0.03, -0.34], knee: 0.17, r: 0.058, s: dark, claw: horn, spines: 3 }); return finish(k);
}
function brood(d: number) { // egg carrier: a huge clear sac with the eggs showing through, pill-bug armour arching over it
  const k = new Sculpt(d), shell: Surf = { c: 0x141211, c2: 0x5c5347, rough: 0.56 }, claw: Surf = { c: 0x15110f, c2: 0x8a7a62, rough: 0.4 };
  k.ball([-0.4, 0.6, 0], [0.55, 0.49, 0.51], { c: 0x7a5000, c2: 0xd9a92a, rough: 0.12, glow: 0.05 }, 28, 18, { shade: (n) => 0.55 + 0.5 * noise3(n[0] * 3, n[1] * 16, n[2] * 3), mix: (n) => noise3(n[0] * 4 + 3, n[1] * 14, n[2] * 4) });
  const E = d > 0.8 ? 100 : 64; for (let i = 0; i < E; i++) { const y = 1 - (i + 0.5) / E * 2, a = i * 2.39996 + noise3(i, 0, 0) * 0.6, r = Math.sqrt(1 - y * y), n: V3 = [Math.cos(a) * r, y + (noise3(i, 3, 0) - 0.5) * 0.1, Math.sin(a) * r]; if (y > 0.8 || y < -0.55 || n[0] > 0.72) continue;
    const q = (d > 0.8 ? 0.054 : 0.068) * (0.75 + 0.5 * noise3(i * 1.3, 9, 0)); k.ball([-0.4 + n[0] * 0.528, 0.6 + n[1] * 0.47, n[2] * 0.49], q, { c: 0x9a6a14, c2: 0xe8c878, rough: 0.2, glow: 0.03 }, 8, 6, { mix: (m) => 0.55 + 0.45 * m[1] }); }
  const P: Prof = { x0: -0.52, x1: 0.68, y: (t) => 0.78 - 0.44 * t ** 1.5, up: (t) => 0.32 * hump(t, 0.5, 0.45) + 0.04, dn: (t) => 0.2 * sstep(0.35, 0.7, t) * hump(t, 0.7, 0.5) + 0.02, w: (t) => 0.37 * hump(t, 0.6, 0.55) + 0.03 };
  belly(k, { ...P, dn: (t) => 0.02 + 0.2 * sstep(0.45, 0.75, t) * (1 - t) ** 0.4 }, { c: 0x100d0c, rough: 0.7 }); plates(k, P, shell, [0.0, 0.13, 0.25, 0.37, 0.49, 0.61, 0.74, 0.98], { lip: 0.045, arc: 1.75, keel: 0.02, rough: 0.018, ridge: 0.008 });
  for (let i = 0; i < 6; i++) spines(k, P, claw, [[0.15 + i * 0.13, 1.5, 0.08], [0.15 + i * 0.13, -1.5, 0.08]], 0.02);
  head(k, [0.68, 0.33, 0], 0.15, shell, claw, EYE_AMB, { jaw: 0.9 });
  legs(k, { hips: [[0.46, 0.33, 0.2], [0.2, 0.33, 0.26], [-0.1, 0.33, 0.24]], reach: [0.74, 0.88, 0.88], fan: [0.28, 0.02, -0.36], knee: 0.2, r: 0.046, s: shell, claw, spines: 3 }); return finish(k);
}
function ironback(d: number) { // living tank: broad iron plates with brass-worn rims
  const k = new Sculpt(d), shell: Surf = { c: 0x2b2f34, c2: 0x9a835c, rough: 0.52, metal: 0.45 }, dark: Surf = { c: 0x241b15, c2: 0x6e5438, rough: 0.5, metal: 0.15 }, claw: Surf = { c: 0x2a1d13, c2: 0x8f7048, rough: 0.4, metal: 0.2 };
  const P: Prof = { x0: -0.6, x1: 0.44, y: (t) => 0.38 - 0.03 * t, up: (t) => 0.44 * hump(t, 0.38, 0.65) + 0.03, dn: (t) => 0.14 * hump(t, 0.5, 0.5) + 0.01, w: (t) => 0.45 * hump(t, 0.42, 0.55) + 0.03 };
  belly(k, P, { c: 0x1a130e, rough: 0.7 }); plates(k, P, shell, [0.0, 0.2, 0.4, 0.6, 0.78, 0.99], { lip: 0.07, arc: 1.95, keel: 0.03, rough: 0.012, scallop: 1.4 });
  for (const t of [0.06, 0.26, 0.46, 0.65]) for (let j = -3; j <= 3; j++) if (j) k.ball(at(P, t, j * 0.5, 0.062), 0.016, { c: 0x8a7650, rough: 0.35, metal: 0.7 }, 6, 4); // rivets
  for (let i = 0; i < 5; i++) spines(k, P, claw, [[0.04 + i * 0.17, 0, 0.13], [0.02 + i * 0.17, 1.9, 0.12], [0.02 + i * 0.17, -1.9, 0.12]], 0.034, 0.06);
  head(k, [0.46, 0.33, 0], 0.18, shell, claw, EYE_RED, { jaw: 1.15 });
  legs(k, { hips: [[0.26, 0.3, 0.27], [0.02, 0.3, 0.32], [-0.24, 0.3, 0.28]], reach: [0.76, 0.86, 0.8], fan: [0.3, 0.03, -0.32], knee: 0.16, r: 0.056, s: dark, claw, spines: 3, sharp: true }); return finish(k);
}
function warden(d: number) { // dusk-violet shield bearer, teal lightning crawling over its rear
  const k = new Sculpt(d), shell: Surf = { c: 0x2c1a42, c2: 0x8c74ae, rough: 0.5, metal: 0.15 }, claw: Surf = { c: 0x2a1c44, c2: 0x35c2cc, rough: 0.3, glow: 0.12 }, arc: Surf = { c: 0x3df0e4, rough: 0.2, glow: 2.4 };
  const P: Prof = { x0: -0.56, x1: 0.42, y: (t) => 0.42 - 0.03 * t, up: (t) => 0.4 * hump(t, 0.36, 0.7) + 0.02, dn: (t) => 0.14 * hump(t, 0.5, 0.6) + 0.01, w: (t) => 0.39 * hump(t, 0.42, 0.6) + 0.02 };
  belly(k, P, { c: 0x150c22, rough: 0.6 }); plates(k, P, shell, [0.0, 0.14, 0.3, 0.52, 0.74, 0.99], { lip: 0.055, arc: 1.95, keel: 0.045, rough: 0.014, scallop: 1.8 });
  for (let q = 0; q < 9; q++) { const pts: V3[] = [], n = 9, sd = q % 2 ? 1 : -1, t0 = 0.08 + (q % 5) * 0.07, a0 = -0.5 + (q % 3) * 0.4; for (let i = 0; i <= n; i++) { const u = i / n; pts.push(at(P, clamp01(t0 + u * 0.12 * (q % 3 - 1) + (noise3(i * 1.9, q * 7, 0) - 0.5) * 0.11), a0 + sd * u * 1.5, 0.066)); } k.tube(pts, pts.map((_, i) => 0.008 * (1 - i / (n + 1.5))), arc, { seg: 4 }); }
  for (let i = 0; i < 6; i++) spines(k, P, claw, [[0.03 + i * 0.12, 0, 0.15], [0.04 + i * 0.1, 0.9, 0.12], [0.04 + i * 0.1, -0.9, 0.12], [0.03 + i * 0.12, 1.8, 0.11], [0.03 + i * 0.12, -1.8, 0.11]], 0.03, 0.08);
  head(k, [0.45, 0.35, 0], 0.17, shell, { c: 0x2a1a40, c2: 0x7a62a0, rough: 0.35 }, EYE_RED, { crest: 0.6, jaw: 1.05, len: 2.1 });
  legs(k, { hips: [[0.24, 0.32, 0.24], [0.02, 0.32, 0.28], [-0.22, 0.32, 0.24]], reach: [0.74, 0.88, 0.8], fan: [0.32, 0.03, -0.36], knee: 0.24, r: 0.046, s: { c: 0x2c1a42, c2: 0x7a62a0, rough: 0.4 }, claw, spines: 3, sharp: true }); return finish(k);
}
function mender(d: number) { // t265: open wing cases over a cluster of glowing glands (stands in until its painted model is here)
  const k = new Sculpt(d), shell: Surf = { c: 0x0a3a2c, c2: 0x3f9a7c, rough: 0.35, metal: 0.1 }, trim: Surf = { c: 0x8a7c58, c2: 0xe6dcb8, rough: 0.45 }, gland: Surf = { c: 0x159a3c, c2: 0x9affb0, rough: 0.15, glow: 1.1 };
  const P: Prof = { x0: -0.62, x1: 0.44, y: (t) => 0.38 - 0.02 * t, up: (t) => 0.12 + 0.18 * sstep(0.45, 0.75, t) * (1 - t) ** 0.35, dn: (t) => 0.13 * hump(t, 0.5, 0.6) + 0.01, w: (t) => 0.31 * hump(t, 0.45, 0.55) + 0.02 };
  belly(k, P, { c: 0x04160f, rough: 0.6 }); plates(k, P, shell, [0.5, 0.66, 0.8, 0.99], { lip: 0.05, arc: 1.9, keel: 0.02, rough: 0.012 });
  for (const [x, z, r] of [[-0.24, 0, 0.17], [-0.46, 0, 0.13], [-0.1, 0.12, 0.1], [-0.1, -0.12, 0.1], [-0.36, 0.15, 0.1], [-0.36, -0.15, 0.1]] as number[][]) k.ball([x, 0.46 + r * 0.6, z], r, gland, 12, 9, { mix: (n) => Math.max(0, n[1]) });
  for (const sd of [-1, 1]) { k.ball([-0.32, 0.62, 0.37 * sd], [0.4, 0.05, 0.17], shell, 16, 8, { mix: (n) => 0.7 * (Math.abs(n[0]) ** 4 + Math.abs(n[2]) ** 4) }); k.tube([[0.54, 0.42, 0.05 * sd], [0.7, 0.56, 0.18 * sd], [0.82, 0.54, 0.32 * sd]], [0.018, 0.014, 0.01], shell, { seg: 5 }); k.ball([0.83, 0.54, 0.34 * sd], 0.045, gland, 8, 6); }
  head(k, [0.45, 0.34, 0], 0.15, shell, trim, { c: 0x0a0f0c, rough: 0.1 }, { jaw: 0.7 });
  legs(k, { hips: [[0.26, 0.31, 0.2], [0.04, 0.31, 0.24], [-0.2, 0.31, 0.22]], reach: [0.64, 0.74, 0.7], fan: [0.32, 0.04, -0.32], knee: 0.24, r: 0.042, s: { c: 0x0c241d, c2: 0x3f7464, rough: 0.4 }, claw: trim, spines: 3, sharp: true }); return finish(k);
}
function changa(d: number) { // t300: a mole cricket: shield, ringed abdomen, two broad spades (stands in until its painted model is here)
  const k = new Sculpt(d), shell: Surf = { c: 0x2a140a, c2: 0x9a6236, rough: 0.55 }, pale: Surf = { c: 0x6a4826, c2: 0xd0a468, rough: 0.5 }, spade: Surf = { c: 0x160a05, c2: 0x6a4024, rough: 0.3 }, claw: Surf = { c: 0x8a744a, c2: 0xf0e2bc, rough: 0.3 };
  const P: Prof = { x0: -0.8, x1: 0.1, y: () => 0.27, up: (t) => 0.17 * hump(t, 0.6, 0.6) + 0.01, dn: (t) => 0.13 * hump(t, 0.6, 0.6) + 0.01, w: (t) => 0.2 * hump(t, 0.62, 0.6) + 0.02 }; belly(k, P, pale); plates(k, P, pale, [0.05, 0.22, 0.4, 0.6, 0.8, 0.99], { lip: 0.02, arc: 1.9, keel: 0.01, rough: 0.008 });
  k.ball([0.18, 0.31, 0], [0.27, 0.2, 0.24], shell, 16, 11, { mix: (n) => Math.max(0, n[1]) }); head(k, [0.46, 0.27, 0], 0.13, shell, claw, { c: 0xff9010, c2: 0xffe0a0, glow: 1 }, { jaw: 0.6 });
  for (const sd of [-1, 1]) { k.tube([[0.26, 0.27, 0.17 * sd], [0.38, 0.33, 0.32 * sd], [0.55, 0.28, 0.42 * sd]], [0.085, 0.095, 0.1], spade, { seg: 8 }); k.ball([0.6, 0.27, 0.42 * sd], [0.16, 0.07, 0.17], spade, 12, 8); for (const [a, l] of [[-0.55, 0.2], [-0.05, 0.26], [0.55, 0.25], [1.2, 0.18]]) k.tube([[0.6 + Math.cos(a) * 0.13, 0.28, sd * (0.42 + Math.sin(a) * 0.13)], [0.6 + Math.cos(a) * (0.13 + l), 0.23, sd * (0.42 + Math.sin(a) * (0.13 + l))]], [0.05, 0.005], claw, { seg: 6 }); k.tube([[-0.74, 0.25, 0.05 * sd], [-0.95, 0.33, 0.12 * sd], [-1.1, 0.27, 0.19 * sd]], [0.02, 0.014, 0.004], shell, { seg: 5 }); }
  legs(k, { hips: [[0.05, 0.24, 0.16], [-0.2, 0.24, 0.17]], reach: [0.5, 0.58], fan: [0.25, -0.5], knee: 0.2, r: 0.04, s: shell, claw, spines: 3, sharp: true }); return finish(k);
}
function gargoyle(d: number) { // giant hornet, centred on the origin
  const k = new Sculpt(d), shell: Surf = { c: 0xb04a08, c2: 0x1c0a04, rough: 0.4 }, dark: Surf = { c: 0x1c0d07, c2: 0x8a3510, rough: 0.4 }, claw: Surf = { c: 0x1a0c07, c2: 0xd08a4a, rough: 0.3 };
  const A: V3[] = [[-0.08, 0.02, 0], [-0.2, 0.03, 0], [-0.34, -0.01, 0], [-0.47, -0.1, 0], [-0.55, -0.23, 0], [-0.56, -0.37, 0], [-0.5, -0.5, 0]], N = 34, pts: V3[] = [], rad: number[] = []; // curled, banded abdomen
  const cv = new THREE.CatmullRomCurve3(A.map((p) => new THREE.Vector3(...p))); for (let i = 0; i <= N; i++) { const t = i / N, p = cv.getPoint(t); pts.push([p.x, p.y, p.z]); rad.push((0.035 + 0.14 * Math.sin(Math.min(1, t * 1.35 + 0.12) * Math.PI * 0.72) ** 0.8) * (1 - sstep(0.55, 1, t) * 0.93) * (0.93 + 0.12 * ((t * 7) % 1))); }
  k.tube(pts, rad, shell, { seg: 16, shade: (t) => 0.75 + 0.45 * ((t * 7) % 1), mix: (t) => ((t * 7) % 1 < 0.3 ? 0.95 : 0) });
  k.ball([0.1, 0.05, 0], [0.2, 0.16, 0.16], dark, 16, 11, { disp: (n) => 0.06 * noise3(n[0] * 6, n[1] * 6, n[2] * 6), mix: (n) => 0.8 * Math.exp(-n[2] * n[2] * 14) * Math.max(0, n[1]) });
  k.slab([0.1, 0.17, 0], [0.13, 0.03, 0.1], shell, { pow: 3 });
  const hx = 0.36; k.ball([hx, 0.02, 0], [0.105, 0.125, 0.115], shell, 14, 10, { mix: (n) => (n[1] > 0.5 ? 0.5 : 0) });
  for (const sd of [-1, 1]) {
    k.ball([hx + 0.035, 0.05, sd * 0.085], [0.06, 0.09, 0.05], { c: 0x120806, c2: 0x5a2410, rough: 0.08 }, 12, 9, { mix: (n) => Math.max(0, n[1]) });
    k.tube([[hx + 0.07, -0.08, sd * 0.05], [hx + 0.14, -0.12, sd * 0.07], [hx + 0.17, -0.18, sd * 0.02]], [0.03, 0.026, 0.004], claw, { seg: 6 });
    k.tube([[hx + 0.07, 0.11, sd * 0.03], [hx + 0.16, 0.24, sd * 0.09], [hx + 0.3, 0.26, sd * 0.17], [hx + 0.42, 0.18, sd * 0.24]], [0.014, 0.012, 0.01, 0.004], dark, { seg: 5 });
    for (let i = 0; i < 3; i++) { const x = 0.2 - i * 0.12; k.tube([[x, -0.06, sd * 0.1], [x + 0.03, -0.12, sd * 0.24], [x - 0.04, -0.28, sd * 0.25], [x - 0.02, -0.4, sd * 0.19]], [0.026, 0.03, 0.019, 0.006], i ? dark : shell, { seg: 6 }); }
  }
  const g = finish(k), w = new Sculpt(d); // two pairs of veined wings
  for (const sd of [-1, 1]) for (const [L, W, sw, x0, y0] of [[0.92, 0.2, -0.3, 0.1, 0.2], [0.62, 0.15, -0.62, 0.0, 0.17]] as number[][]) {
    w.rig = { hip: [x0, y0, 0.05 * sd], knee: [0, 0, 0], code: sd > 0 ? -2 : -1 };
    w.grid(12, 9, (r, c) => { const t = r / 11, u = c / 8, wd = W * Math.sin(Math.min(1, t * 0.9 + 0.1) * Math.PI) ** 0.55, x = x0 + sw * t * L + (0.35 - u) * wd * 1.5, vein = Math.min(Math.abs(u - 0.02), Math.abs(u - 0.3 - t * 0.1), Math.abs(u - 0.62)); return { p: [x, y0 + t * L * 0.34 + 0.02 * Math.sin(u * 3), sd * (0.05 + t * L * 0.93)], shade: vein < 0.07 || r % 4 === 3 ? 0.35 : 1.2 }; }, { c: 0xe8c79a, rough: 0.2 });
  }
  g.add(new THREE.Mesh(w.geometry(), filmMaterial(0xffffff, 0.5))); g.children[1].renderOrder = 3; return g;
}
export const BUG_BUILD: Record<string, (d: number) => THREE.Group> = { bug_scavenger: scavenger, bug_hunter: hunter, bug_charger: charger, bug_brood: brood, bug_ironback: ironback, bug_warden: warden, bug_mender: mender, bug_changa: changa, bug_gargoyle: gargoyle, bug_apiarist: apiarist };

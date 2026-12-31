// t255: the Shield Warden's shield: a shell of glass plates around its body that cracks, loses plates as the shield runs down
// and flies apart when it breaks. Plain numbers, no three.js, so the map view (render/shellArt.ts) and first person (shell3d.ts) show the same thing.
type V = [number, number, number];
/** How far it reaches from the bug's middle, in the units of its model (x ahead, y up), and where that middle is. */
export const SHELL = { at: [0.03, 0.36, 0] as V, r: [0.98, 0.74, 0.8] as V, /** looks, from whole to nearly gone */ stages: 6 } as const;
/** One plate: its middle, its corners (counterclockwise from outside), and when it goes: 0 = the first, 1 = the last. */
export interface Plate { mid: V; rim: V[]; rank: number }
export type PlateState = 'whole' | 'cracked' | 'gone';

const len = (a: V) => Math.hypot(a[0], a[1], a[2]), unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rand = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

let made: Plate[] | null = null;
/** 12 five-sided and 80 six-sided plates on a ball: the corners of a three-way divided icosahedron, each with the triangles around it as its rim. */
export function shellPlates(): Plate[] {
  if (made) return made; const F = 3, g = (1 + Math.sqrt(5)) / 2, I: V[] = ([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]] as V[]).map(unit);
  const T = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const pts: V[] = [], id = new Map<string, number>(), around: V[][] = [];
  const at = (p: V) => { const u = unit(p), k = u.map((v) => Math.round(v * 1e4)).join(); let i = id.get(k); if (i === undefined) { id.set(k, (i = pts.length)); pts.push(u); around.push([]); } return i; };
  for (const [a, b, c] of T) {
    const p = (i: number, j: number) => at([0, 1, 2].map((q) => (I[a][q] * (F - i - j) + I[b][q] * i + I[c][q] * j) / F) as V);
    for (let i = 0; i < F; i++) for (let j = 0; j < F - i; j++) for (const t of [[p(i, j), p(i + 1, j), p(i, j + 1)], ...(i + j < F - 1 ? [[p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]] : [])]) { const m = unit([0, 1, 2].map((q) => pts[t[0]][q] + pts[t[1]][q] + pts[t[2]][q]) as V); for (const v of t) around[v].push(m); }
  }
  const HITS = [unit([0.9, 0.5, 0.35]), unit([0.2, 0.7, -0.75]), unit([-0.75, 0.5, 0.5])]; // it gives way in front first, then on one side, then behind
  const all = pts.map((n, i) => {
    const e = unit(Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [1, 0, 0]), f: V = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]], turn = (q: V) => Math.atan2(q[0] * f[0] + q[1] * f[1] + q[2] * f[2], q[0] * e[0] + q[1] * e[1] + q[2] * e[2]);
    const put = (q: V): V => [SHELL.at[0] + q[0] * SHELL.r[0], SHELL.at[1] + q[1] * SHELL.r[1], SHELL.at[2] + q[2] * SHELL.r[2]];
    const off = Math.min(...HITS.map((h, k) => Math.acos(Math.max(-1, Math.min(1, h[0] * n[0] + h[1] * n[1] + h[2] * n[2]))) + k * 0.22)) + rand(i) * 0.35;
    return { mid: put(n), rim: around[i].sort((a, b) => turn(a) - turn(b)).map(put), rank: off };
  }).filter((p) => p.mid[1] > 0.05); // what would be under the ground is left out
  const order = [...all].sort((a, b) => a.rank - b.rank); order.forEach((p, i) => { p.rank = i / (order.length - 1); }); return (made = all);
}
/** The look for what is left of a shield (0..1): 0 = whole, SHELL.stages - 1 = nearly gone. */
export const shellStage = (left: number) => Math.max(0, Math.min(SHELL.stages - 1, Math.floor((1 - Math.max(0, Math.min(1, left))) * SHELL.stages + 1e-6)));
/** Is this plate whole, cracked or gone in that look? The holes stay behind the cracks, and a third of it holds to the end. */
export function plateState(p: Plate, stage: number): PlateState { const k = stage / (SHELL.stages - 1); return p.rank < k * 0.62 - 0.06 ? 'gone' : p.rank < k * 1.02 ? 'cracked' : 'whole'; }
/** The cracks of a plate: broken lines from one spot out to its rim. */
export function plateCracks(p: Plate, seed: number): V[][] {
  const a = rand(seed * 3.1), at = mix(p.mid, p.rim[Math.floor(a * p.rim.length)], 0.35 * rand(seed + 5)), out: V[][] = [];
  p.rim.forEach((q, i) => { if ((i + Math.floor(a * 7)) % 3 === 2) return; const nx = p.rim[(i + 1) % p.rim.length], end = mix(mix(q, nx, 0.25 + 0.5 * rand(seed + i)), p.mid, 0.06), side = mix(q, nx, 0.5), m1 = mix(mix(at, end, 0.38), side, 0.2 * (rand(seed + i * 2) - 0.2)), m2 = mix(mix(at, end, 0.7), q, 0.16 * (rand(seed + i * 5) - 0.3)); out.push([at, m1, m2, end]); });
  return out;
}
export interface ShellMesh { pos: number[]; /** r g b a per corner */ col: number[] }
/** The triangles of one look. Glass that thickens towards the rim of each plate, a bright rim, and brighter cracks. */
export function shellMesh(stage: number): ShellMesh {
  const pos: number[] = [], col: number[] = [], C = (r: number, g: number, b: number) => (a: number): number[] => [r, g, b, a], glass = C(0.2, 0.72, 0.95), edge = C(0.55, 0.96, 1), white = C(0.95, 1, 1);
  const tri = (a: V, b: V, c: V, ca: number[], cb: number[], cc: number[]) => { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc); };
  const ribbon = (a: V, b: V, n: V, w0: number, w1: number, c0: number[], c1: number[]) => { const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], s = unit([d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]]), o = (p: V, k: number): V => [p[0] + s[0] * k + n[0] * 0.006, p[1] + s[1] * k + n[1] * 0.006, p[2] + s[2] * k + n[2] * 0.006]; tri(o(a, w0), o(a, -w0), o(b, -w1), c0, c0, c1); tri(o(a, w0), o(b, -w1), o(b, w1), c0, c1, c1); };
  shellPlates().forEach((p, i) => {
    const st = plateState(p, stage), n = unit([(p.mid[0] - SHELL.at[0]) / SHELL.r[0] ** 2, (p.mid[1] - SHELL.at[1]) / SHELL.r[1] ** 2, (p.mid[2] - SHELL.at[2]) / SHELL.r[2] ** 2]), K = p.rim.length;
    if (st === 'gone') { // a splinter or two still hangs in the frame
      for (let q = 0; q < 2; q++) { const k = Math.floor(rand(i * 7 + q * 3) * K); if (rand(i + q * 9) < 0.45) continue; tri(mix(p.rim[k], p.mid, 0.05), mix(p.rim[(k + 1) % K], p.mid, 0.05), mix(mix(p.rim[k], p.rim[(k + 1) % K], 0.3 + 0.4 * rand(i + q)), p.mid, 0.3 + 0.25 * rand(i * 3 + q)), edge(0.5), edge(0.5), glass(0.15)); }
      return;
    }
    const hurt = st === 'cracked', out = p.rim.map((q) => mix(q, p.mid, 0.05)), inn = p.rim.map((q) => mix(q, p.mid, 0.15)), body = hurt ? 0.12 : 0.05, rim = hurt ? 0.3 : 0.2;
    for (let k = 0; k < K; k++) {
      const l = (k + 1) % K; tri(p.mid, inn[k], inn[l], glass(body), glass(rim), glass(rim));
      tri(inn[k], out[k], out[l], edge(0.12), edge(hurt ? 0.55 : 0.75), edge(hurt ? 0.55 : 0.75)); tri(inn[k], out[l], inn[l], edge(0.12), edge(hurt ? 0.55 : 0.75), edge(0.12));
    }
    if (hurt) for (const line of plateCracks(p, i + 1)) line.slice(1).forEach((q, k) => ribbon(line[k], q, n, 0.011 - k * 0.003, 0.008 - k * 0.003, white(0.95 - k * 0.15), white(0.8 - k * 0.2)));
  });
  return { pos, col };
}

// t267: a shot Hive Gargoyle in two pieces, cut once out of its own map picture: the body with the wings of one side, and the pair that came off.
import { SMALL, type TopArt } from './topArt';

export interface Torn { /** beats of the wings it still has */ body: HTMLCanvasElement[]; wing: HTMLCanvasElement[]; /** picture px of the sheet per px here */ px: number }
/** The two wings of a side, px of the sheet from the corner of the picture (heading 0, pose 3); left = up in the picture. */
const LEFT = [[30, 30], [36, -4], [66, -4], [87, 46], [80, 50], [70, 53], [58, 54], [34, 53]], RIGHT = [[33, 88], [44, 81], [60, 79], [70, 75], [82, 74], [88, 77], [84, 87], [66, 132], [36, 132], [32, 98]], POSE = [3, 1];
const kept = new WeakMap<object, [Torn, Torn]>();
export function tornArt(t: TopArt, lost: 1 | -1): Torn | null {
  let q = kept.get(t); if (!q) { const r = cut(t, 1), l = cut(t, -1); if (!r || !l) return null; kept.set(t, q = [r, l]); } return q[lost > 0 ? 0 : 1];
}
function cut(t: TopArt, lost: 1 | -1): Torn | null {
  const out: Torn = { body: [], wing: [], px: 0.5 }, Z = 2, poly = lost > 0 ? RIGHT : LEFT;
  for (const pose of POSE) {
    const [x, y, w, h] = t.s.r.slice(pose * t.s.n * 6, pose * t.s.n * 6 + 4); if (!(w > 0)) return null;
    const path = (c: CanvasRenderingContext2D) => { c.beginPath(); poly.forEach(([a, b], i) => (i ? c.lineTo(a * Z, b * Z) : c.moveTo(a * Z, b * Z))); c.closePath(); };
    const make = (clip: boolean) => { const b = document.createElement('canvas'); b.width = w * Z; b.height = h * Z; const c = b.getContext('2d')!; c.imageSmoothingQuality = 'high'; if (clip) { path(c); c.clip(); } c.drawImage(t.im, x * SMALL, y * SMALL, w * SMALL, h * SMALL, 0, 0, w * Z, h * Z); return Object.assign(b, { src: `torn:${t.key}:${pose}:${lost}:${clip ? 1 : 0}` }); };
    const body = make(false), c = body.getContext('2d')!; c.globalCompositeOperation = 'destination-out'; path(c); c.fill(); out.body.push(body);
    // the wing by itself, in the middle of its own picture
    const all = make(true), x0 = Math.min(...poly.map((p) => p[0])), x1 = Math.max(...poly.map((p) => p[0])), y0 = Math.max(0, Math.min(...poly.map((p) => p[1]))), y1 = Math.min(h, Math.max(...poly.map((p) => p[1]))), one = document.createElement('canvas'); one.width = (x1 - x0) * Z; one.height = (y1 - y0) * Z; one.getContext('2d')!.drawImage(all, -x0 * Z, -y0 * Z);
    out.wing.push(Object.assign(one, { src: `torn:${t.key}:${pose}:${lost}:2` }));
  }
  return out;
}

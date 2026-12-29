// Units seen almost from above, as the map photos are (the battleship's view, tidebreakerArt.ts, for everybody else): 16 headings of every pose, each picture cut to
// what is on it, and the shadow in the unit's own shape beside it. One sheet per look, public/assets/v3/top/<key>.webp, made by art_src/topdown and asked for when that
// look is first on the map. top.json says where the pictures lie on it. The 3/4 paintings stay for the buttons and cards, and stand in if a sheet can't be had.
import DATA from './top.json';
import { lazyImg, type Img } from './sprites';
/** c = poses, n = headings, u = picture px per unit of the model, r = x, y, w, h, ox, oy of every picture, then of every shadow (half size; ox, oy = from the unit's spot on the ground). */
export interface TopSheet { c: number; n: number; u: number; r: number[] }
export const TOP = DATA as Record<string, TopSheet>;
/** Picture px per map px. */
export const TOP_SHARP = 2.1;
/** How dark a shadow is (the same as the battleship's). */
export const TOP_SHADE = 0.5;
export interface TopArt { im: Img; s: TopSheet; half?: Img }
/** The sheet of a unit's look: undefined = on its way (or there is none by that name: ask `TOP` first), null = it can't be had. */
export function topArt(key: string): TopArt | undefined | null { const got = ready.get(key); if (got) return got; const s = TOP[key]; if (!s) return null; const im = lazyImg('top/' + key); if (!im) return im; const t: TopArt = { im, s }; ready.set(key, t); return t; }
const ready = new Map<string, TopArt>();
/** The sheet at half size, for when the map is seen from far: calmer edges and less to draw (made once). */
export function halfOf(t: TopArt): Img {
  if (t.half) return t.half; const b = document.createElement('canvas'); b.width = Math.ceil(t.im.width / 2); b.height = Math.ceil(t.im.height / 2); const x = b.getContext('2d')!; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(t.im, 0, 0, t.im.width / 2, t.im.height / 2); return (t.half = b);
}
/** After a GPU reset the half size copies come back blank. */
export function clearTopCache() { for (const t of ready.values()) t.half = undefined; }
/** The picture for a pose and a heading, and how far it still has to be turned (rad). */
export function topFrame(s: TopSheet, pose: number, heading: number): { i: number; turn: number } {
  const st = (Math.PI * 2) / s.n, q = heading / st, k = Math.round(q); return { i: Math.max(0, Math.min(s.c - 1, pose)) * s.n + (((k % s.n) + s.n) % s.n), turn: (q - k) * st };
}
/** Map px per unit of the model, and what the renderer has to know of each kind. */
export const SCOUT = { ppu: 20, draw: 0.35, throw: 0.2 } as const;
/** Troopers: poses 0-5 = one stride (px of map walked per stride), 6 = standing and aiming; where the muzzle is (units ahead, to the side, up);
 * room = how much further apart a squad is drawn than it stands, so each of them reads from far (only the picture: the game goes by where they stand). */
export const TROOP = { ppu: 18, stride: 48, aim: 6, room: 0.6, muzzle: [1.94, -0.3, 2.5] as [number, number, number] } as const;
/** Bugs: poses, px walked per stride (0 = wings: beats per second), how high it flies (px), how wide it is (map px). */
export const BUGS: Record<string, { poses: number; stride: number; beat?: number; fly: number; wide: number }> = {
  bug_scavenger: { poses: 6, stride: 14, fly: 0, wide: 35 }, bug_gargoyle: { poses: 4, stride: 0, beat: 7, fly: 46, wide: 62 },
};
/** The tank: hull and turret are pictures of their own. Where the turret turns (units ahead of the middle), the end of the gun from there per look, its height. */
export const TANK = { ppu: 13.5, axis: -0.35, gun: [3.75, 4.43, 4.39, 4.05, 4.33, 4.73, 4.83, 3.75, 3.88, 3.88], high: 2.32 } as const;

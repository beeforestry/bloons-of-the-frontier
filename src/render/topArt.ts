// Units seen almost from above, as the map photos are (the battleship's view, tidebreakerArt.ts, for everybody else): 16 headings of every pose, each picture cut to
// what is on it, and the shadow in the unit's own shape beside it. Two files per look, made by art_src/topdown: public/assets/v3/top/<key>.webp, at half size, is asked for when
// that look is first on the map and is all that is needed from the usual height; top/big/<key>.avif (the pictures alone, full size) when somebody zooms in. A browser too old for
// AVIF (before 2023 on an iPhone, 2020 elsewhere) keeps the small one. top.json says where the pictures lie on it. The 3/4 paintings stay for the buttons and cards, and stand in if a sheet can't be had.
import DATA from './top.json';
import { FLIGHT } from '../data/units';
import { IMG, dropImg, lazyImg, type Img } from './sprites';
/** c = poses, n = headings, u = picture px per unit of the model, r = x, y, w, h, ox, oy of every picture, then of every shadow (half size; ox, oy = from the unit's spot on the ground). */
export interface TopSheet { c: number; n: number; u: number; r: number[] }
export const TOP = DATA as Record<string, TopSheet>;
/** Picture px per map px. */
export const TOP_SHARP = 2.1;
/** How dark a shadow is (the same as the battleship's). */
export const TOP_SHADE = 0.5;
/** A sheet that is here. im = the small one (half size), used = when it was last drawn, near = when it was last wanted at full size. */
export interface TopArt { key: string; im: Img; s: TopSheet; used: number; near: number; tints?: Map<string, TopArt> }
/** A phone or tablet: the big sheets go again soon after you zoom out. */
const LEAN = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** The small sheets' scale. */
export const SMALL = 0.5;
/** How many million pixels of sheets are kept at once (4 bytes each): past that, those not drawn for a while go and come back when they are needed. far = below this many screen px per picture px the small sheet is sharp enough. */
export const TOP_KEEP = { px: LEAN ? 20e6 : 60e6, idle: 12000, near: 4000, far: LEAN ? 0.85 : 0.6 };
/** The sheet of a unit's look: undefined = on its way (or there is none by that name: ask `TOP` first), null = it can't be had. */
export function topArt(key: string): TopArt | undefined | null {
  const got = ready.get(key); if (got) { got.used = performance.now(); return got; } const s = TOP[key]; if (!s) return null; const im = lazyImg('top/' + key); if (!im) return im;
  const t: TopArt = { key, im, s, used: performance.now(), near: -1e9 }; ready.set(key, t); return t;
}
const ready = new Map<string, TopArt>(), big = (t: TopArt) => 'top/big/' + t.key;
const px = (im?: Img) => (im ? im.width * im.height : 0), size = (t: TopArt): number => px(t.im) + px(IMG[big(t)]) + [...(t.tints?.values() ?? [])].reduce((n, q) => n + px(q.im), 0);
/** What is kept, for tests. */
export const topKept = () => [...ready].map(([k, t]) => `${k} ${IMG[big(t)] ? 1 : SMALL} ${(size(t) / 1e6).toFixed(2)}`);
/** Pixels held now. */
export const topHeld = () => { let n = 0; for (const t of ready.values()) n += size(t); return n; };
/** Now and then: let big pictures go that nobody looks at up close, and sheets of units that are gone. */
export function tidyTop() {
  const now = performance.now(), full = topHeld() > TOP_KEEP.px; if (LEAN || full) for (const t of ready.values()) if (IMG[big(t)] && now - t.near > TOP_KEEP.near) dropImg(big(t));
  let n = topHeld(); if (n <= TOP_KEEP.px) return;
  for (const [k, t] of [...ready].sort((a, b) => a[1].used - b[1].used)) { if (n <= TOP_KEEP.px || now - t.used < TOP_KEEP.idle) break; n -= size(t); ready.delete(k); dropImg('top/' + k); dropImg(big(t)); }
}
/** The picture to draw from and its scale. `size` = screen px per picture px. The small one serves until the big one is here. */
export function pick(t: TopArt, size: number): [Img, number] {
  if (size < TOP_KEEP.far || ready.get(t.key) !== t) return [t.im, SMALL]; t.near = performance.now(); const im = lazyImg(big(t), 'avif'); return im ? [im, 1] : [t.im, SMALL];
}
/** The same unit in another colour (hypnotized), made from the small sheet. */
export function tinted(t: TopArt, col: string, a = 0.55): TopArt {
  const m = (t.tints ??= new Map()), got = m.get(col); if (got) return got; const im = t.im, b = document.createElement('canvas'); b.width = im.width; b.height = im.height; const x = b.getContext('2d')!;
  x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = a; x.fillStyle = col; x.fillRect(0, 0, b.width, b.height); const q: TopArt = { key: t.key + col, im: b, s: t.s, used: 0, near: 0 }; m.set(col, q); return q;
}
/** After a GPU reset the coloured copies come back blank. */
export function clearTopCache() { for (const t of ready.values()) t.tints = undefined; }
/** The picture for a pose and a heading, and how far it still has to be turned (rad). */
export function topFrame(s: TopSheet, pose: number, heading: number): { i: number; turn: number } {
  const st = (Math.PI * 2) / s.n, q = heading / st, k = Math.round(q); return { i: Math.max(0, Math.min(s.c - 1, pose)) * s.n + (((k % s.n) + s.n) % s.n), turn: (q - k) * st };
}
/** Map px per unit of the model, and what the renderer has to know of each kind. */
export const SCOUT = { ppu: 20, draw: 0.35, throw: 0.2 } as const;
/** Troopers: poses 0-5 = one stride (px of map walked per stride), 6 = standing and aiming; where the muzzle is (units ahead, to the side, up);
 * room = how much further apart a squad is drawn than it stands, so each of them reads from far (only the picture: the game goes by where they stand). */
export const TROOP = { ppu: 18, stride: 48, aim: 6, room: 0.6, muzzle: [1.94, -0.3, 2.5] as [number, number, number] } as const;
/** Troopers with a launcher as well as a rifle (by sprite): 6 = the rifle, 7 = rockets leaving; the end of the rifle. */
export const TWO_GUNS: Record<string, [number, number, number]> = { antitank: [2.2, 0.61, 2.2] };
/** Enemies: poses of a stride or a wing beat, px walked per stride (0 = none; beat = wing beats a second), how high it flies (px), how wide it is (map px), map px per unit of
 * the model where its sheet is painted at another size. round = a balloon: it has one picture and only sways. */
export interface Foe { poses: number; stride: number; beat?: number; fly: number; wide: number; ppu?: number; round?: boolean }
const ball = (wide = 40): Foe => ({ poses: 1, stride: 0, fly: 0, wide, round: true });
export const BUGS: Record<string, Foe> = {
  bug_scavenger: { poses: 6, stride: 14, fly: 0, wide: 35 }, bug_gargoyle: { poses: 4, stride: 0, beat: 7, fly: 46, wide: 62 },
  bloon_red: ball(), bloon_blue: ball(), bloon_green: ball(), bloon_yellow: ball(), bloon_pink: ball(), bloon_lead: ball(46), bloon_ceramic: ball(46), vine_bomb: ball(40),
  bloon_moab: { poses: 1, stride: 0, fly: 0, wide: 118, ppu: 21 }, boss_zeppelin: { poses: 1, stride: 0, fly: 20, wide: 220, ppu: 34 },
  bug_hunter: { poses: 6, stride: 16, fly: 0, wide: 50 }, bug_charger: { poses: 6, stride: 17, fly: 0, wide: 72, ppu: 19.5 }, bug_brood: { poses: 6, stride: 14, fly: 0, wide: 64, ppu: 19 }, bug_ironback: { poses: 6, stride: 18, fly: 0, wide: 70, ppu: 20 }, bug_warden: { poses: 6, stride: 16, fly: 0, wide: 64 }, bug_mender: { poses: 6, stride: 17, fly: 0, wide: 66, ppu: 20 }, /** t269: his pictures go by game/armaMind.ts */ bug_armadillo: { poses: 6, stride: 42, fly: 0, wide: 68, ppu: 19.5 },
  /** t300 */ bug_changa: { poses: 6, stride: 17, fly: 0, wide: 66, ppu: 20 },
  /** t289: his pictures go by game/chupaMind.ts */ bug_chupacabra: { poses: 6, stride: 42, fly: 0, wide: 66, ppu: 21.5 },
  bug_titan: { poses: 4, stride: 31, fly: 0, wide: 140, ppu: 30 }, bug_apiarist: { poses: 6, stride: 47, fly: 0, wide: 46 }, bug_bramble: { poses: 1, stride: 0, fly: 0, wide: 84, ppu: 27 }, bug_lancer: { poses: 6, stride: 55, fly: 0, wide: 58, ppu: 22 },
  /** t272: pictures go by Renderer.dragon() */ boss_dragon: { poses: 9, stride: 0, fly: 0, wide: 140, ppu: 80 }, wyrm_scout: { poses: 7, stride: 0, fly: 0, wide: 60, ppu: 32 }, wyrm_fire: { poses: 7, stride: 0, fly: 0, wide: 76, ppu: 41 }, wyrm_iron: { poses: 7, stride: 0, fly: 0, wide: 96, ppu: 52 },
  boss_scarab: { poses: 4, stride: 52, fly: 0, wide: 230, ppu: 50 }, boss_dreadnought: { poses: 4, stride: 140, fly: 0, wide: 210, ppu: 50 }, boss_weaver: { poses: 4, stride: 92, fly: 0, wide: 170, ppu: 42 }, /** t258: its poses go by Enemy.walked; ppu = LEVI.k x 8 px a metre / 2 units here for one of that / SCALE.sprite: its feet stand where the game has them */ boss_leviathan: { poses: 6, stride: 52, fly: 0, wide: 210, ppu: 37.5 },
};
/** The Rift Carrier: map px per unit; its four engines and the middle of its bay (units ahead, aside, up). */
export const RIFTTOP = { ppu: 24, engines: [[-2.75, 1.15, 1.4], [-2.75, -1.15, 1.4], [0.38, 1.05, 1.4], [0.38, -1.05, 1.4]] as [number, number, number][], bay: -1.1 } as const;
/** The tank: hull and turret are pictures of their own. Where the turret turns (units ahead of the middle), the end of the gun from there per look, its height. */
export const TANK = { ppu: 13.5, axis: -0.35, gun: [3.75, 4.43, 4.39, 4.05, 4.33, 4.73, 4.83, 3.75, 3.88, 3.88], high: 2.32 } as const;
/** Towers whose gun or head turns on a foot that stands still: where a shot leaves it (units ahead, up), and whether it flashes. */
export const HEADS: Record<string, [ahead: number, up: number, flash: boolean]> = {
  unsc_autoturret: [2.4, 1.15, true], unsc_rail: [2.6, 1.1, false], unsc_flak: [2.6, 1.15, true],
  solar_pea_fusion: [1.05, 1.95, true], gatling_cherry_bomber: [1.15, 1.9, true], repeater_gatling: [1.3, 1.9, true], flame_melon_mortar: [0.9, 2.2, false], chomper: [1.1, 1.9, false],
};
/** Scouts with a gun: the end of it (units ahead, to the left, up). */
export const GUNS: Record<string, [number, number, number]> = { sniper_monkey: [3.24, -0.36, 2.08], glue_slinger: [1.9, -0.36, 1.9], super_monkey: [1.0, 0, 2.6] };
/** The gunship: how high it hovers (px), its mast (units ahead, up), its rotor (units). The buggy: where the gun stands on it, the end of the gun. */
export const HELI = { ppu: 15, fly: FLIGHT.px, mast: [-0.1, 3.05], rotor: 4.75, nose: [5.2, 0.6] } as const;
export const BUGGY = { axis: -1.05, gun: [2.05, 1.9, 1.9], high: 2.22 } as const;
/** The Scorpion troop is the Bulwark tank in three of its looks. */
export const SCORPION = [0, 4, 6] as const;
/** Buildings and old stones: map px per unit. */
export const BUILT: Record<string, number> = { hq: 48, supply: 35, reactor: 35, barracks: 35, pad: 31, env_bunker: 24, env_garita: 26, env_ruins: 24, env_watchtower: 26, obs_log: 24, obs_rock: 20, prop: 28 };
/** The sheets a tower is drawn from: a foot and a head, or one of all. null = no pictures from above. */
export function towerTop(sprite: string, look: number): { foot: string; head?: string } | null {
  const k = sprite.replace('proc:', ''), id = `${k}_${look}`, head = id + '_head'; if (TOP[head]) return { foot: TOP[id] ? id : 'turret_base_' + look, head }; return TOP[id] ? { foot: id } : null;
}
/** Is the tower in this look seen from above (the tank and the ship have pictures of their own)? */
export const fromAbove = (sprite: string, look: number): boolean => !!(towerTop(sprite, look) || (sprite === 'proc:unsc_tank' && TOP['bulwark_' + look]));

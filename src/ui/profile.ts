// t212: your service record, kept in this browser: XP and rank, medals, streaks, and the looks you picked for your gun.
import { RETICLES, UNLOCKS, CAMOS, SIGHTS, type CamoId, type ReticleId, type SightId, type Unlock } from '../data/looks';

export interface Profile { v: 1; xp: number; kills: number; matches: number; wins: number; minutes: number; waves: number; bestStreak: number; bestRound: number; medals: Record<string, number>; camo: CamoId; reticle: ReticleId; sight: SightId | '' }
const KEY = 'bof.profile', FRESH: Profile = { v: 1, xp: 0, kills: 0, matches: 0, wins: 0, minutes: 0, waves: 0, bestStreak: 0, bestRound: 0, medals: {}, camo: 'none', reticle: 'ring', sight: '' };
export const TOP = 50;
const NAMES = ['Recruit', 'Private', 'Corporal', 'Sergeant', 'Staff Sergeant', 'Lieutenant', 'Captain', 'Major', 'Colonel', 'General'], ROMAN = ['I', 'II', 'III', 'IV', 'V'];
/** XP to go from level `l` to the next. */
const need = (l: number) => 400 + 150 * (l - 1);
export interface Rank { level: number; name: string; into: number; need: number; k: number; /** group of five levels, 0..9 (the badge) */ tier: number; /** 1..5 within it */ step: number }
export function rankOf(xp: number): Rank {
  let l = 1, x = Math.max(0, xp); while (l < TOP && x >= need(l)) x -= need(l++);
  const tier = Math.floor((l - 1) / 5), step = (l - 1) % 5 + 1, n = l < TOP ? need(l) : 0;
  return { level: l, name: l === TOP ? 'Guardian of El Morro' : `${NAMES[tier]} ${ROMAN[step - 1]}`, into: Math.floor(x), need: n, k: n ? x / n : 1, tier, step };
}
let cur: Profile | null = null;
export function profile(): Profile {
  if (cur) return cur;
  let s: Partial<Profile> = {}; try { s = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { /* damaged: start again */ }
  const p: Profile = { ...FRESH, medals: {} }, num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  for (const k of ['xp', 'kills', 'matches', 'wins', 'minutes', 'waves', 'bestStreak', 'bestRound'] as const) p[k] = num(s[k]);
  for (const [k, v] of Object.entries(s.medals ?? {})) if (num(v)) p.medals[k] = num(v);
  if (s.camo && (s.camo === 'none' || s.camo in CAMOS)) p.camo = s.camo; if (s.reticle && RETICLES.includes(s.reticle)) p.reticle = s.reticle; if (s.sight && s.sight in SIGHTS) p.sight = s.sight;
  const lv = rankOf(p.xp).level; if (!open('camo', p.camo, lv)) p.camo = 'none'; if (!open('reticle', p.reticle, lv)) p.reticle = 'ring'; if (p.sight && !open('sight', p.sight, lv)) p.sight = '';
  try { saved = localStorage.getItem(KEY) ?? ''; } catch { /* private mode */ }
  return cur = p;
}
const open = (kind: Unlock['kind'], id: string, level: number) => (UNLOCKS.find((u) => u.kind === kind && u.id === id)?.level ?? 99) <= level;
const subs = new Set<() => void>();
export const onProfile = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
let saved = '';
/** Another tab wrote the record since we did: carry on from that instead of overwriting it. */
function sync() { try { const now = localStorage.getItem(KEY); if (now && now !== saved) cur = null; } catch { /* private mode */ } }
function save() { try { const t = JSON.stringify(cur); localStorage.setItem(KEY, t); saved = t; } catch { /* private mode: lasts until the page closes */ } for (const f of subs) f(); }
export const unlocked = (kind: Unlock['kind'], id: string) => open(kind, id, rankOf(profile().xp).level);
export function pickLook(kind: Unlock['kind'], id: string): boolean {
  sync(); if (!unlocked(kind, id)) return false; const p = profile();
  if (kind === 'camo') p.camo = id as CamoId; else if (kind === 'reticle') p.reticle = id as ReticleId; else p.sight = id as SightId; save(); return true;
}
/** Add XP; the promotion it brought, if any, with what it opened. */
export function gain(xp: number, also?: (p: Profile) => void): { rank: Rank; opened: Unlock[] } | null {
  sync(); const p = profile(), a = rankOf(p.xp).level; p.xp += Math.max(0, Math.round(xp)); also?.(p); save();
  const r = rankOf(p.xp); return r.level > a ? { rank: r, opened: UNLOCKS.filter((u) => u.level > a && u.level <= r.level) } : null;
}
/** The gun's look, for fpGun(). */
export function gunLook(): { camo: CamoId; reticle: ReticleId; glow?: number } { const p = profile(); return { camo: p.camo, reticle: p.reticle, ...(p.sight ? { glow: SIGHTS[p.sight].hex } : {}) }; }
let badgeN = 0;
/** Rank badge: chevrons, then bars, then stars, on a shield whose metal gets richer (inline SVG). */
export function rankBadge(r: Rank, size = 44): string {
  const M = [['#6f7d84', '#3c474d'], ['#9a7a52', '#523c22'], ['#b98a56', '#5e4020'], ['#c9d2d6', '#5c6a71'], ['#dfe7ea', '#6d7f88'], ['#e6c15a', '#7a5a17'], ['#f0cc5e', '#80591a'], ['#ffdb70', '#8a4a1c'], ['#ffe08a', '#7a2a2a'], ['#fff0b0', '#5a2a6a']][r.tier], ink = r.tier >= 5 ? '#2a1a08' : '#10181c';
  const star = (x: number, y: number, s: number) => `<path d="${Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? s * 0.42 : s; return `${i ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join('')}Z" fill="${ink}"/>`;
  let g = ''; const n = r.step;
  if (r.level === TOP) g = star(32, 30, 17);
  else if (r.tier < 5) for (let i = 0; i < n; i++) { const y = 36 + (n - 1) * 2.8 - i * 6.2; g += `<path d="M18 ${y}L32 ${y - 8}L46 ${y}" fill="none" stroke="${ink}" stroke-width="3.6" stroke-linejoin="miter"/>`; }
  else if (r.tier < 7) for (let i = 0; i < n; i++) g += `<rect x="${32 - n * 3.6 + i * 7.2 + 1.2}" y="19" width="4.8" height="24" rx="1" fill="${ink}"/>`;
  else for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI * 2, q = n === 1 ? 0 : 10.5; g += star(32 + Math.cos(a) * q, 30 + Math.sin(a) * q, n === 1 ? 14 : 6.6); }
  const id = `rk${++badgeN}`; // its own gradient: one borrowed from a hidden badge doesn't draw
  return `<svg class="rank-badge" width="${size}" height="${size}" viewBox="0 0 64 64" role="img" aria-label="${r.name}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${M[0]}"/><stop offset="1" stop-color="${M[1]}"/></linearGradient></defs><path d="M32 3L57 11V33C57 47 46 56 32 61C18 56 7 47 7 33V11Z" fill="url(#${id})" stroke="#0a1014" stroke-width="2"/><path d="M32 7.5L53 14.2V33C53 44.5 44 52 32 56.5C20 52 11 44.5 11 33V14.2Z" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"/>${g}</svg>`;
}
/** tests */
export function resetProfile(p: Partial<Profile> = {}) { cur = { ...FRESH, medals: {}, ...p }; save(); }

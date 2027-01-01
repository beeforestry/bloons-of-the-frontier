// t236: whatever a Charmcap turned keeps its powers and uses them on the hive: the Beekeeper throws smoke and bees, the Brood Sac hatches
// friendly Scavengers, Hunters pounce, Chargers charge, and the bosses bring their lasers, acid, webs, boulders and bombs.
// Host only; what the others see is replayed there by `charmFx` (Sync 'chm'). Distances in metres. Strength follows the enemy's own
// brawling damage a second, so it fits both modes.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Overrun } from '../overrun/Overrun';
import { BOSS_ABIL, FLY, LOB, SMOKE } from '../overrun/data';

/** `every`: seconds between uses, `m`: a foe this near (m) sets it off, `k`: seconds' worth of brawling damage it does at once. */
interface Pow { every: number; m: number; k?: number; hatch?: [string, number] }
export const CHARM_POWERS: Record<string, Pow[]> = {
  scavenger: [{ every: 5, m: 14, k: 1 }], hunter: [{ every: 4, m: 14, k: 2.5 }], charger: [{ every: 7, m: 20, k: 3 }], armadillo: [{ every: 7, m: 24, k: 4 }], chupacabra: [{ every: 6, m: 16, k: 3.5 }],
  brood: [{ every: 12, m: 26, hatch: ['scavenger', 3] }],
  apiarist: [{ every: 7, m: 24 }, { every: 9, m: 28, k: 0.7 }],
  gargoyle: [{ every: 3.2, m: 19, k: 2 }], wyrm_scout: [{ every: 3.4, m: 17, k: 2 }], wyrm_fire: [{ every: 4.4, m: 23, k: 2.5 }], wyrm_iron: [{ every: 4.8, m: 19, k: 2.5 }],
  bile_titan: [{ every: 8, m: 20, k: 0.9 }, { every: 16, m: 26, hatch: ['scavenger', 4] }],
  boss_scarab: [{ every: 7, m: 30, k: 3 }, { every: 16, m: 30, hatch: ['hunter', 2] }],
  boss_dreadnought: [{ every: 7, m: 8, k: 3 }, { every: 8, m: 30, k: 3 }],
  bramble: [{ every: 3, m: 26, k: 2.5 }], // its balloons
  boss_worms: [{ every: 7, m: 10, k: 3 }, { every: 14, m: 30, hatch: ['worm_swarm', 2] }],
  boss_weaver: [{ every: 4, m: 30, k: 1 }],
  boss_zeppelin: [{ every: 7, m: 26, k: 2.5 }, { every: 18, m: 30, hatch: ['scavenger', 4] }],
  boss_dragon: [{ every: 5, m: 26, k: 3 }, { every: 18, m: 30, hatch: ['wyrm_scout', 2] }], // t275
  boss_leviathan: [{ every: 7, m: 11, k: 3 }, { every: 16, m: 30, hatch: ['charger', 2] }],
};
/** The most friendly hatchlings one parent keeps, and how long (s) they last. */
const BROOD_MAX = 6, BROOD_S = 30;
/** Smoke on the hive: how much slower it walks (bosses half that) and how hard it still bites. */
export const FOG = { slow: 0.5, bite: 0.5, last: 1.2 };
const DASH: Record<string, { t: number; k: number }> = { scavenger: { t: 1.2, k: 1.7 }, hunter: { t: 0.4, k: 2.9 }, charger: { t: 1.6, k: 2.2 }, armadillo: { t: 1.5, k: 3.2 }, chupacabra: { t: 0.5, k: 3 } };

interface St { cd: number[]; dash: number; hit: boolean; kids: Enemy[] }
const ST = new WeakMap<Enemy, St>();
/** How much faster it moves right now (a pounce or a charge). */
export const charmDash = (e: Enemy) => { const s = ST.get(e); return s && s.dash > 0 ? DASH[e.data.id]?.k ?? 1 : 1; };

export type CharmFx = 'smoke' | 'bees' | 'spit' | 'acid' | 'laser' | 'smash' | 'web' | 'bomb' | 'hatch' | 'dash';
/** Seen and heard on every screen. (x, y) = where it lands. */
export function charmFx(g: Game, e: { x: number; y: number }, k: CharmFx, x: number, y: number) {
  const px = 1 / (g.map.mpp ?? 0.05), beam = (color: string, width: number, dur = 0.35) => g.fx({ kind: 'beam', x: e.x, y: e.y - 14, x2: x, y2: y - 8, color, width, dur });
  switch (k) {
    case 'smoke': g.smokeCloud(x, y, SMOKE.r * px, SMOKE.dur, SMOKE.last, SMOKE.slow, true); g.fx({ kind: 'dust', x, y, r: SMOKE.r * 0.6 * px, color: '#e6a8dc', dur: 0.8 }); break;
    case 'bees': beam('#ffd84a', 2); break;
    case 'spit': beam('#8fe03a', 3); g.fx({ kind: 'acid', x, y, r: 2 * px, dur: 0.5 }); break;
    case 'acid': beam('#8fe03a', 5); g.fx({ kind: 'dust', x, y, r: BOSS_ABIL.acidM * px, color: '#8fe03a', dur: 0.8 }); if (g.isClient) g.acidPool(x, y, { r: BOSS_ABIL.acidM * px, dur: 5, dps: 0 }, 0.3, 'magic'); break;
    case 'laser': beam('#ff5ad8', 6); break;
    case 'smash': g.fx({ kind: 'boom', x, y, r: BOSS_ABIL.smashM * px, dur: 0.5 }); g.shock(x, y, BOSS_ABIL.smashM * 1.2 * px, 0.4); break;
    case 'web': beam('#e8e8f0', 3, 0.6); break;
    case 'bomb': g.fx({ kind: 'boom', x, y, r: LOB.bomb.r * px, dur: 0.5 }); break;
    case 'hatch': g.fx({ kind: 'ring', x, y, r: 3 * px, color: '#ff7ae6', dur: 0.4 }); break;
    case 'dash': g.fx({ kind: 'dust', x, y, r: 1.6 * px, color: '#d8a0d0', dur: 0.4 }); break;
  }
  g.noise(k === 'dash' ? 'h_pounce' : `h_${k}`, e.x, e.y, { lift: 1.5 }); if (k === 'bomb') g.sfx('explosion', x, y);
}

export function charmPowers(g: Game, e: Enemy, dt: number) {
  const list = CHARM_POWERS[e.data.id]; if (!list || g.isClient || e.stunT > 0) return;
  let s = ST.get(e); if (!s) ST.set(e, s = { cd: list.map((p, i) => Math.min(p.every, 1 + i * 2)), dash: 0, hit: true, kids: [] });
  s.dash -= dt; for (let i = 0; i < s.cd.length; i++) s.cd[i] -= dt;
  const px = 1 / (g.map.mpp ?? 0.05), dps = Math.max(e.data.meleeDps ?? 0, 6, Math.sqrt(e.maxHp) * 1.6) * e.allyPower, ov = g.overrun as Overrun | null;
  const flies = !!(e.data.air || e.data.flying || e.ov.alt != null), air = (o: Enemy) => !!(o.data.air || o.data.flying);
  const hurt = (o: Enemy, d: number) => o.takeDamage(g, d, 'magic', e, { ap: true, antiAir: true });
  const around = (x: number, y: number, r: number, d: number) => { for (const o of [...g.enemies]) if (o.alive && !o.ally && Math.hypot(o.x - x, o.y - y) < r + o.data.radius) hurt(o, d); };
  const sees = (o: Enemy) => !e.hunt || !ov?.canSee || flies || ov.canSee(e, o, 2.2, 1);
  const show = (k: CharmFx, x: number, y: number) => { charmFx(g, e, k, x, y); g.netHook.onCharmFx?.(e, k, x, y); };
  let foe: Enemy | null = null, bd = Infinity; for (const o of g.enemies) if (o.alive && !o.ally && o.data.vine !== 'wall') { const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < bd) { bd = d; foe = o; } }
  if (!foe) return;
  if (s.dash > 0 && !s.hit && bd < e.data.radius + foe.data.radius + 16 && (flies || !air(foe))) { s.hit = true; hurt(foe, dps * (list[0].k ?? 1)); if (foe.alive && !foe.data.boss) foe.stunT = Math.max(foe.stunT, 0.8); show('dash', foe.x, foe.y); }
  if (bd > 30 * px) return;
  for (let i = 0; i < list.length; i++) {
    const p = list[i], d = dps * (p.k ?? 0); if (s.cd[i] > 0 || bd > p.m * px) continue;
    const at: Enemy = foe; s.cd[i] = p.every;
    if (p.hatch) {
      s.kids = s.kids.filter((c) => c.alive); const n = Math.min(p.hatch[1], BROOD_MAX - s.kids.length); if (n <= 0) continue;
      for (let j = 0; j < n; j++) s.kids.push(spawnAlly(g, e, p.hatch[0], j, n)); show('hatch', e.x, e.y); return;
    }
    switch (e.data.id + i) {
      case 'scavenger0': case 'hunter0': case 'charger0': case 'armadillo0': case 'chupacabra0': if (!flies && air(at)) { s.cd[i] = 0.5; break; } s.dash = DASH[e.data.id].t; s.hit = false; show('dash', e.x, e.y); break;
      case 'apiarist0': show('smoke', at.x, at.y); break;
      case 'apiarist1':
        if (ov?.powers && e.hunt) for (let j = 0; j < LOB.bee.n; j++) ov.powers.send('bee', e, at, j);
        else { let n: number = LOB.bee.n; for (const o of [...g.enemies]) if (n > 0 && o.alive && Math.hypot(o.x - e.x, o.y - e.y) < p.m * px) { n--; hurt(o, d); show('bees', o.x, o.y); } }
        break;
      case 'wyrm_scout0': case 'wyrm_fire0': case 'wyrm_iron0': case 'gargoyle0': if (!sees(at)) { s.cd[i] = 0.5; break; } hurt(at, d); show('spit', at.x, at.y); break;
      case 'bile_titan0': g.acidPool(at.x, at.y, { r: BOSS_ABIL.acidM * px, dur: 5, dps: d }, 0.3, 'magic'); show('acid', at.x, at.y); break;
      case 'boss_scarab0': {
        if (!sees(at)) { s.cd[i] = 0.5; break; }
        const a = Math.atan2(at.y - e.y, at.x - e.x), c = Math.cos(a), q = Math.sin(a), L = p.m * px, w = BOSS_ABIL.laserWideM * px; let end = L;
        if (e.hunt && ov?.canSee) for (let m = bd; m < L; m += px) if (!ov.canSee(e, { x: e.x + c * m, y: e.y + q * m }, 2.2, 1)) { end = m; break; } // a wall stops it
        for (const o of [...g.enemies]) { const dx = o.x - e.x, dy = o.y - e.y, al = dx * c + dy * q; if (o.alive && !o.ally && al > 0 && al < end + o.data.radius && Math.abs(dy * c - dx * q) < w + o.data.radius) hurt(o, d); }
        show('laser', e.x + c * end, e.y + q * end); break;
      }
      case 'bramble0': around(at.x, at.y, 3.2 * px, d); show('bomb', at.x, at.y); break;
      case 'boss_worms0': case 'boss_dreadnought0': case 'boss_leviathan0': around(e.x, e.y, p.m * px, d); show('smash', e.x, e.y); break;
      case 'boss_dreadnought1': if (ov?.powers && e.hunt) ov.powers.send('rock', e, at, 0); else { around(at.x, at.y, LOB.rock.r * px, d); show('bomb', at.x, at.y); } break;
      case 'boss_weaver0': if (!sees(at)) { s.cd[i] = 0.5; break; } hurt(at, d); if (at.alive) { slow(g, at, 0.6, 3); if (!at.data.boss) at.stunT = Math.max(at.stunT, 0.8); } show('web', at.x, at.y); break;
      case 'boss_dragon0': around(at.x, at.y, LOB.fire.r * px, d); show('bomb', at.x, at.y); break;
      case 'boss_zeppelin0':
        if (ov?.powers && e.hunt) for (let j = 0; j < FLY.carpet; j++) ov.powers.send('bomb', e, at, j); else { around(at.x, at.y, LOB.bomb.r * 1.6 * px, d); show('bomb', at.x, at.y); }
        break;
    }
  }
}
function slow(g: Game, o: Enemy, k: number, t: number) { o.slowAmt = Math.max(o.slowAmt, o.data.boss ? k * 0.5 : k); o.slowT = Math.max(o.slowT, t); o.markSlow(g); }
/** A friendly cloud touches one of the hive. */
export function fogged(g: Game, o: Enemy) { if (o.fogT <= 0) g.fx({ kind: 'text', x: o.x, y: o.y - 34, text: '💨 slowed', color: '#ff9ce8', dur: 0.9 }); o.fogT = FOG.last; slow(g, o, FOG.slow, FOG.last); }

/** One more on your side, born of `e`: no points, no kill, gone after a while. */
export function spawnAlly(g: Game, e: Enemy, id: string, j: number, n: number, hp?: number): Enemy {
  const a = (j / n) * 6.283 + 0.4, r = 2 / (g.map.mpp ?? 0.05), ov = g.overrun as Overrun | null; let c: Enemy;
  if (e.hunt && ov) { c = ov.spawnMob(id, ov.landNear({ x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r }), e.ov.hpK ?? 1); ov.mobs.delete(c); }
  else { c = g.spawnEnemy(id, Math.max(1, e.progress + (j - n / 2) * 10), e.lateral, e.lane, e.hpMul); c.route = e.route; }
  g.enemies = g.enemies.filter((o) => o !== c); c.ally = true; c.allyPower = e.allyPower; c.charmT = BROOD_S; if (hp) c.maxHp = c.hp = hp;
  g.allies.push(c); return c;
}

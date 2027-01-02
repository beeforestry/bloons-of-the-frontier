// t299: how long a boss the computer plays takes to bring a survivor down, and how long he takes to bring the boss down. The survivor is played by an AI squadmate's head (overrun/bots.ts: a person's
// speed, magazine, reload and aim). No assertions: numbers to compare before and after a change of balance.
// esbuild tests/boss_balance.ts --bundle --platform=node --format=esm --main-fields=module,main --log-level=error --loader:.wasm=empty '--define:__GLB_FILES__=[]' --outfile=node_modules/.cache/boss_balance.mjs
// node node_modules/.cache/boss_balance.mjs duel [seeds] [classes] [bosses]      DODGE=0: one who never steps out of the red; MAP=morro; PROG=0.5: how far into a match
// node node_modules/.cache/boss_balance.mjs match [seeds] [minutes, 0 = Hive Rounds] [team]     whole matches: who brought survivors down
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { Unit } from '../src/entities/Unit';
import type { HurtBy } from '../src/systems/Melee';
import { BOSS_ROTA, OV_UNITS } from '../src/overrun/data';
let seed = 1; Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const [mode = 'duel', n = '3', a = '', b = ''] = process.argv.slice(2), MAP = process.env.MAP ?? 'tropical', DODGE = process.env.DODGE !== '0', PROG = +(process.env.PROG ?? 0.5), DT = 1 / 30;
const mean = (L: number[]) => (L.length ? L.reduce((p, q) => p + q, 0) / L.length : NaN), f = (v: number) => (Number.isFinite(v) ? v.toFixed(0) : '-');
type Fall = { by: string; slay: boolean; from: number }; const falls: Fall[] = []; let first = new WeakMap<Unit, number>(), dealt: Record<string, number> = {}; const take = Unit.prototype.takeDamage;
Unit.prototype.takeDamage = function (this: Unit, g: Game, amount: number, by?: HurtBy) {
  const was = this.alive, frac = this.health.frac, took = take.call(this, g, amount, by), id = by?.e?.data.id ?? '?';
  if (took > 0 && g.overrun && this.squad.owner >= 0 && !this.isWorker) { if (by?.e?.data.boss && !first.has(this)) first.set(this, g.time); dealt[id] = (dealt[id] ?? 0) + took / this.health.max; if (was && !this.alive) falls.push({ by: id, slay: !!by?.slay, from: frac }); }
  return took;
};
function start(o: object, cls: string[]) {
  const g = new Game(resolveMap(MAP)); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: cls.map((_, i) => i), localPid: 0, bots: 0, minutes: 10, ...o } as never); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never;
  cls.forEach((id, i) => ov.action(i, 'pick', { id })); for (const p of ov.players) p.bot = true; if (!DODGE) ov.powers.wayOut = () => null; return { g, ov };
}
if (mode === 'duel') {
  const classes = a ? a.split(',') : OV_UNITS.filter((u) => !u.vehicle).map((u) => u.id), bosses = b ? b.split(',') : [...BOSS_ROTA]; const all: { c: string; b: string; down: number; kill: number; one: boolean; left: number }[] = [];
  for (const c of classes) for (const id of bosses) for (let s = 1; s <= +n; s++) {
    seed = s * 977 + c.length * 31 + id.length; first = new WeakMap(); falls.length = 0; const { g, ov } = start({}, [c]); ov.noSpawn = true; for (let t = 0; t < 1; t += DT) g.update(DT); g.towers.length = 0; const u = ov.player(0)!.unit!; u.safeUntil = -1;
    let at = ov.landNear({ x: u.x + ov.px(24), y: u.y }); const e = id === 'boss_weaver' ? ov.spawnWeaver(PROG) : ov.spawnWild(id, PROG, at); e.x = at.x; e.y = at.y; const hp = e.hp; let t = 0; const t0 = g.time; for (; t < 180 && u.alive && e.alive; t += DT) g.update(DT);
    all.push({ c, b: id, down: u.alive ? NaN : g.time - (first.get(u) ?? t0), kill: e.alive ? NaN : g.time - t0, one: !u.alive && !!falls.at(-1)?.slay && falls.at(-1)!.from > 0.5, left: e.alive ? e.hp / hp : 0 });
  }
  const row = (name: string, L: typeof all) => console.log(name.padEnd(17), `beats it ${String(Math.round(100 * L.filter((q) => q.kill > 0).length / L.length)).padStart(3)}%`, `| down ${f(mean(L.filter((q) => q.down >= 0).map((q) => q.down))).padStart(4)} s after its first hit`, `| of the falls, one blow from over half health ${Math.round(100 * L.filter((q) => q.one).length / Math.max(1, L.filter((q) => q.down >= 0).length))}%`, `| boss beaten in ${f(mean(L.filter((q) => q.kill > 0).map((q) => q.kill)))} s, else left with ${f(100 * mean(L.filter((q) => !(q.kill > 0)).map((q) => q.left)))}%`);
  for (const id of bosses) row(id, all.filter((q) => q.b === id)); console.log(''); for (const c of classes) row(c, all.filter((q) => q.c === c)); console.log(''); row('all', all);
} else {
  const min = a === '' ? 5 : +a, team = (b || 'marine,knight,ranger,musketeer').split(','); let won = 0; const last: number[] = [], rounds: number[] = [], boss: number[] = [];
  for (let s = 1; s <= +n; s++) {
    seed = s * 7919; const { g, ov } = start(min ? { minutes: min } : { minutes: 0, hiveRounds: true }, team); const sb = ov.spawnBoss.bind(ov); let up = 0; const live: { e: { alive: boolean }; t: number }[] = []; ov.spawnBoss = (p: number) => { const e = sb(p); up++; live.push({ e, t: g.time }); return e; };
    let t = 0; for (; t < (min ? min * 60 + 20 : +(process.env.MAX ?? 900)) && ov.phase !== 'done'; t += DT) { g.update(DT); for (let i = live.length - 1; i >= 0; i--) if (!live[i].e.alive) { boss.push(g.time - live[i].t); live.splice(i, 1); } }
    if (ov.result === 'survivors') won++; last.push(t); rounds.push(ov.round); void up;
  }
  const by: Record<string, number> = {}; for (const q of falls) by[q.by + (q.slay ? ' (big blow)' : '')] = (by[q.by + (q.slay ? ' (big blow)' : '')] ?? 0) + 1; const B = falls.filter((q) => /^boss_|titan/.test(q.by)).length;
  console.log(`${MAP} ${min ? min + ' min' : 'Hive Rounds'} ${team.join(',')}: won ${won}/${n}, lasted ${f(mean(last))} s${min ? '' : `, round ${mean(rounds).toFixed(1)}`}, falls ${falls.length}, by bosses ${B}, bosses beaten ${boss.length} in ${f(mean(boss))} s`); console.log('  ', Object.entries(by).sort((p, q) => q[1] - p[1]).map(([k, v]) => `${k} ${v}`).join(', '));
}

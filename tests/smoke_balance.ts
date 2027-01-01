// t285: the balance bot (tests/balance_bot.js) on the lanes without a browser, with and without the smoke hiding bugs.
// node node_modules/.cache/smoke_balance.mjs <map> <difficulty> <on|off> <seed> <waves>
import { readFileSync } from 'node:fs';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { difficultyById } from '../src/data/difficulty';
import { towerById } from '../src/data/towers';
import { overloadCost } from '../src/systems/Boosts';
const [map, diff, on, sd, n] = process.argv.slice(2); let seed = +sd; Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const g = new Game(resolveMap(map), difficultyById(diff)), w = globalThis as unknown as { window: unknown; __game: unknown; __bot: { runWave(): { started: boolean; wave: number; hq: number; hqMax: number; state: string; leaked: number; towers: number } } };
w.window = globalThis; w.__game = { g, towerCost: (id: string) => towerById(id).tiers[0].cost, boosts: () => ({ cost: overloadCost(g.overload) }), fusion: () => null }; if (on === 'off') g.veils.lay = () => {};
(0, eval)(readFileSync('tests/balance_bot.js', 'utf8')); const curve: string[] = []; let r = { wave: 0, hq: 0, hqMax: 0, state: '', leaked: 0, towers: 0 } as ReturnType<typeof w.__bot.runWave>;
for (let i = 0; i < +n; i++) { const q = w.__bot.runWave(); if (!q.started) break; r = q; if (q.wave % 5 === 0) curve.push(`${q.wave}:${q.hq}`); if (q.state !== 'playing') break; }
console.log([map, diff, on, sd, 'wave', r.wave, r.state, `HQ ${r.hq}/${r.hqMax}`, 'leaked', r.leaked, 'towers', r.towers, 'hid', Math.round(g.veils.stats.hid), 's blown', g.veils.stats.blown, 'of', g.veils.stats.laid].join(' '), curve.join(' '));

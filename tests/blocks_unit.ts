// Walls and structures made of blocks (src/data/blocks.ts, src/game/blocks.ts), without a browser: npm run test:blocks -- [part]
// The layouts stand by themselves, blasts break them and what they carried comes down, openings can be walked through, cover and
// garrisons end, saves and checkpoints keep the ruins, and a host, a guest and a late joiner see the same blocks.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { applySave, snapshot, type SaveData } from '../src/game/Save';
import { resolveMap } from '../src/data/maps';
import { DOWN_AT, footed, packUp, turn, unpackUp, unsupported } from '../src/data/blocks';
import { FIELDWORKS, WORK_OF } from '../src/data/fieldworks';
import { PROP_DEFS } from '../src/data/props';
import { blockDepth } from '../src/data/osmBlocks';
import { CABRAS, MORRO } from '../src/fps/openProps';
import { Overrun, type OvSave } from '../src/overrun/Overrun';
import { Projectile } from '../src/entities/Projectile';
import { Sync, DEFAULT_SETTINGS, type MpSettings } from '../src/net/Sync';
import { unitById } from '../src/data/units';
import type { Struct } from '../src/game/blocks';

const only = process.argv[2], part = (name: string, f: () => void) => { if (only && only !== name) return; const t = Date.now(); f(); console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };
const DT = 1 / 30, fresh = (map: string) => { const g = new Game(resolveMap(map)); g.res.load({ credits: 1e6, scrap: 1e4 }, true); return g; };
const MAPS = ['morro', 'tropical'], UNIT = () => unitById('marine');
const at = (g: Game, s: Struct, k: number) => { const S = g.map.mpp!, b = s.layout.blocks[k], [x, z] = turn(b.x, b.z, s.a); return { x: s.x + x / S, y: s.y + z / S }; };
const left = (s: Struct) => s.n / s.layout.blocks.length;

part('layouts', () => {
  for (const id of MAPS) {
    const g = fresh(id); assert(g.blocks.list.length > 15);
    for (const s of g.blocks.list) {
      assert.equal(unsupported(s.layout, s.up).length, 0, `${id} ${s.kind}: an untouched structure stands`); assert(s.layout.blocks.some(footed));
      for (const b of s.layout.blocks) assert([b.x, b.y, b.z, b.hx, b.hy, b.hz, b.a, b.hp].every(Number.isFinite) && b.hx > 0 && b.hy > 0 && b.hz > 0);
      assert.deepEqual(unpackUp(packUp(s.up), s.up.length), s.up);
    }
    const other = fresh(id); assert.deepEqual(other.blocks.list.map((s) => [s.kind, Math.round(s.x), Math.round(s.y)]), g.blocks.list.map((s) => [s.kind, Math.round(s.x), Math.round(s.y)]), 'numbered the same everywhere');
  }
  assert.equal(unpackUp('!!', 12), null); assert.equal(unpackUp('A', 12), null);
  // the first-person field defences and the list the host breaks are the same things on the same spots
  for (const [id, places] of [['morro', MORRO], ['tropical', CABRAS]] as const) {
    const want = places.filter((p) => WORK_OF[p.name]), have = FIELDWORKS[id].filter((w) => w.kind !== 'sentry'); assert.equal(have.length, want.length);
    want.forEach((p, i) => { const w = have[i]; assert.equal(w.kind, WORK_OF[p.name]); assert.equal(w.x, p.x); assert.equal(w.y, p.y); assert.equal(w.s, p.s ?? 1); assert(Math.abs(w.a - (p.ry ?? 0)) < 1e-3); });
  }
});

part('walls', () => {
  const g = fresh('morro'), S = g.map.mpp!, s = g.blocks.list.find((q) => q.kind === 'ring')!, m = g.map.blocks![s.ref]; assert.equal(m.kind, 'magazine');
  const far = s.layout.blocks.map((b, i) => ({ i, c: Math.min(...s.layout.blocks.filter((q) => Math.abs(Math.sin(q.a - b.a)) > 0.5).map((q) => Math.hypot(q.x - b.x, q.z - b.z))) })), k = far.filter((q) => footed(s.layout.blocks[q.i])).sort((u, v) => v.c - u.c)[0].i, p = at(g, s, k), b = s.layout.blocks[k];
  assert(!g.walkable(p.x, p.y), 'whole wall blocks'); assert.equal(g.blocks.depth(p.x, p.y), blockDepth(g.map, p.x, p.y));
  g.blocks.blast(p.x, p.y, 40, 5); assert.equal(left(s), 1, 'a small blast only cracks it');
  let shots = 0; while (s.up[k] && shots < 20) { g.splash(p.x, p.y, 72, 60, 'explosive'); shots++; } assert(shots >= 1 && shots <= 4, `a tank shell needs ${shots} hits`);
  assert(left(s) < 1 && left(s) > 0.9, 'only that stretch of the long wall comes down'); assert.equal(unsupported(s.layout, s.up).length, 0, 'nothing hangs in the air');
  for (let i = 0; i < s.up.length; i++) { const q = s.layout.blocks[i]; if (Math.hypot(q.x - b.x, q.z - b.z) < 0.2) assert(!s.up[i], 'what stood on it fell'); }
  const [nx, nz] = turn(0, 1, b.a); for (let d = -15; d <= 15; d++) assert(g.walkable(p.x + (nx * d) / 10 / S, p.y + (nz * d) / 10 / S), `one can walk through the opening (${d / 10} m)`);
  const c = m.core!.reduce((q, v) => [q[0] + v[0] / m.core!.length, q[1] + v[1] / m.core!.length], [0, 0]); g.blocks.blast(c[0], c[1], 400, 999); assert(!g.walkable(c[0], c[1]), 'the magazine itself stays solid');
});

part('shelters', () => {
  const g = fresh('tropical');
  for (const s of g.blocks.list.filter((q) => q.kind === 'pavilion')) {
    const posts = s.layout.blocks.map((b, i) => ({ b, i })).filter((q) => q.b.look === 'concrete'), roof = s.layout.blocks.length - posts.length, side = posts.filter((q) => footed(q.b)); const p = at(g, s, side[0].i);
    g.blocks.blast(p.x, p.y, 22, 60); const standing = () => s.layout.blocks.filter((b, i) => b.look === 'tile' && s.up[i]).length; assert(!s.up[side[0].i]); assert(standing() > roof * 0.5, 'one post gone: most of the roof still holds');
    for (const q of posts) { const o = at(g, s, q.i); g.blocks.blast(o.x, o.y, 12, 900); } assert.equal(standing(), 0, 'no posts, no roof'); assert(s.down);
  }
});

part('structures', () => {
  for (const id of MAPS) {
    const g = fresh(id); let checked = 0;
    for (const e of g.envs) {
      const s = g.blocks.of('env', g.envs.indexOf(e))!, cells = e.cells.length; assert(e.gSlots() > 0 && e.gOpen()); if (cells) assert(!g.grid.isFree(e.cells[0].c, e.cells[0].r)); const ver = g.losVer;
      const sq = g.spawnSquad(UNIT(), { x: e.x, y: e.y + 40 }, false); g.garrisonSquad(sq, e); for (let t = 0; t < 6 && !e.garrisoned.length; t += DT) g.update(DT); const held = e.garrisoned.length;
      for (let n = 0; n < 40 && !s.down; n++) g.splash(e.x + ((n % 3) - 1) * 14, e.y + ((n % 2) - 0.5) * 14, 70, 60, 'explosive'); assert(s.down && left(s) < DOWN_AT, `${e.kind} comes down`);
      assert.equal(e.gSlots(), 0); assert(!e.gOpen() && !e.garrisoned.length && !g.garrisonables().includes(e)); if (held) checked++; if (cells) assert(g.grid.isFree(e.cells[0].c, e.cells[0].r), 'its ground can be built on'); assert(g.losVer > ver);
    }
    assert(checked > 0, 'a garrison was turned out');
    for (const p of g.props) { const near = { x: p.x + PROP_DEFS[p.kind].radius, y: p.y }; if (PROP_DEFS[p.kind].cover) assert(g.inCover(near)); g.bigBlast(p.x, p.y, 90, 40, 'explosive'); assert(p.gone, p.kind); assert(!g.props.some((q) => q !== p && PROP_DEFS[q.kind].cover && !q.gone && Math.hypot(q.x - near.x, q.y - near.y) < 90) ? !g.inCover(near) : true); }
  }
  const g = fresh('morro'), s = g.blocks.list.find((q) => q.seat)!; g.blocks.blast(s.seat![0], s.seat![1], 90, 200); assert(left(s) < 1, "a sentry box is also hit where first person has it");
});
part('shells', () => { // a player's shell that ends high on a wall breaks it but hurts nobody
  const g = fresh('morro'), s = g.blocks.list.find((q) => q.kind === 'ring')!, p = at(g, s, 0); const e = g.spawnEnemy('red', 10, 0, 0, 1); e.hunt = true; e.x = p.x; e.y = p.y; const hp = e.hp;
  const shoot = () => { const q = new Projectile({ kind: 'shell', x: p.x - 60, y: p.y, angle: 0, speed: 600, damage: 160, type: 'explosive', pierce: 1, splash: 72, live: [1e9, 0], wall: true }); q.life = 60 / 600; g.projectiles.push(q); for (let i = 0; i < 12; i++) { q.update(g, 1 / 60); if (!q.alive) break; } assert(!q.alive); };
  for (let i = 0; i < 4; i++) shoot(); assert(left(s) < 1); assert.equal(e.hp, hp);
});

part('saves', () => {
  const g = fresh('morro'); assert.equal(snapshot(g, 'normal' as never).bk, undefined, 'nothing to keep while all stands');
  for (const s of g.blocks.list.slice(0, 9)) { const p = at(g, s, 0); g.blocks.blast(p.x, p.y, 80, 200); }
  const pr = g.props[0]; g.bigBlast(pr.x, pr.y, 120, 50, 'explosive'); assert(pr.gone);
  const save = JSON.parse(JSON.stringify(snapshot(g, 'normal' as never))) as SaveData, h = fresh('morro'); applySave(h, save); assert.deepEqual(h.blocks.state(), g.blocks.state()); assert(h.props[0].gone && h.blocks.list.some((s) => s.n < s.layout.blocks.length));
  delete save.bk; const old = fresh('morro'); applySave(old, save); assert.equal(old.blocks.state(), null, 'an older save: all whole');
  h.blocks.load(null); assert(h.blocks.list.every((s) => s.n === s.layout.blocks.length)); assert(!h.props[0].gone && !h.grid.isFree(h.props[0].cells[0].c, h.props[0].cells[0].r), 'whole again');
  for (const bad of [5, {}, [[1]], [[0, 'zz']], [['x', 'A']], [null]]) h.blocks.load(bad); assert(h.blocks.list.every((s) => s.n === s.layout.blocks.length), 'nonsense changes nothing');
  // a survival checkpoint
  const og = fresh('morro'); og.mode = 'overrun'; const ov = new Overrun(og, { minutes: 5, bots: 0, humans: [0], localPid: 0 }); (ov as unknown as { players: { cls: string }[] }).players[0].cls = 'marine'; ov.beginLive?.(false);
  const w = og.blocks.list[0], p = at(og, w, 0); og.blocks.blast(p.x, p.y, 90, 400); const ck = ov.checkpoint() as OvSave | null; if (ck) { assert(ck.bk?.length === 1); og.blocks.load(null); ov.restore(JSON.parse(JSON.stringify(ck)) as OvSave); assert.deepEqual(og.blocks.state(), ck.bk); }
});

part('online', () => {
  type Msg = Record<string, unknown>; let bytes = 0; const net = (role: 'host' | 'client') => ({ role, code: 'TEST', run: 1, conns: new Map<number, unknown>(), cards: new Map(), onMsg: (_p: number, _m: Msg) => {}, onLeave: () => {}, onJoin: () => {}, onStatus: () => {}, onEvent: () => {}, onRtt: () => {}, send: () => {}, broadcast: () => {}, toast: () => {}, close: () => {}, rtt: 0 });
  const wire = (m: Msg) => JSON.parse(JSON.stringify(m)) as Msg, S: MpSettings = { ...DEFAULT_SETTINGS, mode: 'coop', waveTimer: 0 }, P = [{ pid: 0, name: 'A', ready: true }, { pid: 1, name: 'B', ready: true }];
  for (const id of MAPS) {
    const hn = net('host'), cn = net('client'); hn.conns.set(1, {}); cn.conns.set(0, {}); const hg = new Game(resolveMap(id)), cg = new Game(resolveMap(id)), host = new Sync(hg, hn as never, S, P, 0), guest = new Sync(cg, cn as never, S, P, 1);
    let drop = false, to = cn; hn.send = hn.broadcast = ((...a: unknown[]) => { const m = a[a.length - 1] as Msg; if (m.BK || m.BF) bytes = Math.max(bytes, JSON.stringify({ BK: m.BK, BF: m.BF }).length); if (!drop) to.onMsg(0, wire(m)); }) as never;
    const tick = (s: number, g = cg) => { for (let t = 0; t < s; t += DT) { hg.update(DT); host.update(DT); g.update(DT); } };
    const falls: number[] = []; cg.blocks.on.add((f) => falls.push(f.lost.length)); tick(0.3); const same = (g: Game) => assert.deepEqual(g.blocks.list.map((s) => packUp(s.up)), hg.blocks.list.map((s) => packUp(s.up)));
    cg.blocks.blast(hg.blocks.list[0].x, hg.blocks.list[0].y, 900, 999); assert.equal(cg.blocks.state(), null, 'a guest breaks nothing by itself');
    for (const s of hg.blocks.list) { const p = at(hg, s, 0); hg.bigBlast(p.x, p.y, 40, 60, 'explosive'); tick(0.1); } tick(0.3); same(cg); assert(falls.reduce((a, b) => a + b, 0) > 50, 'the guest saw it come down');
    assert.deepEqual(cg.props.map((p) => !!p.gone), hg.props.map((p) => !!p.gone)); assert.deepEqual(cg.envs.map((e) => e.broken), hg.envs.map((e) => e.broken));
    drop = true; const q = at(hg, hg.blocks.list[0], 200 % hg.blocks.list[0].up.length); hg.bigBlast(q.x, q.y, 150, 60, 'explosive'); tick(0.3); drop = false; tick(3); same(cg); // the news was lost on the way: the full list makes up for it
    const lg = new Game(resolveMap(id)), ln = net('client'), late = new Sync(lg, ln as never, S, P, 1); let seen = 0; lg.blocks.on.add((f) => { seen += f.lost.length; }); to = ln; tick(3, lg); same(lg); assert.equal(seen, 0, 'a late joiner finds the ruins, without a show');
    hg.blocks.load(null); tick(3, lg); same(lg); for (const s of [host, guest, late]) s.dispose();
  }
  assert(bytes < 6000, `at most ${bytes} bytes about walls in a snapshot`); console.log(`  biggest wall news: ${bytes} bytes`);
});
console.log('blocks: all good');

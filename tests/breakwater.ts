// node --import tsx tests/breakwater.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { getNav } from '../src/fps/navmesh';
import { CABRAS, cabrasH, canueloPx } from '../src/fps/cabras3d';
import { setFineHeights } from '../src/data/terrain';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { SIGNAL } from '../src/overrun/Rounds';

function match(map: string, rounds = true) {
  const g = new Game(resolveMap(map));
  g.mode = 'overrun';
  const ov = new Overrun(g,{humans:[0], localPid:0, minutes:rounds ? 0 : 3, bots:0, rounds});
  assert.equal(ov.action(0,'pick',{id:'marine'}),'');
  return ov;
}
for (const id of ['morro','tropical']) {
  const ov = match(id), run = ov.rounds!, u = ov.me!.unit!;
  console.log(id);
  assert.equal(run.racks.length,3);
  assert.equal(run.near(u),undefined);
  const rack = run.racks[0];
  u.x = rack.x; u.y = rack.y;
  u.manual = {mx:0,my:0,aim:0,fire:false,target:null};
  run.swap(u);
  assert.equal(run.weapon,'sniper_monkey');
  assert.equal(u.t(ov.g).stats.damage,240);
  assert.equal(rack.gun,'marine');
  run.swap(u);
  assert.equal(run.weapon,'marine');
  run.swap(u);
  ov.update(ov.g,60);
  assert.equal(run.round,0);
  run.begin();
  ov.update(ov.g,1);
  assert.equal(ov.mobs.size,0);
  let titan = false, wardens = 0, lancers = 0, sawSupply = false, sawRescue = false;
  const deployed = () => ov.g.enemies.filter(e => e.hunt && !e.isSplitChild).length;
  const arrivals = new Set<string>();
  for (let n=0; n<4000 && ov.phase==='live'; n++) {
    ov.update(ov.g,.1);
    const post = run.signal;
    if (post?.kind === 'supply') {
      sawSupply = true;
      if (id === 'morro' && !run.supplied) {
        const points = ov.me!.points;
        Object.assign(u, { x: post.x, y: post.y });
        u.health.hp = u.health.max / 2;
        ov.update(ov.g, SIGNAL.supplySeconds);
        assert.equal(ov.me!.points - points, SIGNAL.supplyPoints);
        assert.equal(u.health.hp, u.health.max);
        assert(run.supplied && !run.signal);
      }
    }
    if (post?.kind === 'rescue' && !sawRescue) {
      assert.equal(run.round, 5);
      assert.equal(ov.phase, 'live');
      assert.equal(post.seconds, 0);
      assert(run.clearRoute(u, post));
      assert.equal(deployed(), 45, 'five complete waves before the beacon activates');
      const approach = { x: u.x, y: u.y };
      Object.assign(u, { x: post.x, y: post.y });
      ov.update(ov.g, .5);
      assert.equal(post.seconds, .5);
      Object.assign(u, approach);
      ov.update(ov.g, .5);
      assert.equal(post.seconds, .5, 'progress is banked outside the ring');
      assert(!post.inRange);
      Object.assign(u, { x: post.x, y: post.y });
      sawRescue = true;
    }
    if (run.arrival) {
      arrivals.add(run.arrival.kind);
      assert(run.arrival.size <= 3);
      if (run.arrival.elapsed < run.arrival.unloadAt) assert(![...ov.mobs].some(m => m.alive));
    }
    for (const mob of ov.mobs) {
      if (mob.ov.reinforcement === 'warden') wardens++;
      if (mob.ov.reinforcement === 'lancer') lancers++;
      if (mob.data.id === 'bile_titan') titan = true;
      u.manual.target = mob;
      for (let i=0; i<30 && mob.alive; i++) ov.g.manualUnitAttack(u,u.t(ov.g));
      assert(!mob.alive,mob.data.id);
    }
  }
  assert(sawSupply && sawRescue);
  assert.equal(run.supplied, id === 'morro');
  assert.equal(run.pickup, SIGNAL.pickupSeconds);
  assert.equal(deployed(),48, '45 authored hostiles plus three at extraction, before swarm splits');
  assert(titan);
  assert(wardens > 0 && lancers > 0);
  assert.deepEqual([...arrivals].sort(), ['breach', 'carrier']);
  assert.equal(ov.me!.kills, ov.g.enemies.filter(e => e.hunt && !e.alive && (!e.splitDone || e.isSplitChild)).length);
  assert.equal(ov.g.state,'won');
  const loss = match(id);
  loss.me!.unit!.alive = false;
  loss.update(loss.g,.1);
  assert.equal(loss.g.state,'lost');
  const timed = match(id,false);
  timed.update(timed.g,1);
  assert.equal(timed.timeLeft,179);
  assert.equal(timed.rounds,undefined);
}

// Use the shipped grid and verify a complete route in both directions.
const cabras = match('tropical');
const decoded = gunzipSync(readFileSync('public/assets/maps/tropical/cabras3d.dat'));
const grid = { h: Float32Array.from(new Uint16Array(decoded.buffer, decoded.byteOffset, CABRAS.cols * CABRAS.rows),
  value => value / 100 + CABRAS.off), cls: new Uint8Array(), fl: new Uint8Array() };
setFineHeights('tropical', (x, y) => cabrasH(grid, x, y));
try {
  const nav = await getNav(cabras.g);
  assert(nav, 'El Cañuelo navigation');
  const courtyard = canueloPx(-4, -5), threshold = canueloPx(-4, 15);
  for (const [from, to] of [[threshold, courtyard], [courtyard, threshold]]) {
    const path = nav.path(...from, ...to);
    assert(path.length >= 2, 'El Cañuelo entrance and stair must connect');
    const end = path.at(-1)!;
    assert(Math.hypot(end[0] - to[0], end[1] - to[1]) < 8);
  }
} finally {
  setFineHeights(null);
}

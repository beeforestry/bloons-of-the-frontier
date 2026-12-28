// Headless balance bot: injected into the page, drives window.__game.g with a fixed,
// difficulty-agnostic strategy and fast-forwards the sim (no rendering) one wave at a time.
window.__bot = (() => {
  const H = window.__game, g = H.g;
  const ROT = window.__BOT_ROT || ['dart_monkey', 'ninja_monkey', 'gatling_cherry_bomber', 'unsc_autoturret', 'tesla_coil', 'wizard_monkey', 'unsc_flak', 'repeater_gatling',
    'chomper', 'boomerang_monkey', 'sniper_monkey', 'glue_slinger', 'hypno_shroom', 'arcane_obelisk', 'star_emperor', 'unsc_rail', 'flame_melon_mortar', 'super_monkey'];
  let rot = 0, maxTowers = 0;
  // candidate cells: free cells sorted by how much path they cover (samples within 150 px)
  const samples = []; g.paths.forEach((p, li) => { for (let f = 0.04; f < 0.97; f += 0.02) samples.push({ ...p.at(p.length * f), li }); });
  const laneOf = (x, y) => { let b = 0, bd = 1e9; for (const s of samples) { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; b = s.li; } } return b; };
  const cells = [];
  for (let r = 0; r < g.grid.rows; r++) for (let c = 0; c < g.grid.cols; c++) if (g.grid.isFree(c, r)) {
    const q = g.grid.cellCenter(c, r); let cov = 0, near = 1e9;
    for (const s of samples) { const d = Math.hypot(s.x - q.x, s.y - q.y); if (d < 150) cov++; near = Math.min(near, d); }
    if (near > 34 && cov) cells.push({ c, r, cov });
  }
  // t56 free placement: also lane-hugging spots (pw/2 + ~14 px off the road, both sides), like a BTD6 player
  if (g.placementSpot) {
    const o = g.map.pathWidth / 2 + 16;
    for (const p of g.paths) for (let d = 60; d < p.length - 60; d += 34) { const a = p.at(d);
      for (const sd of [1, -1]) { const x = a.x + Math.cos(a.ang + Math.PI / 2) * o * sd, y = a.y + Math.sin(a.ang + Math.PI / 2) * o * sd;
        if (!g.grid.isLandAt(x, y)) continue; let cov = 0; for (const s of samples) if (Math.hypot(s.x - x, s.y - y) < 150) cov++;
        cells.push({ ...g.grid.worldToCell({ x, y }), x, y, cov: cov + 0.5 }); } }
  }
  // t100: optional water / shoreline candidates (window.__BOT_WATER) so destroyers + Harbor Beacons get bay spots
  if (window.__BOT_WATER && g.isWaterAt) {
    for (let y = 24; y < g.map.height; y += 40) for (let x = 24; x < g.map.width; x += 40) {
      if (!g.isWaterAt(x, y) && !(g.isShoreAt && g.isShoreAt(x, y))) continue;
      let cov = 0, near = 1e9; for (const s of samples) { const d = Math.hypot(s.x - x, s.y - y); if (d < 200) cov++; near = Math.min(near, d); }
      if (cov && near > 40) cells.push({ ...g.grid.worldToCell({ x, y }), x, y, cov, water: true });
    }
  }
  cells.sort((a, b) => b.cov - a.cov);
  for (const x of cells) { const q = x.x !== undefined ? x : g.grid.cellCenter(x.c, x.r); x.li = laneOf(q.x, q.y); }
  const spotFor = (id) => {
    // spread: weakest-covered lane first, and avoid stacking everything in one cluster
    const per = g.paths.map(() => 0); for (const t of g.towers) per[laneOf(t.x, t.y)]++;
    const want = per.indexOf(Math.min(...per));
    const score = (x) => { const q = x.x !== undefined ? x : g.grid.cellCenter(x.c, x.r); let n = 0; for (const t of g.towers) if (Math.hypot(t.x - q.x, t.y - q.y) < 110) n++; return x.cov - n * 4 + (x.li === want ? 25 : 0); };
    const order = cells.map((x) => [score(x), x]).sort((a, b) => b[0] - a[0]).map((a) => a[1]);
    for (const x of order) { if (!g.placementSpot) { if (g.grid.isFree(x.c, x.r)) return { c: x.c, r: x.r }; continue; }
    const q = x.x !== undefined ? x : g.grid.cellCenter(x.c, x.r), s = g.placementSpot(id, q); if (s) return s; } return null; };
  const SQ = ['paladin', 'marine', 'line_watch', 'odst', 'ranger'];
  let sqi = 0;
  const macro = () => {
    // a couple of supply pads, then a reactor (pop + tech)
    const free = g.pads.filter((p) => !p.building);
    const want = g.buildings.filter((b) => b.data.id === 'supply').length < 2 ? 'supply' : !g.buildings.some((b) => b.data.id === 'reactor') ? 'reactor' : null;
    if (want && free.length && g.waves.index >= 3) g.buildOnPad(free[0], want);
    // troops hold the last stretch of every lane
    if (g.waves.index >= 1) for (let l = 0; l < g.paths.length; l++) {
      const mine = g.squads.filter((q) => q.alive && q.botLane === l).length;
      if (mine >= 1 + Math.floor(g.waves.index / 15) || g.res.credits < 400) continue;
      const id = SQ[sqi % SQ.length];
      if (!g.canDeploy(id)) { sqi++; continue; }
      const pth = g.paths[l], at = pth.at(pth.length * (0.72 + 0.05 * (mine % 3)));
      const q = g.deploySquad(id, at); if (q) { q.botLane = l; sqi++; }
    }
  };
  const powers = () => {
    const front = g.enemies.filter((e) => e.alive).sort((a, b) => a.remaining - b.remaining)[0];
    if (front && g.energy >= 60) g.castPower('mac', { x: front.x, y: front.y });
    if (g.energy >= 35 && g.hq.health.hp < g.hq.health.max * 0.6) g.castPower('heal', { x: g.hq.x, y: g.hq.y });
    // t106: Rage whenever a real push is on the field (window.__BOT_NOBOOST disables Rage + Overload for A/B runs)
    if (!window.__BOT_NOBOOST && g.activateRage && g.rageCd <= 0 && g.enemies.filter((e) => e.alive).length >= 8) g.activateRage();
  };
  // t104 (window.__BOT_FUSE): an aggressive fuser — new towers of a type that already has an unfused max-tier copy
  // are built right next to it, and every eligible pair is fused as soon as the fee is affordable.
  const FUSE = !!window.__BOT_FUSE && !!g.fuseTowers;
  const fuseSpot = (id) => {
    const solo = g.towers.find((t) => t.data.id === id && !t.fused && t.main != null && !g.fusionPartner(t)); if (!solo) return null;
    const R = g.towerRadius(id) * 2 + 8;
    for (const k of [1, 1.3]) for (let a = 0; a < 12; a++) { const s = g.placementSpot(id, { x: solo.x + Math.cos(a * 0.5236) * R * k, y: solo.y + Math.sin(a * 0.5236) * R * k }); if (s) return s; }
    return null; };
  const fuseAll = () => { if (!FUSE) return; for (const t of [...g.towers]) { if (!t.alive) continue; const p = g.fusionPartner(t); if (p && g.res.credits >= H.fusion(g.towers.indexOf(t)).fee) g.fuseTowers(t, p); } };
  const spend = () => {
    for (const p of g.pickups) if (p.alive) p.collect(g, 1, 'hover');
    fuseAll();
    for (let guard = 0; guard < 60; guard++) {
      const id = ROT[rot % ROT.length], cost = H.towerCost(id);
      const ups = g.towers.filter((t) => t.open.length).sort((a, b) => a.upCost(g, a.plan) - b.upCost(g, b.plan));
      const cheapUp = ups[0];
      const wantNew = g.towers.length < Math.min(70, 8 + g.waves.index * 0.8) && (!cheapUp || g.towers.length < 5 || cost <= cheapUp.upCost(g, cheapUp.plan) * 1.2);
      if (wantNew) {
        if (g.res.credits < cost) break;
        const cell = (FUSE && fuseSpot(id)) || spotFor(id);
        if (!cell || !g.placeTower(id, cell)) { rot++; continue; }
        rot++; maxTowers = Math.max(maxTowers, g.towers.length);
      } else if (cheapUp) { if (!cheapUp.upgrade(g, cheapUp.plan)) break; } else break;
    }
    fuseAll();
    // t106: Overload Core once spare money piles up (more than 2× its price after this round of building)
    if (!window.__BOT_NOBOOST && g.buyOverload) for (let k = 0; k < 3 && g.overload < 12 && g.res.credits > 2 * H.boosts().cost; k++) g.buyOverload();
    if (g.res.credits > 250 || g.waves.index % 4 === 3) macro();
  };
  const runWave = (maxSec = 400) => {
    spend();
    if (!g.waves.start(g)) return { started: false };
    let t = 0; g.speed = 1;
    while ((g.waves.active || g.enemies.length) && g.state === 'playing' && t < maxSec) { g.update(0.1); t += 0.1; if ((t * 10 | 0) % 50 === 0) { spend(); powers(); } }
    return { started: true, fusions: g.stats.fusions || 0, t: Math.round(t), wave: g.waves.index, hq: Math.ceil(g.hq.health.hp), hqMax: g.hq.health.max, state: g.state, towers: g.towers.length, credits: Math.floor(g.res.credits), leaked: g.stats.leaked };
  };
  return { runWave, spend, cells: cells.length };
})();

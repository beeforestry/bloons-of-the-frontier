// Unit checks for src/fps/viewmodelAnim.ts (pure math): drop / landing, reload pose, kill beat.
// Usage: npx tsx tests/unit_viewmodelAnim.ts
import { CombatFeel, reloadPose, COMBAT_FEEL } from '../src/fps/viewmodelAnim';
let fails = 0; const check = (ok: boolean, m: string) => { console.log(ok ? '  ✓' : '  ✗', m); if (!ok) fails++; };
const dt = 1 / 60;
{ // stepping off a 3 m ledge: the eye falls instead of snapping, lands, and dips
  const f = new CombatFeel(); let y = 0;
  for (let i = 0; i < 10; i++) y = f.eye(5, dt, true, 1, i * 0.05, 0);
  y = f.eye(2, dt, true, 1, 0.55, 0);
  check(y > 4.5, `the eye starts the fall near the ledge height (${y.toFixed(2)} m, ground 2 m)`);
  let frames = 0; while (f.drop > 0 && frames < 200) { f.eye(2, dt, true, 1, 0.6, 0); f.update(dt); frames++; }
  check(frames > 10 && frames < 60, `falls in ${(frames * dt).toFixed(2)} s`);
  check(f.stats.lands === 1, 'lands once');
  let mn = 0; for (let i = 0; i < 30; i++) { f.update(dt); mn = Math.min(mn, f.dip.x); }
  check(mn < -0.02, `landing dips the view (${mn.toFixed(3)} m)`);
  for (let i = 0; i < 120; i++) f.update(dt);
  check(Math.abs(f.dip.x) < 0.002, 'dip settles');
}
{ // small stair steps and teleports never fall
  const f = new CombatFeel(); let y = 5; f.eye(y, dt, true, 1, 0, 0);
  for (let i = 0; i < 20; i++) { y -= 0.1; f.eye(y, dt, true, 1, i * 0.08, 0); }
  check(f.stats.falls === 0, 'walking down stairs does not trigger a fall');
  f.eye(0, dt, true, 1, 50, 50);
  check(f.drop === 0, 'a teleport does not trigger a fall');
  f.eye(10, dt, false, 1, 50, 50); f.eye(5, dt, false, 1, 50, 50);
  check(f.drop === 0, 'vehicles / towers never fall');
}
{ // reload pose
  const o = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  check(reloadPose(0, o).rz === 0 && reloadPose(1, o).rz === 0, 'no pose before / after the reload');
  check(Math.abs(reloadPose(0.5, o).rz - COMBAT_FEEL.reloadRoll) < 1e-6, 'gun on its side mid-reload');
  const yOut = reloadPose(0.3, o).y, yIn = reloadPose(0.58, o).y;
  check(yOut < yIn, 'magazine out jerks the gun down, magazine in jolts it up');
}
{ // kill beat
  const f = new CombatFeel(); const thump = f.onKill(false, 1);
  check(f.timeScale < 0.2 && thump > 0, 'kill: hitstop + camera thump');
  let mn = 0; for (let i = 0; i < 30; i++) { f.update(dt); mn = Math.min(mn, f.fov.x); }
  check(f.timeScale === 1, 'hitstop ends');
  check(mn < -1, `FOV punch-in (${mn.toFixed(2)}°)`);
  check(new CombatFeel().onKill(false, 0) === 0, 'screen shake Off: no camera thump');
}
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);

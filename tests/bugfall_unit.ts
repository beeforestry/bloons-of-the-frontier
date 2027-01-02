// t292: how the hive's common bugs die. npm run test:bugfall
import { readFileSync, existsSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { BUG_FALL, BUG_FRAMES, BUG_GONE, BUG_MAX, BugFalls, bugAt, fallsOver, type P3 } from '../src/game/bugFall';
import { fallArt } from '../src/game/bossFall';
import { BugFalls3d } from '../src/fps/bugFall3d';
import { ENEMIES } from '../src/data/enemies';
let fails = 0; const check = (ok: unknown, m: string) => { if (!ok) fails++; console.log(ok ? '  ✓' : '  ✗', m); }, ids = Object.keys(BUG_FALL);

console.log('who'); check(['scavenger', 'hunter', 'charger', 'brood', 'ironback', 'warden'].every((id) => ids.includes(id)) && ids.every((id) => ENEMIES[id].sprite === BUG_FALL[id].sprite), ids.join(' '));
check(fallsOver({ id: 'hunter' }) && !fallsOver({ id: 'hunter', cause: 'boom' }) && !fallsOver({ id: 'hunter', cause: 'ice' }) && !fallsOver({ id: 'boss_scarab' }) && !fallsOver({ id: 'red' }), 'blown up or frozen it still breaks apart; bosses and balloons are not in it');

console.log('the movement'); for (const id of ids) {
  const K = BUG_FALL[id], N = 9, pts: P3[] = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) { const a = i / (N - 1) * 2 - 1, b = j / (N - 1) * 2 - 1, c = k / (N - 1); pts.push([a * 1.9, b * 1.1, c * 1.5]); }
  let was = pts.map((p) => [...p] as P3), bad = false, jump = 0, low = 9, off = 0; for (let n = 0; n <= 100; n++) { const now = pts.map((p) => { const q = [...p] as P3; K.warp(q, n / 100); if (!q.every(Number.isFinite)) bad = true; return q; }); if (!n) now.forEach((p, i) => { off = Math.max(off, Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2])); }); else now.forEach((p, i) => { jump = Math.max(jump, Math.hypot(p[0] - was[i][0], p[1] - was[i][1], p[2] - was[i][2])); }); was = now; low = Math.min(low, ...now.map((p) => p[2])); }
  check(!bad && off < 0.03, `${id}: starts as it stood (off by ${off.toFixed(3)})`); check(jump < 0.5, `  …without a jump (${jump.toFixed(2)} units at most in a hundredth of it)`); check(low > -1.6, `  …and not deep in the ground (${low.toFixed(2)})`);
  check(K.move >= 0.5 && K.move <= 2 && K.lie > BUG_GONE && K.beats.every((b, i) => b.q > 0 && b.q < 1 && (!i || b.q >= K.beats[i - 1].q)), `  …in ${K.move} s, lies for ${K.lie} s`);
}

console.log('the list'); { const d = (seq: number, id: string, time = 10, cause = 'normal') => ({ seq, uid: seq, id, x: 100, y: 100, dx: 1, dy: 0, ang: 0.5, cause, boss: false, layer: false, shatter: false, time }) as never;
  const L = new BugFalls(); L.take([d(1, 'hunter')], 1, 90, 10); check(!L.list.length, 'one that died before you looked stays gone'); L.take([d(2, 'hunter'), d(3, 'hunter', 10, 'boom'), d(4, 'red'), d(5, 'scavenger', 2)], 5, 90, 10); check(L.list.length === 1 && L.now.has(2) && !L.now.has(3), 'only who falls over, and only fresh ones');
  let seq = 5; for (let i = 0; i < 300; i++) L.take([d(++seq, 'scavenger')], seq, BUG_MAX.map[0], 10); check(L.list.length <= BUG_MAX.map[0] + 2 && L.stats.full > 0, `a massacre: ${L.list.length} lie, the other ${L.stats.full} break apart as before`);
  const said: string[] = []; for (let i = 0; i < 60 * 6; i++) L.step(1 / 60, (_, b) => said.push(b.k)); check(!L.list.length && said.length > 20, 'all of them go, every moment told'); let was = 1; const f = { seq: 1, uid: 1, id: 'charger', kind: BUG_FALL.charger, x: 0, y: 0, a: 0, dx: 0, dy: 0, t: 0, said: 0, burn: false }; let jump = 0; for (f.t = 0; f.t < f.kind.move + f.kind.lie; f.t += 1 / 60) { const k = bugAt(f).k; jump = Math.max(jump, Math.abs(k - was)); was = k; } check(jump < 0.05 && was < 0.05, 'and sink away softly'); }

console.log('in first person'); { const scene = new THREE.Scene(), S = new BugFalls3d(scene, 0.125, () => 2, true), g = new THREE.BoxGeometry(1.6, 0.7, 1.2, 12, 6, 10).translate(0, 0.35, 0);
  check(!S.ready('charger') && !S.start({ seq: 1, uid: 1, id: 'charger', kind: BUG_FALL.charger, x: 80, y: 80, a: 0, dx: 0, dy: 0, t: 0, said: 0, burn: false }, 1), 'no model yet: it breaks as before');
  S.learn('charger', g, Object.assign(new THREE.MeshStandardMaterial(), { userData: { creature: { map: new THREE.Texture() } } }) as never); let n = 0; while (!S.ready('charger') && n++ < 5000) S.prepare(2); check(S.ready('charger'), `made ready a little at a time (${n} steps)`); const f = { seq: 1, uid: 1, id: 'charger', kind: BUG_FALL.charger, x: 80, y: 80, a: 0, dx: 0, dy: 0, t: 0, said: 0, burn: false };
  check(S.start(f, 1) && S.n === 1, 'it falls'); let bad = false; for (f.t = 0; f.t < f.kind.move + f.kind.lie; f.t += 0.05) { S.sync([f]); const m = scene.children.find((o) => o.name === 'bugfall') as THREE.Mesh; if (!m || !m.position.toArray().every(Number.isFinite) || Math.abs(m.position.y - 2) > 1.5) bad = true; } check(!bad, 'on the ground the whole time'); check([...S.shades()].length <= 1 && (scene.children.find((o) => o.name === 'bugfall') as THREE.Mesh).castShadow, 'with a shadow'); S.sync([]); check(!S.n && !scene.children.some((o) => o.name === 'bugfall'), 'and then it is gone'); S.dispose(); }

console.log('the pictures'); const J = JSON.parse(readFileSync('src/render/top.json', 'utf8')); let kb = 0; for (const id of ids) { const k = fallArt(BUG_FALL[id].sprite), t = J[k], file = `public/assets/v3/top/${k}.webp`; check(t && t.c === BUG_FRAMES && existsSync(file) && existsSync(`public/assets/v3/top/big/${k}.avif`), k); if (existsSync(file)) { const one = statSync(file).size / 1024; kb += one; check(one < 120, `  …${Math.round(one)} KB, fetched when one first shows up`); } } check(kb < 88 * ids.length, `${Math.round(kb)} KB for all of them`);
console.log(fails ? `${fails} failed` : 'all good'); process.exit(fails ? 1 : 0);

// t297: new shaders never stop the picture (src/fps/softShaders.ts), and the hands' scene lists without moving (src/fps/handsScene.ts). Run: npm run test:soft
import * as THREE from 'three';
(globalThis as unknown as { location: unknown }).location = { search: '' };
const { SoftShaders } = await import('../src/fps/softShaders'); const { HandsScene } = await import('../src/fps/handsScene');
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) bad++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };
// a stand-in for three's renderer: a program per material, ready when `ready` says so; asking an unready one is a stop
const world = new THREE.Scene(), done = new Set<object>(); let stops = 0, drawn: THREE.Object3D[] = [];
type P = { isReady(): boolean; getUniforms(): object }; const progs: P[] = [], of = new Map<object, P>();
const r = { getContext: () => ({ getExtension: () => ({}) }), info: { programs: progs, render: { frame: 0 } },
  renderBufferDirect(_c: unknown, _s: unknown, _g: unknown, m: object, o: THREE.Object3D) { let p = of.get(m); if (!p) { const q: P = { isReady: () => done.has(m), getUniforms() { if (!done.has(m)) { stops++; done.add(m); } return {}; } }; of.set(m, q); r.info.programs.push(q); p = q; } p.getUniforms(); drawn.push(o); } };
const soft = new SoftShaders(r as unknown as THREE.WebGLRenderer, world), draw = (o: THREE.Object3D, m: object, s: THREE.Object3D | null = world) => { drawn = []; r.info.render.frame++; r.renderBufferDirect(null, s, null, m, o); return drawn.length === 1; };
const a = new THREE.Mesh(), ma = {}, mb = {}, mc = {}, md = {}, me = {};
ok(!draw(a, ma) && stops === 0, 'a new thing is left out while its shader is made, and nothing waits'); ok(!draw(a, ma) && stops === 0, 'still not ready, still left out');
done.add(ma); ok(draw(a, ma) && stops === 0, 'ready: drawn'); ok(draw(a, mb) && stops === 1, 'what was on screen before is never left out'); stops = 0;
const pool = new THREE.InstancedMesh(new THREE.BufferGeometry(), undefined, 4); pool.count = 0; done.add(mc); draw(pool, mc); pool.count = 2; ok(!draw(pool, md) && stops === 0, 'a pool that was empty so far may still wait');
ok(!draw(new THREE.Mesh(), me, null) && stops === 0, 'shadows wait too'); soft.hard = true; ok(draw(new THREE.Mesh(), me, null) && stops === 1, 'but not in a picture that is kept'); soft.hard = false; stops = 0;
ok(draw(new THREE.Mesh(), {}, new THREE.Mesh()) && stops === 1, 'passes over the whole screen are never left out');
// hands
const cam = new THREE.PerspectiveCamera(), sun = new THREE.DirectionalLight(), torch = new THREE.PointLight(), house = new THREE.Mesh(), shell = new THREE.Mesh(), gun = new THREE.Mesh(); sun.layers.enableAll(); shell.layers.set(1); gun.layers.set(1); cam.add(gun); world.add(cam, sun, torch, house, shell); world.fog = new THREE.Fog(0xffffff);
const h = new HandsScene(world, cam), sm = { autoUpdate: true, needsUpdate: true }; let during = ''; h.render({ shadowMap: sm } as unknown as THREE.WebGLRenderer, () => { during = `${h.children.length} ${cam.layers.mask} ${sm.autoUpdate} ${sm.needsUpdate} ${h.fog === world.fog}`; });
ok(during === '3 2 false false true', `camera, sun and the hand's own shells, no torch, no house, shadows stand still (${during})`); ok(cam.parent === world && shell.parent === world && world.children.length === 5, 'nothing was moved'); ok(cam.layers.mask === 1 && sm.autoUpdate && sm.needsUpdate, 'everything is put back');
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);

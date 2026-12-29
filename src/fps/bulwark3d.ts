// The Bulwark Battle Tank in first person: ten looks, one per upgrade step (public/assets/glb/bulwark_0..9.glb), the same model and paint as its
// map pictures. Made by art_src/glb_bulwark (our own Blender scripts). The hull stands and drives, the turret aims, the gun slides back on a shot
// and the roof gunner (Hunter Killer's last step) looks around on his own.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../assetUrl';
import { solidScene } from './glbModels';
import { SIZE } from './military';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), files = new Map<number, Promise<THREE.Group>>();
/** Metres the hull is long in the file; drawn as long as the tank always was at that stage (SIZE.tank). */
const HULL = 7.1;
export interface BulwarkRig { turret: THREE.Object3D; gun: THREE.Object3D; mg: THREE.Object3D | null; muzzle: THREE.Object3D; gunX: number; /** where the hull looks (sim angle) */ yaw: number | null; x: number; y: number }

/** Look 0..9 (paths.ts artLook). FRONT = +X, base on y = 0. */
export async function bulwark(look: number): Promise<THREE.Group> {
  const load = () => solidScene('bulwark_' + look) ?? loader.loadAsync(assetUrl(`assets/glb/bulwark_${look}.glb`)).then((g): THREE.Group => {
    g.scene.traverse((o: THREE.Object3D) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const q = m.material as THREE.MeshStandardMaterial; q.envMapIntensity = 0.85; if (q.map) q.map.anisotropy = 4; });
    return g.scene;
  });
  const p: Promise<THREE.Group> = files.get(look) ?? load();
  if (!files.has(look)) { files.set(look, p); p.catch(() => files.delete(look)); } // a failed download is asked for again next time
  const g = new THREE.Group(), src = (await p).clone(true), step = look ? ((look - 1) % 3) + 1 : 0;
  src.scale.setScalar([SIZE.tank[0], (SIZE.tank[0] + SIZE.tank[1]) / 2, SIZE.tank[1], SIZE.tank[2] * 0.96][step] / HULL); g.add(src);
  const at = (n: string) => src.getObjectByName(n) ?? null, gun = at('gun')!;
  g.userData.rig = { turret: at('turret')!, gun, mg: at('mg'), muzzle: at('muzzle')!, gunX: gun.position.x, yaw: null, x: 0, y: 0 } satisfies BulwarkRig;
  g.userData.turret = at('turret'); if (at('mg')) g.userData.gunner = at('mg');
  g.userData.kind = 'tank'; g.userData.textured = true; return g;
}

/** One frame: turn the turret to `aim`, let the hull follow where it drives (or when the turret looks far over its shoulder), slide the gun. */
export function driveBulwark(root: THREE.Object3D, rig: BulwarkRig, s: { x: number; y: number; aim: number; recoil: number; engaged: boolean; moving: boolean }, dt: number, time: number) {
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), first = rig.yaw == null, dx = s.x - rig.x, dy = s.y - rig.y;
  if (first) rig.yaw = s.aim; const d = Math.hypot(dx, dy); let want: number | null = null, rate = 1.1;
  if (!first && d > 0.01 && s.moving) { want = Math.atan2(dy, dx); rate = 3.2; } else if (Math.abs(wrap(s.aim - rig.yaw!)) > 1.9) want = s.aim;
  rig.x = s.x; rig.y = s.y;
  if (want != null) { const off = wrap(want - rig.yaw!); rig.yaw = rig.yaw! + Math.sign(off) * Math.min(Math.abs(off), rate * dt); }
  const k = Math.min(1, Math.max(0, s.recoil)); root.rotation.set(0, -rig.yaw!, 0);
  rig.turret.rotation.y = -wrap(s.aim - rig.yaw!); rig.gun.position.x = rig.gunX - 0.34 * k * k;
  if (rig.mg) rig.mg.rotation.y += ((s.engaged ? 0 : Math.sin(time * 0.55) * 0.9) - rig.mg.rotation.y) * Math.min(1, dt * 3);
}

// The Tidebreaker Destroyer in first person: ten looks, one per upgrade step (public/assets/glb/tidebreaker_0..9.glb), the same model and paint as its
// map pictures. Made by art_src/glb_tidebreaker (our own Blender scripts). The hull lies in the swell and comes about slowly, the gun turrets follow the
// target, the radar turns, and its missiles rise from 'muzzle' (the cells on the aft deck, or the nuke's silo).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../assetUrl';
import { solidScene } from './glbModels';
import type { BulwarkRig } from './bulwark3d';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), files = new Map<number, Promise<THREE.Group>>();
/** Drawn a little larger with every step, 14 to 16 m from bow to stern (15.6 m in the file). */
const SCALE = [0.9, 0.94, 0.98, 1.03];

/** Look 0..9 (paths.ts artLook). Bow = +X, the waterline on y = 0. */
export async function tidebreaker(look: number): Promise<THREE.Group> {
  const load = () => solidScene('tidebreaker_' + look) ?? loader.loadAsync(assetUrl(`assets/glb/tidebreaker_${look}.glb`)).then((g): THREE.Group => {
    g.scene.traverse((o: THREE.Object3D) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const q = m.material as THREE.MeshStandardMaterial; q.envMapIntensity = 0.85; if (q.map) q.map.anisotropy = 4; });
    return g.scene;
  });
  const p: Promise<THREE.Group> = files.get(look) ?? load();
  if (!files.has(look)) { files.set(look, p); p.catch(() => files.delete(look)); } // a failed download is asked for again next time
  const g = new THREE.Group(), src = (await p).clone(true); src.scale.setScalar(SCALE[look ? ((look - 1) % 3) + 1 : 0]); g.add(src);
  const at = (n: string) => src.getObjectByName(n) ?? null, gun = at('gun')!;
  g.userData.rig = { turret: at('turret')!, gun, mg: at('mg'), muzzle: at('muzzle')!, gunX: gun.position.x, yaw: null, x: 0, y: 0 } satisfies BulwarkRig;
  g.userData.radar = look >= 7; g.userData.kind = 'destroyer'; g.userData.textured = true; return g;
}

/** One frame: the hull rolls and comes about when its guns look far over the rail, the turrets keep on the target, the barrels slide back on a shot. */
export function driveTidebreaker(root: THREE.Object3D, rig: BulwarkRig, radar: boolean, s: { aim: number; recoil: number }, dt: number, time: number) {
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); rig.yaw ??= s.aim;
  const off = wrap(s.aim - rig.yaw); if (Math.abs(off) > 1.7) rig.yaw += Math.sign(off) * Math.min(Math.abs(off), 0.45 * dt);
  root.rotation.set(Math.sin(time * 0.8) * 0.022, -rig.yaw, Math.sin(time * 0.55 + 1) * 0.012, 'YXZ');
  const turn = -wrap(s.aim - rig.yaw), k = Math.min(1, Math.max(0, s.recoil)); rig.turret.rotation.y = turn; rig.gun.position.x = rig.gunX - 0.3 * k * k;
  if (rig.mg) rig.mg.rotation.y = radar ? time * 1.3 : turn;
}

// t212: the gun turning on the service record screen, with the paint and sight you're looking at. Its own small renderer, gone when the screen closes.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { fpGun, type FpGunKind, type GunLook } from './fpGuns';

export function gunPreview(cv: HTMLCanvasElement): { show(l: GunLook, kind?: FpGunKind): void; dispose(): void } | null {
  let r: THREE.WebGLRenderer; try { r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true }); } catch { return null; }
  r.debug.checkShaderErrors = import.meta.env.DEV || new URLSearchParams(location.search).has('shaderlog'); // GMMG-49
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 2, 0.05, 10), pm = new THREE.PMREMGenerator(r), env = pm.fromScene(new RoomEnvironment(), 0.03); s.environment = env.texture; s.environmentIntensity = 1.15; pm.dispose();
  const key = new THREE.DirectionalLight(0xfff0d8, 4.2), rim = new THREE.DirectionalLight(0x9fd8ff, 3); key.position.set(-1.4, 1.6, 1.2); rim.position.set(1.6, 0.8, -1.6); s.add(key, rim);
  const turn = new THREE.Group(); s.add(turn); let raf = 0, t = 0, last = performance.now(), W = 0, H = 0;
  const drop = () => { for (const g of [...turn.children]) { g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); turn.remove(g); } };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame); t += Math.min(0.1, (now - last) / 1000); last = now; const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    if (w !== W || h !== H) { W = w; H = h; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); cam.position.set(0, 0.05, Math.max(1.16, 1.95 / cam.aspect)); cam.lookAt(0, 0, 0); }
    turn.rotation.set(0.1 + Math.sin(t * 0.6) * 0.05, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.35 : Math.sin(t * 0.45) * 0.75, 0); r.render(s, cam);
  };
  raf = requestAnimationFrame(frame);
  return {
    show(l, kind = 'carbine') { drop(); const g = fpGun(kind, l, true).group; for (const o of [...g.children]) if (o.userData.glove) g.remove(o); for (const n of ['glove', 'cloth', 'pad']) { const o = g.getObjectByName('fpgun_' + n); if (o) o.visible = false; } const holder = new THREE.Group(); g.position.set(0, 0.02, 0.1); holder.add(g); holder.rotation.y = Math.PI / 2; turn.add(holder); },
    dispose() { cancelAnimationFrame(raf); drop(); env.dispose(); r.dispose(); r.forceContextLoss(); },
  };
}

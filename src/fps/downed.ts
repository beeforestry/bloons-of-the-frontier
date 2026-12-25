// t197: what a fallen squadmate looks like in first person (a body on the ground under a rose light, a sign with the
// distance and the revive progress) and the bar you get while you watch the team from the ground.
import * as THREE from 'three';
import type { Overrun, OvPlayer } from '../overrun/Overrun';
import { ovUnit } from '../overrun/data';
import { callOf } from '../net/names';

const ROSE = 0xff5a78;
const nameOf = (p: OvPlayer) => (p.bot ? `${ovUnit(p.cls).name} (AI)` : callOf(p.pid));
interface Mark { root: THREE.Group; ring: THREE.Mesh; beam: THREE.Mesh; label: THREE.Sprite; cv: HTMLCanvasElement; tex: THREE.CanvasTexture; sig: string }

export class DownedMarks {
  private marks = new Map<number, Mark>();
  constructor(private scene: THREE.Scene, private S: number, private h: (x: number, y: number) => number) {}
  private make(): Mark {
    const root = new THREE.Group(), glow = (o: number, side: THREE.Side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color: ROSE, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.5, 14, 16, 1, true), glow(0.2)); beam.position.y = 7;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.42, 48), glow(0.75, THREE.DoubleSide)); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12;
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false })); label.position.y = 2.1; label.renderOrder = 5;
    root.add(beam, ring, label); this.scene.add(root);
    return { root, ring, beam, label, cv, tex, sig: '' };
  }
  sync(ov: Overrun, cam: THREE.Vector3) {
    const t = performance.now() / 1000, live = new Set<number>();
    for (const p of ov.downed()) {
      live.add(p.pid); let m = this.marks.get(p.pid); if (!m) { m = this.make(); this.marks.set(p.pid, m); }
      const x = p.bodyX * this.S, z = p.bodyY * this.S; m.root.position.set(x, this.h(p.bodyX, p.bodyY), z);
      const d = Math.hypot(cam.x - x, cam.z - z), busy = p.reviver >= 0, sig = `${nameOf(p)}|${Math.round(d)}|${busy ? Math.round(p.reviveK * 25) : -1}`;
      m.ring.scale.setScalar(1 + 0.06 * Math.sin(t * 4)); (m.beam.material as THREE.MeshBasicMaterial).opacity = 0.16 + 0.07 * Math.sin(t * 3);
      m.beam.visible = d > 2.5; m.label.visible = d > 4; const s = Math.max(1, Math.min(4.5, d / 9)); m.label.scale.set(2.2 * s, 0.69 * s, 1); m.label.position.y = 1.6 + 0.45 * s;
      if (sig === m.sig) continue; m.sig = sig;
      const c = m.cv.getContext('2d')!; c.clearRect(0, 0, 512, 160);
      c.fillStyle = 'rgba(28,8,14,0.82)'; c.beginPath(); c.roundRect?.(4, 4, 504, 152, 24); c.fill(); c.strokeStyle = '#ff5a78'; c.lineWidth = 5; c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = 'bold 44px sans-serif'; c.fillText(nameOf(p), 256, 50, 480);
      if (busy) { c.fillStyle = '#4a1a26'; c.fillRect(56, 96, 400, 30); c.fillStyle = '#9ff7b0'; c.fillRect(56, 96, 400 * p.reviveK, 30); }
      else { c.fillStyle = '#ff9db0'; c.font = 'bold 38px sans-serif'; c.fillText(`DOWN · ${Math.round(d)} m`, 256, 110); }
      m.tex.needsUpdate = true;
    }
    for (const [k, m] of this.marks) if (!live.has(k)) { this.scene.remove(m.root); m.root.traverse((o) => { const q = o as THREE.Mesh; q.geometry?.dispose?.(); (q.material as THREE.Material | undefined)?.dispose?.(); }); m.tex.dispose(); this.marks.delete(k); }
  }
  get count() { return this.marks.size; }
}

/** The bar under the picture while you're down: who you're watching, who is coming for you, and the way to switch. */
export class SpecBar {
  readonly el: HTMLElement; private sig = '';
  constructor(root: HTMLElement, onStep: (d: number) => void) {
    this.el = document.createElement('div'); this.el.className = 'ps-spec'; this.el.hidden = true;
    this.el.innerHTML = '<button type="button" data-d="-1" aria-label="Watch the previous ally">‹</button><div class="mid"><b></b><span></span><i hidden><s></s></i><small></small></div><button type="button" data-d="1" aria-label="Watch the next ally">›</button>';
    this.el.addEventListener('pointerdown', (e) => { e.stopPropagation(); const b = (e.target as HTMLElement).closest<HTMLElement>('[data-d]'); if (b) { e.preventDefault(); onStep(+b.dataset.d!); } });
    root.appendChild(this.el);
  }
  update(ov: Overrun, me: OvPlayer, watch: OvPlayer | null, many: boolean, touch: boolean, pad: boolean) {
    const by = me.reviver >= 0 ? ov.player(me.reviver) : null;
    let near = Infinity; for (const p of ov.survivors()) if (p.unit?.alive) near = Math.min(near, Math.hypot(p.unit.x - me.bodyX, p.unit.y - me.bodyY) * ov.S);
    const say = by ? `${nameOf(by)} is reviving you` : isFinite(near) ? `Closest ally is ${Math.round(near)} m from you` : 'Waiting for the team';
    const keys = !many ? '' : touch ? 'Tap ‹ › to switch · drag to look' : pad ? 'LB / RB switch · Ⓑ tactical map' : 'A / D or click: switch ally · E: tactical map';
    const hp = watch?.unit ? Math.ceil(watch.unit.health.frac * 100) : 0, sig = `${watch?.pid}|${hp}|${say}|${keys}|${Math.round(me.reviveK * 50)}`; if (sig === this.sig) return; this.sig = sig;
    const q = (s: string) => this.el.querySelector<HTMLElement>(s)!;
    q('b').textContent = `You're down${watch ? ` · watching ${nameOf(watch)} ♥ ${hp}%` : ''}`; q('span').textContent = say;
    q('i').hidden = !by; q('s').style.width = `${Math.round(me.reviveK * 100)}%`; q('small').textContent = keys; q('small').hidden = !keys;
    this.el.querySelectorAll<HTMLElement>('button').forEach((b) => { b.hidden = !many; });
  }
}

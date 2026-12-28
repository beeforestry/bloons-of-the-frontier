// t224: the gear station. Walk up, press F (Ⓨ / the USE button) and change character on the spot. The rules live in
// Overrun.changeClass; here are the menu in first person and the locker itself, with a hologram of who you can become.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assetUrl } from '../assetUrl';
import type { OvUnit } from '../overrun/data';
import { fpPerk } from './perks';

export interface GearHost {
  choices(): OvUnit[]; current(): string;
  /** '' = the menu can be open now, else why not */ why(): string;
  /** change; '' = ok (a guest hears it from the host), else the refusal */ pick(id: string): string;
  say(html: string, ok: boolean): void; touch: boolean;
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export class GearMenu {
  readonly el: HTMLElement; open = false; sel = 0; private sig = '';
  constructor(parent: HTMLElement, private h: GearHost) {
    this.el = document.createElement('div'); this.el.className = 'pk-shop gr-menu'; this.el.id = 'gr-menu'; this.el.hidden = true; parent.appendChild(this.el);
    // a tap or click chooses; a sideways swipe on a phone only scrolls the row
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.addEventListener('click', (e) => {
      e.stopPropagation(); const b = (e.target as HTMLElement).closest<HTMLElement>('[data-gear]');
      if (b) { this.sel = +b.dataset.i!; this.confirm(); } else if ((e.target as HTMLElement).closest('.pk-close')) this.toggle(false);
    });
  }
  toggle(on = !this.open) {
    if (on) { const why = this.h.why(); if (why) { this.h.say(`🧰 ${esc(why)}`, false); return; } this.sel = Math.max(0, this.h.choices().findIndex((u) => u.id === this.h.current())); }
    this.open = on; this.el.hidden = !on; this.sig = ''; if (on) { if (document.pointerLockElement) void document.exitPointerLock(); this.render(); }
  }
  move(d: number) { const n = this.h.choices().length; this.sel = (this.sel + d + n) % n; this.render(); }
  select(i: number) { if (i >= 0 && i < this.h.choices().length) { this.sel = i; this.confirm(); } }
  confirm() {
    const u = this.h.choices()[this.sel]; if (!u) return; if (u.id === this.h.current()) { this.toggle(false); return; }
    const why = this.h.pick(u.id); if (why) { this.h.say(esc(why), false); return; }
    this.h.say(`🧰 <b>${esc(u.name)}</b> — ${esc(u.role)}`, true); this.toggle(false);
  }
  /** every frame while open: shut when you walk off or fall */
  update() { if (!this.open) return; if (this.h.why()) this.toggle(false); else this.render(); }
  private render() {
    const cur = this.h.current(), list = this.h.choices(), sig = `${this.sel}|${cur}`; if (sig === this.sig) return; this.sig = sig;
    this.el.innerHTML = `<div class="pk-hd"><b>🧰 Change character</b><small>${this.h.touch ? 'tap one' : `<span class="kb"><kbd>1</kbd>-<kbd>${list.length}</kbd> / click: change · <kbd>F</kbd> close</span><span class="pd"><kbd>◀ ▶</kbd> pick · <kbd>Ⓐ</kbd> change · <kbd>Ⓑ</kbd> close</span>`} · you keep your ★, towers and bought perks</small><button class="pk-close" aria-label="Close">‹ Back</button></div>
      <div class="pk-row">${list.map((u, i) => `<button data-gear="${u.id}" data-i="${i}" class="${i === this.sel ? 'sel ' : ''}${u.id === cur ? 'own' : ''}" style="--c:#5fd0ff"><i>${i + 1}</i><img src="${assetUrl(u.portrait)}" alt=""><b>${esc(u.name)}</b><small>${esc(u.role)} · ❤ ${u.hp}${u.shield ? ` · 🛡 ${u.shield}` : ''}</small><em>${u.id === cur ? 'YOU' : (u.perks ?? []).map((k) => fpPerk(k)?.icon ?? '').join(' ') || '⚔'}</em></button>`).join('')}</div>`;
  }
  dispose() { this.el.remove(); }
}

/** The locker: steel cabinet with two open doors and lit shelves; a slowly changing hologram of the characters over it. */
export function gearLocker(units: OvUnit[], color: number): THREE.Group {
  const root = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x5d7182, metalness: 0.2, roughness: 0.6 }), kitMat = new THREE.MeshStandardMaterial({ color: 0x7c8560, roughness: 0.85, emissive: 0x7c8560, emissiveIntensity: 0.28 }), dark = new THREE.MeshStandardMaterial({ color: 0x2f3b45, roughness: 0.9, emissive: 0x2f4c5c, emissiveIntensity: 0.35 }), light = new THREE.MeshBasicMaterial({ color });
  type Box = [w: number, h: number, d: number, x: number, y: number, z: number, ry?: number];
  const add = (parts: Box[], m: THREE.Material) => { const geo = mergeGeometries(parts.map(([w, h, d, x, y, z, ry]) => new THREE.BoxGeometry(w, h, d).rotateY(ry ?? 0).translate(x, y, z)))!; const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = m !== light; root.add(o); };
  const W = 1.7, H = 1.95, D = 0.6;
  add([[W, 0.12, D, 0, 0.06, 0], [W, 0.08, D, 0, H, 0], [0.06, H, D, -W / 2, H / 2, 0], [0.06, H, D, W / 2, H / 2, 0], [0.05, H - 0.1, D - 0.06, 0, H / 2, -0.02], [0.82, H - 0.12, 0.04, -W / 2 - 0.3, H / 2, D / 2 + 0.27, 0.95 + Math.PI / 2 - 1.15], [0.82, H - 0.12, 0.04, W / 2 + 0.3, H / 2, D / 2 + 0.27, -(0.95 + Math.PI / 2 - 1.15)]], steel);
  // back wall, a helmet shelf, vests and long guns on their hooks
  const kit: Box[] = [], inside: Box[] = [[W - 0.08, H - 0.1, 0.03, 0, H / 2, -D / 2 + 0.03], [W - 0.1, 0.03, D - 0.1, 0, 1.5, 0]];
  for (const x of [-0.42, 0.42]) { kit.push([0.4, 0.52, 0.2, x, 1.05, -0.08], [0.12, 0.2, 0.16, x - 0.2, 1.24, -0.08], [0.12, 0.2, 0.16, x + 0.2, 1.24, -0.08], [0.27, 0.22, 0.28, x, 1.64, 0]); inside.push([0.05, 0.85, 0.07, x + 0.3, 0.6, 0.1], [0.09, 0.2, 0.09, x + 0.3, 0.42, 0.1], [0.16, 0.12, 0.3, x - 0.12, 0.2, 0.04], [0.16, 0.12, 0.3, x + 0.08, 0.2, 0.04]); }
  add(inside, dark); add(kit, kitMat);
  add([[W - 0.12, 0.025, 0.03, 0, H - 0.07, D / 2 - 0.05], [W - 0.12, 0.02, 0.03, 0, 1.475, D / 2 - 0.05], [W + 0.04, 0.03, 0.03, 0, 0.13, D / 2 + 0.01], [0.42, 0.035, 0.42, 0, H + 0.06, 0]], light);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.18, 1.15, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); beam.position.y = H + 0.65; root.add(beam);
  const load = new THREE.TextureLoader(), mats = units.map((u) => { const t = load.load(assetUrl(u.portrait)); t.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({ map: t, color: 0xbfeaff, transparent: true, depthWrite: false, opacity: 0 }); });
  const holo = new THREE.Sprite(mats[0]); holo.scale.set(1.05, 1.05, 1); holo.position.y = H + 0.75; root.add(holo);
  root.userData.tick = (t: number) => { const T = 2.6, i = Math.floor(t / T) % mats.length, k = (t / T) % 1; holo.material = mats[i]; mats[i].opacity = 0.88 * Math.min(1, k * 6, (1 - k) * 6) * (0.93 + 0.07 * Math.sin(t * 31)); holo.position.y = H + 0.75 + Math.sin(t * 1.6) * 0.03; };
  return root;
}

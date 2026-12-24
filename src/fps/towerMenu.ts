// t193: upgrade and sell your survival towers from first person. Look at one of your own towers from close by and a small
// panel shows its next tier (or the two permanent branches of the last one) and what it sells for.
// Keys: U upgrade (branch 1), I branch 2, X twice sells. Pad: Y, D-pad up, D-pad down twice. Phone: tap the buttons.
import type * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Tower } from '../entities/Tower';
import { branchTier } from '../data/specs';

export interface TowerMenuOv {
  me: { pid: number; role: string; points: number; unit: { x: number; y: number; alive: boolean } | null } | null;
  phase: string;
  towerUpCost(t: Tower): number;
  towerSell(t: Tower): number;
  actLocal?: (a: string, d: Record<string, unknown>) => string;
  /** t218 tower defense: prices in credits ("¢120") instead of ★. */
  cur?: string;
}
/** How close you must stand (m, edge of the tower); the host allows a little more. */
export const TOWER_REACH_M = 8;
const SURE_S = 2.5; // the second sell press must come within this long

export class TowerMenu {
  focus: Tower | null = null;
  /** t218: the tower you are playing as: its upgrades stay at hand when you look at no other tower (it can't sell itself). */
  self: Tower | null = null;
  private money(n: number) { return this.ov.cur ? this.ov.cur + n.toLocaleString() : `${n.toLocaleString()} ★`; }
  private el: HTMLDivElement; private sig = ''; private sure = 0;
  constructor(private host: { g: Game; S: number; root: HTMLElement; h: (x: number, y: number) => number }, private ov: TowerMenuOv) {
    this.el = document.createElement('div'); this.el.className = 'ps-tower'; this.el.hidden = true; host.root.append(this.el);
    // act on press: the panel re-renders when your points change, which would eat a click between press and release
    this.el.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (!b) return;
      e.stopPropagation(); e.preventDefault(); if (b.dataset.a === 'sell') this.sell(); else this.upgrade(+b.dataset.a!);
    });
  }
  /** Own tower under the crosshair and in reach (static walls in between hide it). */
  private pick(ray: THREE.Ray, wallDist?: number): Tower | null {
    const me = this.ov.me, u = me?.unit; if (!me || me.role !== 'survivor' || !u?.alive || this.ov.phase !== 'live') return null;
    const { S, g, h } = this.host, o = ray.origin, d = ray.direction, hz = Math.hypot(d.x, d.z); if (hz < 0.05) return null;
    let best: Tower | null = null, bd = Infinity;
    for (const t of g.towers) {
      if (!t.alive || t.disabled || t.owner !== me.pid || t === this.self) continue;
      const r = Math.max(0.7, g.towerRadius(t.data.id) * S), dx = t.x * S - o.x, dz = t.y * S - o.z;
      if (Math.hypot(t.x - u.x, t.y - u.y) * S - r > TOWER_REACH_M) continue;
      const along = (dx * d.x + dz * d.z) / hz; if (along <= 0 || along >= bd) continue;
      if (Math.abs(dx * d.z - dz * d.x) / hz > r + 0.35) continue;
      const y = o.y + (d.y / hz) * along - h(t.x, t.y); if (y < -0.8 || y > 3.6) continue;
      if (wallDist != null && wallDist < along / hz - r - 1) continue;
      best = t; bd = along;
    }
    return best;
  }
  update(ray: THREE.Ray, dt: number, on: boolean, wallDist?: number) {
    const t = on ? this.pick(ray, wallDist) ?? (this.self?.alive && !this.self.disabled ? this.self : null) : null;
    if (t !== this.focus) { this.focus = t; this.sure = 0; }
    this.sure = Math.max(0, this.sure - dt); this.el.hidden = !t; if (!t) return; const own = t === this.self; this.el.classList.toggle('self', own);
    const pts = this.ov.me!.points, cost = this.ov.towerUpCost(t), can = pts >= cost, hp = Math.round((t.health.hp / Math.max(1, t.health.max)) * 100);
    const sig = [t.uid, t.tier, t.branch, can, cost, hp, this.sure > 0].join('|'); if (sig === this.sig) return; this.sig = sig;
    const row = (a: string, k: string, pad: string, name: string, sub: string, price: string, cls = '') =>
      `<button data-a="${a}" class="${cls}"><kbd>${k}</kbd><kbd class="pad">${pad}</kbd><span><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><em>${price}</em></button>`;
    const n = t.nextTier, price = this.money(cost), poor = can ? '' : 'poor';
    const up = !n || !isFinite(cost) ? '<div class="max">Fully upgraded</div>'
      : t.branchPick ? [0, 1].map((b) => { const x = branchTier(t.data, b); return row(String(b), b ? 'I' : 'U', b ? '✚▲' : 'Ⓨ', x.name, x.blurb ?? '', price, poor); }).join('')
        : row('0', 'U', 'Ⓨ', n.name, n.blurb ?? '', price, poor);
    this.el.innerHTML = `<div class="hd"><b>${esc(t.t.name)}</b><small>Tier ${t.tier + 1}/${t.data.tiers.length} · ${hp}% HP</small></div>${up}${own ? '' : row('sell', 'X', '✚▼', this.sure > 0 ? 'Press again to sell' : 'Sell', '', `+${this.money(this.ov.towerSell(t))}`, this.sure > 0 ? 'sell sure' : 'sell')}`;
  }
  /** Each returns true when a tower was in focus (the key / button is used up). */
  upgrade(branch = 0): boolean {
    const t = this.focus; if (!t || (branch === 1 && !t.branchPick)) return false;
    if (t.nextTier) this.send('upgrade', { uid: t.uid, b: branch }); return true;
  }
  sell(): boolean {
    const t = this.focus; if (!t || t === this.self) return false;
    if (this.sure <= 0) { this.sure = SURE_S; return true; }
    this.sure = 0; this.send('sell', { uid: t.uid }); return true;
  }
  private send(a: string, d: Record<string, unknown>) {
    const why = this.ov.actLocal?.(a, d) ?? 'no match'; this.sig = '';
    if (why) { this.host.g.toast(why, '#ff8a7a'); this.host.g.sfx('error'); }
  }
  dispose() { this.el.remove(); }
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

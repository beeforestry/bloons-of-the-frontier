// t193: upgrade and sell your survival towers from first person. Look at one of your own towers from close by.
// t232: that only shows a small button; it opens the panel with the next step of each of its three paths
// and what it sells for, and the panel closes again with its X.
// Keys: U or O opens; then U / I / K the three paths, X twice sells, O closes. Pad: Y opens; then Y / D-pad up / D-pad right, D-pad down twice sells, B closes.
import type * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Tower } from '../entities/Tower';
import { upKey, upLabel } from '../data/paths';
import { pathRows, dots } from '../ui/upgradePanel';

export interface TowerMenuOv {
  me: { pid: number; role: string; points: number; unit: { x: number; y: number; alive: boolean } | null } | null;
  phase: string;
  /** Price of the next step on path `p` (none = the cheapest that's open); Infinity = shut. */
  towerUpCost(t: Tower, p?: number | null): number;
  towerSell(t: Tower): number;
  actLocal?: (a: string, d: Record<string, unknown>) => string;
  /** t218 tower defense: prices in credits ("¢120") instead of ★. */
  cur?: string;
}
/** How close you must stand (m, edge of the tower); the host allows a little more. */
export const TOWER_REACH_M = 8;
const SURE_S = 2.5; // the second sell press must come within this long
const KEEP_S = 3; // looking away from an open panel for less than this keeps it open

export class TowerMenu {
  focus: Tower | null = null;
  /** t218: the tower you are playing as: its upgrades stay at hand when you look at no other tower (it can't sell itself). */
  self: Tower | null = null;
  private money(n: number) { return this.ov.cur ? this.ov.cur + n.toLocaleString() : `${n.toLocaleString()} ★`; }
  private el: HTMLDivElement; private sig = ''; private sure = 0;
  private openFor: Tower | null = null; private away = 0;
  /** t232: is the full panel showing (else just the button)? */
  get open() { return !!this.focus && this.openFor === this.focus; }
  /** Opens or closes the panel of the tower in focus; true when that did something. */
  toggle(on = !this.open): boolean { if (!this.focus || on === this.open) return false; this.openFor = on ? this.focus : null; this.sure = 0; this.sig = ''; return true; }
  constructor(private host: { g: Game; S: number; root: HTMLElement; h: (x: number, y: number) => number }, private ov: TowerMenuOv) {
    this.el = document.createElement('div'); this.el.className = 'ps-tower'; this.el.hidden = true; host.root.append(this.el);
    // act on press: the panel re-renders when your points change, which would eat a click between press and release
    this.el.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (!b) return;
      e.stopPropagation(); e.preventDefault(); if (b.dataset.a === 'open' || b.dataset.a === 'close') this.toggle(b.dataset.a === 'open'); else if (b.dataset.a === 'sell') this.sell(); else this.upgrade(+b.dataset.a!);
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
    if (t && t !== this.openFor) this.openFor = null; this.away = t ? 0 : this.away + dt; if (this.away > KEEP_S) this.openFor = null;
    this.sure = Math.max(0, this.sure - dt); this.el.hidden = !t; if (!t) return; const own = t === this.self; this.el.classList.toggle('self', own); this.el.classList.toggle('shut', !this.open);
    const pts = this.ov.me!.points, costs = [0, 1, 2].map((p) => this.ov.towerUpCost(t, p)), cost = Math.min(...costs), can = pts >= cost, hp = Math.round((t.health.hp / Math.max(1, t.health.max)) * 100);
    const sig = [t.uid, upKey(t.up), t.fused, costs.map((c) => `${c}${pts >= c}`).join(), hp, this.sure > 0, this.open].join('|'); if (sig === this.sig) return; this.sig = sig;
    const row = (a: string, k: string, pad: string, name: string, sub: string, price: string, cls = '') =>
      `<button data-a="${a}" class="${cls}"><kbd>${k}</kbd><kbd class="pad">${pad}</kbd><span><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><em>${price}</em></button>`;
    if (!this.open) { this.el.innerHTML = `<button data-a="open"><kbd>U</kbd><kbd class="pad">Ⓨ</kbd><b>⬆ ${esc(t.t.name)}</b><em class="${can ? '' : 'no'}">${isFinite(cost) ? this.money(cost) : 'MAX'}</em></button>`; return; }
    const up = pathRows(t.data.id, t.up).map(({ p, path, n, of, step, why, done }) => step
      ? row(String(p), 'UIK'[p], ['Ⓨ', '✚▲', '✚▶'][p], step.name, step.blurb, `${this.money(costs[p])}<i style="color:${path.color}">${dots(n, of)}</i>`, pts >= costs[p] ? '' : 'poor')
      : `<div class="max${done ? '' : ' no'}"><span><b>${path.icon} ${esc(done ? path.steps[2].name : path.name)}</b><small>${esc(why)}</small></span><i style="color:${path.color}">${dots(n, of)}</i></div>`).join('') || '<div class="max">Fully upgraded</div>';
    this.el.innerHTML = `<div class="hd"><b>${esc(t.t.name)}</b><small>${upLabel(t.data.id, t.up)} · ${hp}% HP</small><button data-a="close" aria-label="Close"><kbd>O</kbd><kbd class="pad">Ⓑ</kbd>‹ Back</button></div>${up}${own ? '' : row('sell', 'X', '✚▼', this.sure > 0 ? 'Press again to sell' : 'Sell', '', `+${this.money(this.ov.towerSell(t))}`, this.sure > 0 ? 'sell sure' : 'sell')}`;
  }
  /** Each returns true when a tower was in focus (the key / button is used up). */
  upgrade(path = 0): boolean {
    const t = this.focus; if (t && !this.open) return path === 0 && this.toggle(true); // t232: the first press opens the panel
    if (!t) return false;
    if (t.canUp(path)) this.send('upgrade', { uid: t.uid, b: path });
    else { const r = pathRows(t.data.id, t.up).find((x) => x.p === path); if (r?.why) this.host.g.toast(`${r.path.name}: ${r.why}`, '#ff8a7a'); }
    return true;
  }
  sell(): boolean {
    const t = this.focus; if (!t || !this.open || t === this.self) return false;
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

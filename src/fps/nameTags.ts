// t234: the name of every other player over their head, whatever they are playing: a soldier, a tower, a monster.
// Teammates show at any distance (faint behind a wall); a survivor in the hive's sight too, but t237: nobody tells
// the survivors which bug is a player.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Overrun } from '../overrun/Overrun';
import type { Unit } from '../entities/Unit';
import type { Enemy } from '../entities/Enemy';
import type { Tower } from '../entities/Tower';
import { PCOLORS } from '../core/players';
import { callOf } from '../net/names';

interface Who { pid: number; o: Unit | Enemy | Tower; foe: boolean; hp: number }
interface Tag { el: HTMLElement; name: HTMLElement; bar: HTMLElement; sig: string; seen: boolean; t: number }
export interface TagWorld { /** top of the body in metres */ top(o: Unit | Enemy | Tower): number; blocked(x: number, y: number, z: number): boolean }

/** Everybody else in the match who is on the field, AI squadmates left out. */
export function playersOnField(g: Game, ov: Overrun | null): Who[] {
  if (g.net === 'solo') return [];
  const out = new Map<number, Who>(), me = g.localPid, bot = (p: number) => !!ov?.player(p)?.bot, hive = ov?.me?.role === 'turned';
  const add = (pid: number, o: Unit | Enemy | Tower, foe: boolean, hp: number) => { if (pid >= 0 && pid !== me && !bot(pid) && o.alive) out.set(pid, { pid, o, foe, hp }); };
  if (ov) for (const p of ov.players) { if (p.unit) add(p.pid, p.unit, hive, p.unit.health.frac); if (p.enemy && hive) add(p.pid, p.enemy, false, p.enemy.hp / Math.max(1, p.enemy.maxHp)); }
  else for (const u of g.units) if (u.possessedBy >= 0 && !u.garrison) add(u.possessedBy, u, g.mode === 'versus', u.health.frac);
  if (!ov) for (const e of g.enemies) if (e.possessedBy >= 0) add(e.possessedBy, e, !e.ally, e.hp / Math.max(1, e.maxHp));
  for (const t of g.towers) if (t.possessedBy >= 0) add(t.possessedBy, t, ov ? hive : g.mode === 'versus', t.health.frac);
  return [...out.values()];
}

export class NameTags {
  private box = document.createElement('div'); private tags = new Map<number, Tag>(); private v = new THREE.Vector3();
  constructor(root: HTMLElement, private S: number, private w: TagWorld) { this.box.className = 'ps-tags'; this.box.setAttribute('aria-hidden', 'true'); root.appendChild(this.box); }
  /** After the camera has settled, so the names do not swim. */
  sync(g: Game, ov: Overrun | null, cam: THREE.PerspectiveCamera, skip: unknown) {
    const live = new Set<number>(), now = performance.now(), W = this.box.clientWidth, H = this.box.clientHeight;
    for (const p of playersOnField(g, ov)) {
      if (p.o === skip) continue; live.add(p.pid);
      let t = this.tags.get(p.pid);
      if (!t) { const el = document.createElement('div'); el.innerHTML = '<b></b><i><s></s></i>'; this.box.appendChild(el); t = { el, name: el.querySelector('b')!, bar: el.querySelector('s')!, sig: '', seen: false, t: 0 }; this.tags.set(p.pid, t); }
      const x = p.o.x * this.S, z = p.o.y * this.S, y = this.w.top(p.o), d = cam.position.distanceTo(this.v.set(x, y, z));
      if (now >= t.t) { t.t = now + 180 + p.pid * 7; t.seen = !this.w.blocked(x, y - 0.3, z); }
      const at = this.v.project(cam), on = at.z < 1 && Math.abs(at.x) < 1.1 && Math.abs(at.y) < 1.1 && (t.seen || !p.foe);
      t.el.style.visibility = on ? 'visible' : 'hidden'; if (!on) continue;
      const k = Math.max(0.72, Math.min(1.15, 1.2 - d / 110)), col = p.foe ? '#ff5a4a' : PCOLORS[p.pid % PCOLORS.length], hp = Math.round(Math.max(0, Math.min(1, p.hp)) * 40) * 2.5, name = callOf(p.pid);
      t.el.style.transform = `translate(${((at.x + 1) / 2 * W).toFixed(1)}px,${((1 - at.y) / 2 * H).toFixed(1)}px) scale(${k.toFixed(2)}) translate(-50%,-100%)`; t.el.style.opacity = t.seen ? '1' : '.5';
      const sig = `${name}|${col}|${hp}`; if (sig === t.sig) continue; t.sig = sig;
      t.name.textContent = name; t.el.style.setProperty('--pc', col); t.bar.style.width = hp + '%'; t.el.dataset.pid = String(p.pid); t.el.classList.toggle('foe', p.foe);
    }
    for (const [pid, t] of this.tags) if (!live.has(pid)) { t.el.remove(); this.tags.delete(pid); }
  }
}

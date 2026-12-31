// =============================================================================
// SURVIVAL PERKS + WEAPON MODS (Overrun timed, Breakwater rounds, night Hive Rounds) and combat feedback.
//  * Six buys (zombies-shooter style), paid in match points:
//      Fast Hands (reload), Hollow Point (+damage, armour-piercing, +crit), Extended Mag, Juggernaut Plate (+HP),
//      Sprint Boost (+speed), and one elemental ammo: Incendiary (burn DoT) OR Cryo (short slow).
//  * Where: between rounds (Hive Rounds breather, Breakwater regroup), at a station / rifle rack, or in timed Overrun
//    whenever no bug is close. Opened with V / gamepad LB / the touch 🧪 button.
//  * A light magazine model for survivors on foot: R / RB / touch ↻ reloads, empty mags reload on their own.
//  * Combat feedback: hitmarker on the reticle (white hit, red crit / kill), floating damage numbers, and a small
//    procedural Web Audio kit (crit, buy, deny, reload, dry click) routed through the game's master gain, so the
//    volume / mute setting applies.
// The sim side (perkFx, perkOnHit, perkStep, perkWhy) is host-authoritative and DOM-free; the rest is first-person UI.
// =============================================================================
import { tapButton } from '../ui/touchLayout';
import type { Overrun, OvPlayer } from '../overrun/Overrun';
import type { Enemy } from '../entities/Enemy';
import type { Unit } from '../entities/Unit';
import type { HitOpts } from '../core/types';
import { GearMenu } from './gear';
import { ovShield } from '../overrun/data';
import { fpArm } from '../data/arms';
import { SURVIVAL_UNITS, UNITS } from '../data/units';

export type PerkId = 'fasthands' | 'hollowpoint' | 'extmag' | 'juggernaut' | 'sprintboost' | 'incendiary' | 'cryo';
export interface FpPerk { id: PerkId; name: string; icon: string; color: string; cost: number; blurb: string; ammo?: true; /** t214: what it does for a swordsman */ knight?: [string, string]; /** t257: ... and for a bow, a musket or darts */ old?: [string, string] }
export const FP_PERKS: FpPerk[] = [
  { id: 'fasthands', name: 'Fast Hands', icon: '✋', color: '#5ad1ff', cost: 450, blurb: 'Reload 45% faster · swing 20% faster', knight: ['Fast Hands', 'Swing 20% faster'], old: ['Fast Hands', 'Draw, load and throw 20% faster'] },
  { id: 'hollowpoint', name: 'Hollow Point', icon: '🎯', color: '#ff6a4a', cost: 800, blurb: '+25% damage · armour-piercing · +10% crit', knight: ['Heavy Blade', '+25% damage to bosses'] },
  { id: 'extmag', name: 'Extended Mag', icon: '🧰', color: '#ffd84a', cost: 400, blurb: '+60% magazine size', knight: ['Reinforced Shield', '+60% shield'], old: ['Piercing Shot', 'Goes through one more bug'] },
  { id: 'juggernaut', name: 'Juggernaut Plate', icon: '🛡', color: '#c9d1dc', cost: 900, blurb: '+50% max health' },
  { id: 'sprintboost', name: 'Sprint Boost', icon: '👟', color: '#6fe05a', cost: 500, blurb: '+20% move speed' },
  { id: 'incendiary', name: 'Incendiary Rounds', icon: '🔥', color: '#ff8a2e', cost: 650, blurb: 'Hits set bugs alight (burn 3 s) · replaces Cryo', ammo: true, knight: ['Burning Blade', 'Cuts set bugs alight (burn 3 s) · replaces Frost'] },
  { id: 'cryo', name: 'Cryo Rounds', icon: '❄', color: '#8fe8ff', cost: 650, blurb: 'Hits chill bugs (−35% speed 2 s) · replaces Incendiary', ammo: true, knight: ['Frost Blade', 'Cuts chill bugs (−35% speed 2 s) · replaces Burning'] },
];
export const fpPerk = (id: string) => FP_PERKS.find((p) => p.id === id);
/** A perk's name and effect for whoever holds it. */
export type PerkHands = 'knight' | 'old' | '';
export const perkText = (p: FpPerk, who: PerkHands): [string, string] => (who && p[who]) || [p.name, p.blurb];
/** t257: how a survival class fights, as the perks see it. */
export const perkHands = (cls: string): PerkHands => { if (ovShield(cls)) return 'knight'; const u = SURVIVAL_UNITS.find((x) => x.id === cls) ?? UNITS.find((x) => x.id === cls); return u && fpArm(u.tiers[0]) ? 'old' : ''; };
export const PERK = {
  reloadK: 0.55, dmg: 1.25, crit: 0.1, mag: 1.6, hp: 1.5, speed: 1.2,
  /** burn: share of max HP per second (min 4), seconds; cryo: slow and seconds */
  burnK: 0.06, burnMin: 4, burnT: 3, chill: 0.35, chillT: 2,
  /** timed Overrun: no bug within this many metres = safe to shop */
  safeM: 15,
  /** Hive Rounds pays for every hit, so its prices are ×this */
  hiveMul: 3,
} as const;

/** What a set of owned perks does to a survivor. */
export function perkFx(owned: readonly string[]) {
  const has = (id: PerkId) => owned.includes(id);
  return {
    reload: has('fasthands') ? PERK.reloadK : 1, mag: has('extmag') ? PERK.mag : 1,
    dmg: has('hollowpoint') ? PERK.dmg : 1, ap: has('hollowpoint'), crit: has('hollowpoint') ? PERK.crit : 0,
    hp: has('juggernaut') ? PERK.hp : 1, speed: has('sprintboost') ? PERK.speed : 1,
    swing: has('fasthands') ? 1.2 : 1, pierce: has('extmag'), shield: has('extmag') ? PERK.mag : 1,
    elem: has('incendiary') ? 'burn' as const : has('cryo') ? 'chill' as const : null,
  };
}
export function perkCost(ov: Overrun, id: string) { const p = fpPerk(id); return p ? p.cost * (ov.hiveRounds ? PERK.hiveMul : 1) : Infinity; }

/** Why `p` can't shop right now ('' = they can). */
export function perkWhy(ov: Overrun, p: OvPlayer): string {
  const u = p.unit;
  if (ov.phase !== 'live') return 'Wait for the match to start';
  if (p.role !== 'survivor' || !u?.alive) return 'Only survivors can buy perks';
  if (u.data.vehicle) return 'Step out of the vehicle first';
  if (ov.hiveRounds) return ov.restT > 0 || ov.round === 0 || ov.stationNear(u) ? '' : 'Perks: between rounds or at a station';
  const r = ov.rounds;
  if (r) return r.exploring || r.wait > 0 || r.near(u) ? '' : 'Perks: between waves or at a rifle rack';
  const near = ov.px(PERK.safeM);
  for (const e of ov.mobs) if (e.alive && Math.hypot(e.x - u.x, e.y - u.y) < near) return `Bugs too close — clear ${PERK.safeM} m to shop`;
  return '';
}
/** Host: buy (or refuse). Mutates the player; the caller re-applies perks. */
export function perkBuy(ov: Overrun, p: OvPlayer, id: string): string {
  const pk = fpPerk(id); if (!pk) return 'Unknown perk';
  const why = perkWhy(ov, p); if (why) return why;
  if (p.fp.includes(pk.id)) return `You already have ${pk.name}`;
  const cost = perkCost(ov, pk.id);
  if (p.points < cost) return `${pk.name} costs ${cost} ★ (you have ${p.points})`;
  p.points -= cost;
  if (pk.ammo) p.fp = p.fp.filter((k) => !fpPerk(k)?.ammo);
  p.fp.push(pk.id);
  return '';
}

// ------------------------------------------------------------------ sim: elemental ammo (host)
const burns = new Map<Enemy, { t: number; dps: number; src: Unit; acc: number }>();
let ticking = false;
/** A survivor's hit landed: light it up / chill it if their ammo says so. */
export function perkOnHit(ov: Overrun, e: Enemy, src: Unit, hit?: HitOpts) {
  if (ticking || !ov.host || hit?.elem) return; // DoT ticks and the game's own elemental hits don't re-apply
  const p = ov.player(src.squad.owner); if (!p?.fp.length) return;
  const el = perkFx(p.fp).elem;
  if (el === 'burn') {
    const b = burns.get(e), dps = Math.max(PERK.burnMin, e.maxHp * PERK.burnK);
    if (b) { b.t = PERK.burnT; b.dps = dps; b.src = src; } else burns.set(e, { t: PERK.burnT, dps, src, acc: 0 });
  } else if (el === 'chill') {
    e.slowAmt = Math.max(e.slowAmt, PERK.chill); e.slowT = Math.max(e.slowT, PERK.chillT); e.lastElem = 'chill';
  }
}
/** Tick burns (4 Hz damage pulses so the numbers read). */
export function perkStep(ov: Overrun, dt: number) {
  for (const [e, b] of burns) {
    if (!e.alive || (b.t -= dt) <= 0) { burns.delete(e); continue; }
    b.acc += dt; if (b.acc < 0.25) continue;
    const amt = b.dps * b.acc; b.acc = 0;
    ticking = true; try { e.takeDamage(ov.g, amt, 'fire', undefined, { src: b.src }); } finally { ticking = false; }
    e.lastElem = 'burn';
    if (Math.random() < 0.35) ov.g.fx({ kind: 'dust', x: e.x, y: e.y - 6, r: 10, color: '#ff8a2e', dur: 0.35 });
  }
}
export const burning = (e: Enemy) => burns.has(e);

// ------------------------------------------------------------------ magazine (first person, local)
/** Base magazine / reload (s) by survivor class or Breakwater rifle. */
const MAGS: Record<string, [number, number]> = { marine: [30, 1.7], odst: [40, 1.5], spartan: [60, 2.2], antitank: [30, 1.9], 'bw:marine': [30, 1.7], 'bw:spartan': [12, 2.0], 'bw:sniper_monkey': [5, 2.4] };
export class Mag {
  private away = false; key = ''; size = 0; left = 0; reloadT = 0; dur = 1.7; reloads = 0; dry = 0;
  get on() { return this.size > 0; }
  /** Point the mag at a weapon ('' = none: vehicles, towers, bugs). Keeps the count while the weapon is the same. */
  set(key: string, owned: readonly string[]) {
    const base = MAGS[key], fx = perkFx(owned);
    if (!base) { if (key || !this.size && !this.away) this.key = key; else this.away = true; this.size = 0; this.reloadT = 0; return; } // t214: sword out, the gun keeps its rounds
    const size = Math.round(base[0] * fx.mag), dur = base[1] * fx.reload;
    if (key !== this.key) { this.key = key; this.left = size; this.reloadT = 0; }
    else if (size > this.size && !this.away) this.left += size - this.size; // Extended Mag tops the current mag up
    this.away = false; this.size = size; this.dur = dur; this.left = Math.min(this.left, size);
  }
  canFire() { return !this.on || (this.left > 0 && this.reloadT <= 0); }
  shot() { if (!this.on) return; this.left = Math.max(0, this.left - 1); if (!this.left) this.reload(); }
  reload(): boolean { if (!this.on || this.reloadT > 0 || this.left >= this.size) return false; this.reloadT = this.dur; this.reloads++; return true; }
  /** returns true on the frame the reload finishes */
  update(dt: number): boolean { if (this.reloadT <= 0) return false; this.reloadT -= dt; if (this.reloadT <= 0) { this.reloadT = 0; this.left = this.size; return true; } return false; }
}

// ------------------------------------------------------------------ audio (procedural, through the game's master bus)
export type AudioBus = () => { ctx: AudioContext; out: AudioNode } | null;
export type PerkCue = 'crit' | 'buy' | 'deny' | 'reload' | 'reloaded' | 'dry' | 'medal' | 'gold' | 'ready' | 'callin' | 'rankup';
export class PerkAudio {
  count: Record<string, number> = {};
  constructor(private bus: AudioBus) {}
  private tone(c: AudioContext, out: AudioNode, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0) {
    const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  private click(c: AudioContext, out: AudioNode, freq: number, vol: number, at = 0) {
    const t = c.currentTime + at, n = Math.floor(c.sampleRate * 0.03), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 3; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(out); s.start(t);
  }
  play(k: PerkCue) {
    this.count[k] = (this.count[k] ?? 0) + 1;
    const b = this.bus(); if (!b) return; const { ctx: c, out } = b;
    try {
      if (k === 'crit') { this.tone(c, out, 'triangle', 1760, 1500, 0.09, 0.22); this.tone(c, out, 'sine', 2640, 2400, 0.12, 0.14, 0.035); }
      else if (k === 'buy') { [523, 659, 784, 1047].forEach((f, i) => this.tone(c, out, 'square', f, f, 0.09, 0.07, i * 0.07)); this.tone(c, out, 'sine', 1568, 1568, 0.3, 0.08, 0.28); }
      else if (k === 'deny') { this.tone(c, out, 'sawtooth', 220, 150, 0.16, 0.08); this.tone(c, out, 'sawtooth', 185, 120, 0.18, 0.07, 0.11); }
      else if (k === 'reload') { this.click(c, out, 1800, 0.5); this.click(c, out, 900, 0.4, 0.14); }
      else if (k === 'reloaded') { this.click(c, out, 2400, 0.5); this.tone(c, out, 'square', 700, 520, 0.05, 0.05, 0.02); }
      else if (k === 'dry') this.click(c, out, 3200, 0.35);
      else if (k === 'medal') { this.click(c, out, 5200, 0.3); this.tone(c, out, 'sine', 988, 988, 0.22, 0.12); this.tone(c, out, 'sine', 1480, 1480, 0.34, 0.09, 0.06); }
      else if (k === 'gold') { this.click(c, out, 5200, 0.35); [784, 988, 1175, 1568].forEach((f, i) => this.tone(c, out, 'triangle', f, f, 0.42, 0.1, i * 0.055)); }
      else if (k === 'ready') { [392, 523, 784].forEach((f, i) => { this.tone(c, out, 'sawtooth', f, f, 0.16, 0.045, i * 0.1); this.tone(c, out, 'sine', f * 2, f * 2, 0.24, 0.07, i * 0.1); }); }
      else if (k === 'callin') { for (const at of [0, 0.3]) this.click(c, out, 1500, 0.5, at); this.tone(c, out, 'square', 1250, 1250, 0.07, 0.05, 0.06); this.tone(c, out, 'square', 1650, 1650, 0.11, 0.05, 0.15); }
      else if (k === 'rankup') { [523, 659, 784, 1047, 1319].forEach((f, i) => { this.tone(c, out, 'sawtooth', f, f, i === 4 ? 0.7 : 0.2, 0.05, i * 0.11); this.tone(c, out, 'triangle', f / 2, f / 2, i === 4 ? 0.8 : 0.22, 0.1, i * 0.11); }); }
    } catch { /* audio is best-effort */ }
  }
}

// ------------------------------------------------------------------ hitmarker + floating numbers (DOM)
export class CombatFeedback {
  readonly el: HTMLElement; private hm: HTMLElement; private nums: HTMLElement;
  stats = { hit: 0, crit: 0, kill: 0, numbers: 0, toasts: 0 }; lastToast = '';
  constructor(parent: HTMLElement) {
    this.el = document.createElement('div'); this.el.className = 'pk-fx';
    this.el.innerHTML = '<div class="pk-hm" id="pk-hm"><i></i><i></i><i></i><i></i></div><div class="pk-nums"></div>';
    this.hm = this.el.querySelector('.pk-hm')!; this.nums = this.el.querySelector('.pk-nums')!;
    parent.appendChild(this.el);
  }
  /** Flash the reticle marker: white on a hit, red on a crit or a kill (a kill also grows it). */
  marker(kind: 'hit' | 'crit' | 'kill') {
    this.stats[kind]++;
    const h = this.hm; h.classList.remove('show', 'red', 'big'); void h.offsetWidth;
    h.classList.add('show'); if (kind !== 'hit') h.classList.add('red'); if (kind === 'kill') h.classList.add('big');
    h.dataset.kind = kind;
  }
  /** A damage number rising from a screen point. */
  number(x: number, y: number, n: number, crit: boolean, color?: string) {
    if (this.nums.childElementCount > 24) this.nums.firstElementChild?.remove();
    const d = document.createElement('b'); d.className = 'pk-num' + (crit ? ' crit' : '');
    d.textContent = (n >= 10 ? Math.round(n) : n.toFixed(1)) + (crit ? '!' : ''); if (color) d.style.color = color;
    d.style.left = `${x.toFixed(0)}px`; d.style.top = `${y.toFixed(0)}px`; d.style.setProperty('--dx', `${Math.round(Math.random() * 40 - 20)}px`);
    this.nums.appendChild(d); this.stats.numbers++; setTimeout(() => d.remove(), 900);
  }
  /** A centred toast for buys / refusals. */
  toast(html: string, ok: boolean) {
    const t = document.createElement('div'); t.className = 'pk-toast ' + (ok ? 'ok' : 'no'); t.innerHTML = html; this.el.appendChild(t);
    this.stats.toasts++; this.lastToast = t.textContent ?? '';
    setTimeout(() => t.classList.add('out'), 1400); setTimeout(() => t.remove(), 2100);
  }
}

// ------------------------------------------------------------------ shop UI (first-person overlay)
export interface ShopHost {
  owned(): readonly string[]; points(): number; cost(id: string): number;
  /** '' = can shop now, else why not */
  why(): string;
  /** buy; '' = ok, else the refusal */
  buy(id: string): string;
  touch: boolean;
  /** t214: a swordsman reads what the perks do for his blade and shield */ hands?(): PerkHands;
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export class PerkShop {
  readonly el: HTMLElement; open = false; sel = 0; private sig = '';
  constructor(parent: HTMLElement, readonly host: ShopHost, readonly fb: CombatFeedback, readonly audio: PerkAudio) {
    this.el = document.createElement('div'); this.el.className = 'pk-shop'; this.el.hidden = true; parent.appendChild(this.el);
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-perk]'); if (b) { this.sel = +b.dataset.i!; this.confirm(); return; }
      if ((e.target as HTMLElement).closest('.pk-close')) this.toggle(false);
    });
  }
  toggle(on = !this.open) {
    if (on) { const why = this.host.why(); if (why) { this.fb.toast(`🧪 ${esc(why)}`, false); this.audio.play('deny'); return false; } }
    this.open = on; this.el.hidden = !on; this.sig = ''; if (on) this.render(); return true;
  }
  move(d: number) { this.sel = (this.sel + d + FP_PERKS.length) % FP_PERKS.length; this.render(); }
  select(i: number) { if (i >= 0 && i < FP_PERKS.length) { this.sel = i; this.confirm(); } }
  confirm() {
    const pk = FP_PERKS[this.sel], why = this.host.buy(pk.id);
    if (why) { this.fb.toast(esc(why), false); this.audio.play('deny'); }
    else { this.fb.toast(`${pk.icon} <b>${esc(perkText(pk, this.host.hands?.() ?? '')[0])}</b> — ${esc(perkText(pk, this.host.hands?.() ?? '')[1])}`, true); this.audio.play('buy'); }
    this.sig = ''; this.render();
  }
  /** per frame while open: close when the window shuts (a round starts, a bug comes close) */
  update() { if (!this.open) return; if (this.host.why()) { this.toggle(false); return; } this.render(); }
  render() {
    const own = this.host.owned(), pts = this.host.points(), sig = `${this.sel}|${pts}|${own.join(',')}`;
    if (sig === this.sig) return; this.sig = sig;
    const t = this.host.touch;
    this.el.innerHTML = `<div class="pk-hd"><b>🧪 Perks &amp; weapon mods</b><small>★ ${pts.toLocaleString()} · ${t ? 'tap to buy' : '<span class="kb"><kbd>1</kbd>-<kbd>7</kbd> / click: buy · <kbd>V</kbd> close</span><span class="pd"><kbd>◀ ▶</kbd> pick · <kbd>Ⓐ</kbd> buy · <kbd>LB</kbd> close</span>'}</small><button class="pk-close">‹ Back</button></div>
      <div class="pk-row">${FP_PERKS.map((pk, i) => {
        const [name, blurb] = perkText(pk, this.host.hands?.() ?? ''), has = own.includes(pk.id), c = this.host.cost(pk.id), can = !has && pts >= c;
        return `<button data-perk="${pk.id}" data-i="${i}" class="${i === this.sel ? 'sel ' : ''}${has ? 'own' : can ? '' : 'poor'}" style="--c:${pk.color}"><i>${i + 1}</i><span>${pk.icon}</span><b>${esc(name)}</b><small>${esc(blurb)}</small><em>${has ? 'OWNED' : `${c.toLocaleString()} ★`}</em></button>`;
      }).join('')}</div>`;
  }
}
/** Owned perks as HUD icons. */
export const perkIcons = (owned: readonly string[]) => owned.map((k) => fpPerk(k)).filter(Boolean).map((p) => `<span style="--c:${p!.color}" title="${esc(p!.name)} — ${esc(p!.blurb)}">${p!.icon}</span>`).join('');

// ------------------------------------------------------------------ the first-person kit (what Possess plugs in)
export interface KitHost {
  /** Possess HUD root and the touch layer (null on desktop) */
  root: HTMLElement; touchLayer: HTMLElement | null; touch: boolean;
  ov: Overrun;
  /** the game's damage-number hook slot + audio bus */
  g: { onDmg: ((key: number | undefined, n: number, crit: boolean, color: string) => void) | null; fpAudio?: { bus?(): { ctx: AudioContext; out: AudioNode } | null } | null };
  /** magazine key for what you hold now ('' = no magazine: vehicles) */
  weaponKey(): string;
  /** screen position (px, in root) of an enemy's chest, or null when behind the camera */
  project(e: Enemy): { x: number; y: number } | null;
}
/** Gamepad buttons (src/ui/Gamepad.ts BTN), passed in to keep this module free of the pad's import side. */
export interface KitPad { pressed(b: number): boolean }
const PAD = { A: 0, B: 1, Y: 3, LB: 4, RB: 5, LEFT: 14, RIGHT: 15 } as const;
export class FpPerkKit {
  readonly mag = new Mag(); readonly fb: CombatFeedback; readonly audio: PerkAudio; readonly shop: PerkShop; readonly gear: GearMenu;
  private hud: HTMLElement; private ammo: HTMLElement; private owned: HTMLElement; private btns: HTMLElement[] = [];
  /** enemies this player hit in the last moment (uid -> enemy, time left): their damage numbers are ours */
  private mine = new Map<number, { e: Enemy; t: number }>(); private dryT = 0; private sig = '';
  constructor(readonly h: KitHost) {
    this.fb = new CombatFeedback(h.root);
    this.audio = new PerkAudio(() => h.g.fpAudio?.bus?.() ?? null);
    const me = () => h.ov.me;
    this.shop = new PerkShop(h.root, {
      owned: () => me()?.fp ?? [], points: () => me()?.points ?? 0, cost: (id) => perkCost(h.ov, id),
      why: () => { const p = me(); return p ? perkWhy(h.ov, p) : 'Not in this match'; },
      buy: (id) => h.ov.actLocal('perk', { id }), touch: h.touch, hands: () => perkHands(me()?.cls ?? ''),
    }, this.fb, this.audio);
    this.gear = new GearMenu(h.root, {
      choices: () => h.ov.gearChoices(), current: () => me()?.cls ?? '', why: () => { const p = me(); return p ? h.ov.gearWhy(p) : 'Not in this match'; },
      pick: (id) => h.ov.actLocal('gear', { id }), say: (t, ok) => { this.fb.toast(t, ok); this.audio.play(ok ? 'buy' : 'deny'); }, touch: h.touch,
    });
    h.ov.onGear = () => { this.shop.toggle(false); this.gear.toggle(); };
    this.hud = document.createElement('div'); this.hud.innerHTML = '<div class="pk-ammo" id="pk-ammo" hidden></div><div class="pk-owned" id="pk-owned"></div>'; h.root.appendChild(this.hud);
    this.ammo = this.hud.querySelector('.pk-ammo')!; this.owned = this.hud.querySelector('.pk-owned')!;
    if (h.touchLayer) for (const [cls, html, fn] of [['pk-treload', '↻<small>RELOAD</small>', () => this.reload()], ['pk-tshop', '🧪<small>PERKS</small>', () => this.shop.toggle()]] as [string, string, () => void][]) {
      const b = document.createElement('button'); b.className = 'pk-tb ' + cls; b.id = cls; b.innerHTML = html;
      tapButton(b, fn);
      h.touchLayer.appendChild(b); this.btns.push(b);
    }
    h.g.onDmg = (key, n, crit, color) => {
      const m = key != null ? this.mine.get(key) : undefined;
      if (!m) { if (key != null) { this.pend.push({ key, n, crit, color, t: 0.25 }); if (this.pend.length > 32) this.pend.shift(); } return; } // the sim can apply a shot before the crosshair check tags the bug
      this.showDmg(m.e, n, crit, color);
    };
  }
  get open() { return this.shop.open || this.gear.open; }
  close() { if (this.shop.open) this.shop.toggle(false); if (this.gear.open) this.gear.toggle(false); }
  canFire() { return !this.open && this.mag.canFire(); }
  onShot() { this.mag.shot(); if (this.mag.reloadT > 0 && this.mag.left === 0) this.audio.play('reload'); }
  /** the shot connected with `e` (Possess's resolved target) */
  private pend: { key: number; n: number; crit: boolean; color: string; t: number }[] = [];
  private showDmg(e: Enemy, n: number, crit: boolean, color: string) {
    const p = this.h.project(e); if (p) this.fb.number(p.x, p.y, n, crit, crit ? undefined : color === '#ffffff' ? undefined : color);
    if (crit) { this.fb.marker('crit'); this.audio.play('crit'); }
  }
  onHit(e: Enemy) {
    this.mine.set(e.uid, { e, t: 0.6 }); this.fb.marker('hit');
    for (const d of this.pend) if (d.key === e.uid) this.showDmg(e, d.n, d.crit, d.color);
    this.pend = this.pend.filter((d) => d.key !== e.uid);
  }
  onKill() { this.fb.marker('kill'); }
  reload() { if (this.mag.reload()) this.audio.play('reload'); }
  /** keyboard; true = handled */
  key(k: string, repeat: boolean): boolean {
    const gr = this.gear;
    if (gr.open) {
      if (/^[1-9]$/.test(k)) { if (!repeat) gr.select(+k - 1); return true; }
      if (k === 'escape' || k === 'f') { if (!repeat) gr.toggle(false); return true; }
      if (k === 'arrowleft' || k === 'arrowright') { gr.move(k === 'arrowleft' ? -1 : 1); return true; }
      if (k === 'enter') { gr.confirm(); return true; }
    }
    if (k === 'v' && !repeat) { gr.toggle(false); this.shop.toggle(); return true; }
    if (!this.shop.open) return false;
    if (/^[1-9]$/.test(k)) { if (!repeat) this.shop.select(+k - 1); return true; }
    if (k === 'escape') { this.shop.toggle(false); return true; }
    if (k === 'arrowleft' || k === 'arrowright') { this.shop.move(k === 'arrowleft' ? -1 : 1); return true; }
    if (k === 'enter') { this.shop.confirm(); return true; }
    return false;
  }
  /** gamepad: LB perks, RB reload; inside the shop ◀ ▶ pick, Ⓐ buy, Ⓑ / LB close. Returns the hint line when it owns the pad. */
  pad(s: KitPad): string | null {
    if (this.gear.open) {
      if (s.pressed(PAD.LEFT)) this.gear.move(-1); if (s.pressed(PAD.RIGHT)) this.gear.move(1);
      if (s.pressed(PAD.A)) this.gear.confirm(); else if (s.pressed(PAD.B) || s.pressed(PAD.Y)) this.gear.toggle(false);
      return '◀ ▶ Pick · Ⓐ Change · Ⓑ Close';
    }
    if (this.shop.open) {
      if (s.pressed(PAD.LEFT)) this.shop.move(-1); if (s.pressed(PAD.RIGHT)) this.shop.move(1);
      if (s.pressed(PAD.A)) this.shop.confirm();
      if (s.pressed(PAD.B) || s.pressed(PAD.LB)) this.shop.toggle(false);
      return '◀ ▶ Pick · Ⓐ Buy · Ⓑ/LB Close';
    }
    if (s.pressed(PAD.LB)) this.shop.toggle(); if (s.pressed(PAD.RB)) this.reload();
    return null;
  }
  update(dt: number, wantFire: boolean) {
    const own = this.h.ov.me?.fp ?? [];
    this.mag.set(this.h.weaponKey(), own);
    if (this.mag.update(dt)) this.audio.play('reloaded');
    this.dryT -= dt;
    if (wantFire && !this.open && this.mag.on && !this.mag.canFire() && this.dryT <= 0) { this.dryT = 0.35; if (this.mag.reloadT <= 0) { this.audio.play('dry'); this.reload(); } }
    for (const [k, m] of this.mine) if ((m.t -= dt) <= 0 || !m.e.alive) this.mine.delete(k);
    if (this.pend.length) this.pend = this.pend.filter((d) => (d.t -= dt) > 0);
    this.shop.update(); this.gear.update();
    // ammo + owned perks
    const a = this.ammo; a.hidden = !this.mag.on;
    const sig = `${this.mag.left}/${this.mag.size}/${this.mag.reloadT > 0 ? Math.ceil(this.mag.reloadT * 10) : 0}|${own.join(',')}`;
    if (sig !== this.sig) {
      this.sig = sig;
      if (this.mag.on) {
        const rel = this.mag.reloadT > 0, k = 1 - this.mag.reloadT / Math.max(0.01, this.mag.dur);
        a.className = 'pk-ammo' + (this.mag.left === 0 ? ' empty' : this.mag.left <= this.mag.size * 0.25 ? ' low' : '');
        a.innerHTML = rel ? `<em>RELOADING</em><i><s style="width:${(k * 100).toFixed(0)}%"></s></i>` : `${this.mag.left}<small> / ${this.mag.size}</small>`;
      }
      this.owned.innerHTML = perkIcons(own);
    }
    for (const b of this.btns) if (b.id === 'pk-treload') b.hidden = !this.mag.on;
  }
  dispose() { if (this.h.g.onDmg) this.h.g.onDmg = null; this.fb.el.remove(); this.shop.el.remove(); this.gear.dispose(); this.h.ov.onGear = null; this.hud.remove(); for (const b of this.btns) b.remove(); }
}

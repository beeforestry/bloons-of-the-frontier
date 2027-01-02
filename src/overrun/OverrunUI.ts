import { PHASE_ICON, PHASE_NAME } from '../data/daycycle';
// =============================================================================
// t78 OVERRUN screens: class select (before spawn), monster picker (after you fall),
// match HUD (timer / survivors / monsters / points), the tactical tower shop and
// the end screen. Lives in #ov-ui above the first-person view (z 40).
// =============================================================================
import { guardLine } from './autopilot';
import { askLeave } from '../ui/phone';
import { activeModal } from '../ui/Gamepad';
import { inputDevice, backGlyph } from '../ui/ReturnFP';
import { SIDE_PREY } from './Overrun';
import type { Game } from '../game/Game';
import type { ViewState } from '../render/Renderer';
import type { Overrun, OvPlayer } from './Overrun';
import { HIVE_AI, OV_UNITS, OV_MONSTERS, OV_SHOP, OV_POINTS, OV_TURNED_POINTS, ovUnit, ovMonster, risenHp, RISEN, RND, ovStation, FORGE, SURV, OV_DROP, DOWN, NO_LIMIT } from './data';
import { towerById } from '../data/towers';
import { assetUrl } from '../assetUrl';
import { SurvivalRecord, endCard, playAgain } from '../ui/service';
import { rankPlate } from '../ui/record';
import { SIGNAL } from './Rounds';
import { fogKind } from '../game/fogRound';
import { fpPerk, perkHands, perkText } from '../fps/perks';
import { PCOLORS } from '../core/players';
import { callOf } from '../net/names';
import type { Unit } from '../entities/Unit';
import type { Enemy } from '../entities/Enemy';
import './overrun.css';
import './overrun-polish.css';

export interface OvUIHost {
  g: Game; ov: Overrun; view: ViewState; mp: boolean;
  /** run an Overrun action as the local player (solo/host: direct; client: via the host). */
  act(a: string, d: Record<string, unknown>): string;
  /** enter first person on the local survivor / monster. */
  enterFP(o: Unit | Enemy): void;
  /** is the first-person view open? */
  inFP(): boolean;
  /** centre the 2D camera on a point. */
  focus(x: number, y: number): void;
  menu(): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const mmss = (t: number) => { const s = Math.max(0, Math.ceil(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const pname = (p: OvPlayer) => (p.hive ? `${HIVE_AI.names[(p.pid - 20) % HIVE_AI.names.length]} (AI)` : p.bot ? `${ovUnit(p.cls).name} (AI)` : callOf(p.pid));

const HIVE_HELP = `Click / hold to bite · WASD prowl · <b>Shift: run</b> · <b>Q</b>, <b>R</b> and (bosses) <b>F</b>: attacks. The arrow at the top points to the nearest survivor. The Zeppelin flies where you look. You can't place towers as a monster.`;
/** t246: from the survival start screen back to the set-up it came from. */
const backToSetup = () => { try { sessionStorage.setItem('bof.setup', 'overrun'); } catch { /* the main menu, then */ } location.href = location.pathname; };

/** Set a HUD counter and replay its short "tick" animation when the value goes up (overrun-polish.css). */
function bump(el: HTMLElement, v: string) {
  if (el.textContent === v) return;
  const up = +v > +(el.textContent || 0); el.textContent = v;
  if (!up) return;
  el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick');
}

export class OverrunUI {
  readonly root: HTMLElement;
  private el: Record<string, HTMLElement> = {};
  private fpFor = -1; private fpKind = '';
  /** the player chose the tactical map: don't throw them back into first person. */
  tactical = false;
  private lastHp = -1; private hurt = 0;
  private screen = '';
  private picked = '';
  /** t246: the side the start screen shows */ private side: 'human' | 'hive' = 'human';
  private timer = 0; private last = performance.now();
  /** t212: XP, medals and rank for the player at this screen */
  readonly record: SurvivalRecord;
  constructor(readonly h: OvUIHost) {
    this.record = new SurvivalRecord(h.g, h.ov);
    document.body.classList.add('ov-mode');
    this.root = document.createElement('div'); this.root.id = 'ov-ui';
    this.root.classList.toggle('breakwater', !!h.ov.rounds);
    this.root.innerHTML = `
      <div class="ov-hud" id="ov-hud">
        <span class="ov-chip ov-time" id="ov-time-chip" title="Time left; without a limit, how long you have held out">⏱ <b id="ov-time">0:00</b></span>
        <span class="ov-chip" id="ov-clock" title="Time of day: it moves on by itself">☀ Day</span>
        <span class="ov-chip" title="Survivors still standing">🧍 <b id="ov-surv">0</b></span>
        <span class="ov-chip" title="Monsters on the island">🪲 <b id="ov-mon">0</b></span>
        <span class="ov-chip ov-pts" id="ov-pts-chip" title="Points: the team shares what kills earn, you spend your own">★ <b id="ov-pts">0</b> pts</span>
        <span class="ov-chip" id="ov-kills-chip" title="Your kills"><i>☠</i> <b id="ov-kills">0</b></span>
        <span class="ov-chip ov-role" id="ov-role"></span>
      </div>
      <div class="ov-feed" id="ov-feed"></div><div class="ov-safe" id="ov-safe" hidden></div><div class="ov-scent" id="ov-scent" hidden><i>▲</i><b></b></div>
      <div class="ov-round" id="ov-round" hidden></div>
      <div class="ov-banner" id="ov-banner" hidden></div>
      <div class="ov-event" id="ov-event" hidden></div>
      <div class="ov-event ov-down" id="ov-down" hidden></div>
      <div class="ov-boss" id="ov-boss" hidden><b>🪲 HIVE BRUTE</b><i><s id="ov-boss-hp"></s></i></div>
      <div class="ov-perks" id="ov-perks"></div>
      <div class="ov-prompt" id="ov-prompt" hidden></div>
      <div class="ov-popups" id="ov-popups"></div>
      <div class="ov-vig" id="ov-vig"></div>
      <div class="ov-shop" id="ov-shop" hidden></div>
      <button class="ov-fp btn big go" id="ov-fp" hidden>🎯 Back to first person (E)</button>
      <div class="ov-screen" id="ov-screen" hidden></div>
      <button class="btn ov-leave" id="ov-leave" title="Leave the match">✕ Exit</button>`;
    document.body.appendChild(this.root);
    for (const id of ['ov-hud', 'ov-time', 'ov-time-chip', 'ov-surv', 'ov-mon', 'ov-pts', 'ov-kills', 'ov-kills-chip', 'ov-pts-chip', 'ov-scent', 'ov-role', 'ov-feed', 'ov-safe', 'ov-vig', 'ov-shop', 'ov-fp', 'ov-screen', 'ov-round', 'ov-banner', 'ov-perks', 'ov-prompt', 'ov-popups', 'ov-event', 'ov-boss', 'ov-boss-hp', 'ov-down']) this.el[id] = this.root.querySelector('#' + id)!;
    if (h.ov.hiveRounds) document.body.classList.add('ov-rounds');
    this.el['ov-fp'].onclick = () => { if (!this.el['ov-fp'].dataset.returnBound) this.backToFP(); };
    this.root.querySelector<HTMLElement>('#ov-leave')!.onclick = () => askLeave(h.mp ? 'Your team plays on without you.' : 'This match ends here.'); // t236
    h.ov.onFeed = (t) => this.feed(t);
    addEventListener('keydown', (e) => {
      if (this.h.inFP() || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if ((k === 'e' || k === 'tab') && !this.el['ov-fp'].hidden) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && !activeModal()) this.backToFP(); }
    }, true);
    this.timer = window.setInterval(() => this.tick(), 120);
    this.tick();
  }
  get me() { return this.h.ov.me; }
  /** FP view closed: the player is on the tactical map until they press E / the button. */
  onExitFP() { this.tactical = true; this.tick(); }
  backToFP() {
    const p = this.me; this.tactical = false;
    const o = this.view3d(p);
    this.h.view.placing = null;
    if (o?.alive) { this.fpFor = (o as { uid: number }).uid; this.h.enterFP(o); }
  }
  /** Whose eyes the first-person view opens on: your unit, your monster, or an ally while you're down. */
  private view3d(p: OvPlayer | null | undefined): Unit | Enemy | null {
    return p?.role === 'survivor' ? p.unit : p?.role === 'turned' ? p.enemy : p?.role === 'down' ? this.h.ov.survivors().find((q) => q.unit?.alive)?.unit ?? null : null;
  }
  private feed(t: string) {
    const d = document.createElement('div'); d.textContent = t; this.el['ov-feed'].prepend(d);
    while (this.el['ov-feed'].children.length > 5) this.el['ov-feed'].lastElementChild!.remove();
    setTimeout(() => d.classList.add('old'), 5000); setTimeout(() => d.remove(), 7000);
  }

  tick() {
    const { g, ov } = this.h, p = this.me;
    const now = performance.now(), dt = Math.min(1, (now - this.last) / 1000); this.last = now;
    if (!p) return;
    this.record.tick(p, dt);
    // HUD chips
    if (ov.rounds) { this.el['ov-time'].textContent = ov.rounds.status; } else this.el['ov-time'].textContent = ov.endless ? (ov.phase === 'pick' ? '♾' : mmss(Math.floor(ov.elapsed))) : ov.phase === 'pick' ? mmss(ov.total) : mmss(ov.timeLeft);
    { // t237: spawn protection; t240: or the smoke you are breathing
      const n = ov.phase === 'live' ? Math.ceil(ov.safeLeft(p)) : 0, el = this.el['ov-safe'], choke = !n && ov.phase === 'live' && p.role === 'survivor' && !!p.unit?.alive && p.unit.smokedT > 0, t = n ? `🛡 Protected · ${n} s` : choke ? '💨 Choking smoke: slowed, no healing. Get out!' : '';
      if (el.hidden !== !t) el.hidden = !t; el.classList.toggle('smoke', choke); if (t && el.textContent !== t) el.textContent = t; this.el['ov-vig'].classList.toggle('smoke', choke);
    }
    this.el['ov-surv'].textContent = String(ov.survivors().length);
    { const ph = this.h.g.dayMix.phase, el = document.getElementById('ov-clock'); if (el && el.dataset.ph !== ph) { el.dataset.ph = ph; el.textContent = `${PHASE_ICON[ph]} ${PHASE_NAME[ph]}`; } } // GMMG-48
    this.el['ov-mon'].textContent = String(g.enemies.filter((e) => e.alive && e.hunt && !e.ally).length);
    bump(this.el['ov-pts'], String(p.points));
    const hive = p.role === 'turned' || p.role === 'turning'; bump(this.el['ov-kills'], String(hive ? p.hunts : p.kills)); this.hiveHud(p, hive);
    this.el['ov-role'].textContent = p.role === 'survivor' ? `🧍 ${ovUnit(p.cls).name}` : p.role === 'turned' ? `🪲 ${ovMonster(p.mon).name}${p.falls ? ` · ☠ ${p.falls}` : ''}` : p.role === 'turning' ? '🪲 Turning…' : p.role === 'down' ? '🩸 Down' : p.role === 'out' ? '💀 Overrun' : '…';
    this.el['ov-role'].hidden = p.role === 'survivor'; this.el['ov-role'].title = p.role === 'turned' ? 'Your monster, and how often you have fallen as one' : ''; // your name and class are on the health card already
    this.el['ov-role'].className = 'ov-chip ov-role ' + (p.role === 'turned' || p.role === 'turning' ? 'bug' : '');
    this.el['ov-hud'].hidden = ov.phase === 'pick';
    if (ov.hiveRounds) this.roundsHud(p); else if (!ov.rounds) this.timedHud(p);
    if (!ov.rounds) this.sharedHud(p); else this.stationPrompt(p);
    document.body.classList.toggle('ov-tactical', !this.h.inFP() && ov.phase === 'live');
    // hurt vignette (local survivor / monster)
    const body = p.role === 'survivor' ? p.unit : p.role === 'turned' ? p.enemy : null;
    const hp = body ? ((body as Unit).health ? (body as Unit).health.hp : (body as Enemy).hp) : -1;
    if (this.lastHp >= 0 && hp >= 0 && hp < this.lastHp - 0.5) this.hurt = 1;
    this.lastHp = hp; this.hurt = Math.max(0, this.hurt - 0.25);
    const frac = body ? hp / Math.max(1, (body as Unit).health ? (body as Unit).health.max : (body as Enemy).maxHp) : 1;
    this.el['ov-vig'].style.opacity = String(Math.min(1, this.hurt * 0.8 + (frac < 0.35 ? 0.35 : 0)));
    // screens
    const want = ov.phase === 'done' ? 'end' : ov.phase === 'pick' ? (p.cls ? 'wait' : 'pick') : p.role === 'pick' ? 'pick' : p.role === 'turning' ? 'turn' : p.role === 'out' ? 'out' : '';
    if (want !== this.screen || want === 'pick' || want === 'wait' || want === 'turn') this.render(want);
    // auto first person: on spawn (survivor) and on each respawn (monster)
    if (this.h.inFP() && p.role === 'survivor' && p.unit?.alive) { this.fpFor = p.unit.uid; this.fpKind = p.role; } // t197: revived without leaving the 3D view
    else if (this.h.inFP() && p.role === 'down') this.fpKind = p.role;
    if (ov.phase === 'live' && !this.h.inFP()) {
      const o = this.view3d(p), kind = p.role;
      if (o?.alive && ((kind !== 'down' && (o as { uid: number }).uid !== this.fpFor) || kind !== this.fpKind) && !this.screen) { this.fpKind = kind; this.tactical = false; this.fpFor = (o as { uid: number }).uid; this.h.view.placing = null; this.h.enterFP(o); }
    }
    // tactical: shop (survivors) + back-to-FP button
    const tac = ov.phase === 'live' && !this.h.inFP() && !this.screen;
    this.el['ov-fp'].hidden = !tac || !(p.role === 'survivor' || p.role === 'turned' || p.role === 'down');
    this.el['ov-fp'].dataset.down = p.role === 'down' ? '1' : '0';
    if (!this.el['ov-fp'].classList.contains('return-fp')) this.el['ov-fp'].textContent = p.role === 'down' ? '👁 Watch the team (E)' : '🎯 Back to first person (E)';
    this.el['ov-shop'].hidden = !tac || p.role !== 'survivor';
    if (!this.el['ov-shop'].hidden) { this.renderShop(p); const a = guardLine(ov, p), d = this.el['ov-shop'].querySelector<HTMLElement>('.ov-shop-auto')!; d.hidden = !a; d.classList.toggle('bad', !!a?.bad); if (a && d.textContent !== a.text) d.textContent = a.text; }
  }
  private hunts = -1; private hiveSeen: boolean | null = null;
  /** t240: what counts on the enemy's side: survivors you brought down, where the next one is, and word of it when one falls to you. */
  private hiveHud(p: OvPlayer, hive: boolean) {
    const { g, ov } = this.h, el = this.el['ov-scent'], e = p.role === 'turned' && p.enemy?.alive ? p.enemy : null;
    if (hive !== this.hiveSeen) { this.hiveSeen = hive; const c = this.el['ov-kills-chip']; c.title = hive ? 'Survivors you brought down' : 'Your kills'; c.querySelector('i')!.textContent = hive ? '🍖' : '☠'; this.el['ov-pts-chip'].hidden = hive; }
    if (this.hunts >= 0 && p.hunts > this.hunts) { this.banner(`PREY DOWN<small>${p.hunts} survivor${p.hunts === 1 ? '' : 's'} brought down · +150 XP</small>`, 'swarm'); g.fpAudio?.shot('kill'); }
    this.hunts = p.hunts;
    const u = e && ov.phase === 'live' && !g.paused && this.bannerT <= 0 ? ov.nearest(e) : null; el.hidden = !u; if (!u || !e) return;
    const m = Math.round(Math.hypot(u.x - e.x, u.y - e.y) * ov.S), a = Math.atan2(u.y - e.y, u.x - e.x) - (e.manual?.aim ?? 0), t = `${m} m`;
    el.querySelector<HTMLElement>('i')!.style.transform = `rotate(${(a * 180 / Math.PI).toFixed(0)}deg)`; const b = el.querySelector('b')!; if (b.textContent !== t) b.textContent = t;
  }
  // ---------------------------------------------------------------- Hive Rounds HUD
  private seenRound = 0; private clearedRound = 0; private hadPerks = 0; private lastPts = -1; private bannerT = 0; private popAcc = 0; private popT = 0;
  private roundsHud(p: OvPlayer) {
    const { ov } = this.h, live = ov.phase === 'live';
    // round counter (big, bottom-left like a tally) + what's left
    this.el['ov-time-chip'].title = 'Time survived';
    this.el['ov-time'].textContent = mmss(ov.elapsed);
    const rc = this.el['ov-round'];
    rc.hidden = !live || ov.round === 0;
    if (!rc.hidden) {
      const html = `<b class="${ov.swarm ? 'swarm' : ov.fog.kind ? 'fog' : ''}">${ov.round}</b><small>${ov.restT > 0 ? `next round in ${Math.ceil(ov.restT)}s` : `${ov.roundLeft} left${ov.swarm ? ' · SWARM' : ov.fog.kind ? ' · FOG HUNT' : ''}`}</small>`;
      if (rc.innerHTML !== html) rc.innerHTML = html;
    }
    // round start / clear banner
    if (live && ov.round !== this.seenRound && ov.round > 0) {
      this.seenRound = ov.round; const fk = ov.fog.kind; this.hadPerks = p.perks.length; // t291
      if (fk) this.banner(`FOG HUNT<small>${p.role === 'turned' || p.hive ? 'The survivors can hardly see you. Hunt!' : `${esc(fk.name)}. ${esc(fk.tip)} Clear the round and everybody gets a perk`}</small>`, 'fog'); else this.banner(ov.swarm ? `ROUND ${ov.round}<small>Skitter Swarm — they're fast!</small>` : `ROUND ${ov.round}`, ov.swarm ? 'swarm' : '');
    } else if (live && ov.round > 0 && ov.restT > 0 && this.clearedRound !== ov.round && fogKind(ov.round) && (p.role === 'survivor' || p.role === 'down')) { // t291
      this.clearedRound = ov.round; const st = p.perks.length > this.hadPerks ? ovStation(p.perks[p.perks.length - 1]) : null;
      this.banner(`THE FOG LIFTS<small>${st ? `Your prize: ${st.icon} ${esc(st.name)}. ${esc(st.blurb)}` : `You have every perk, so ★ ${ov.fogStars} instead`}</small>`, 'clear');
    } else if (live && ov.round > 0 && ov.restT > 0 && this.clearedRound !== ov.round) { this.clearedRound = ov.round; this.banner(`ROUND ${ov.round} CLEARED<small>Spend your ★ at the stations · next round in ${Math.ceil(ov.restT)}s</small>`, 'clear'); }
  }
  // ---------------------------------------------------------------- t143 timed Overrun: surges, supply drops, the Brute
  private seenSurge = 0; private seenFinal = false; private heldSeen = 0; private dropSeen = false; private nestsSeen = 0; private calledSeen = false;
  private fogSeen: string | null = null;
  /** t302: word of a Fog Hunt, and of the prize when it lifts. */
  private fogHud(p: OvPlayer) {
    const { ov } = this.h, fk = ov.fog.kind, team = p.role === 'survivor' || p.role === 'down', was = this.fogSeen; if ((fk?.id ?? null) === was) return; this.fogSeen = fk?.id ?? null;
    if (fk) { this.hadPerks = p.perks.length; this.banner(`FOG HUNT<small>${team ? `${esc(fk.name)}. ${esc(fk.tip)} Live through it and everybody gets a perk` : 'The survivors can hardly see you. Hunt!'}</small>`, 'fog'); }
    else if (team) { const st = p.perks.length > this.hadPerks ? ovStation(p.perks[p.perks.length - 1]) : null; this.banner(`THE FOG LIFTS<small>${st ? `Your prize: ${st.icon} ${esc(st.name)}. ${esc(st.blurb)}` : `You have every perk, so ★ ${ov.fogStars} instead`}</small>`, 'clear'); }
  }
  private timedHud(p: OvPlayer) {
    const { ov } = this.h, live = ov.phase === 'live', hive = p.role === 'turned' || p.role === 'turning'; // t240: the same news, told to the side you are on
    if (!live) { this.el['ov-event'].hidden = this.el['ov-boss'].hidden = true; return; }
    if (ov.uplink.at && !this.calledSeen) { this.calledSeen = true; this.banner(hive ? `THEIR RESCUE IS COMING<small>Keep them out of the circle: the clock crawls while it is empty</small>` : `HOLD THE LANDING SPOT<small>The rescue flight lands when the clock runs out. It only runs while someone is in the circle</small>`, 'uplink'); } // t256
    else if (ov.final && !this.seenFinal) { this.seenFinal = true; this.seenSurge = ov.surgeN; this.banner(`FINAL SURGE<small>${hive ? `${Math.ceil(ov.timeLeft)} seconds to finish them` : `Hold on for ${Math.ceil(ov.timeLeft)} seconds`}</small>`, 'swarm'); }
    else if (ov.surgeN > this.seenSurge && ov.surgeLeft > 0) { this.seenSurge = ov.surgeN; this.banner(`HIVE SURGE<small>${hive ? 'The swarm is with you. Hunt!' : ''}${hive ? '' : ov.brute ? 'A Hive Brute leads it — ' : ''}${hive ? '' : 'hold out ' + Math.ceil(ov.surgeLeft) + 's for +' + SURV.surgePts + ' ★'}</small>`, 'swarm'); }
    else if (ov.surgesHeld > this.heldSeen) { this.heldSeen = ov.surgesHeld; if (!hive) this.banner(`SURGE HELD<small>+${SURV.surgePts} ★ each</small>`, 'clear'); }
    if (ov.drop && !this.dropSeen && !ov.surging && !hive) this.banner(`📦 SUPPLY DROP<small>Follow the beam — first one there opens it</small>`, 'drop');
    this.dropSeen = !!ov.drop;
    const nests = ov.nests.open.length; if (nests > this.nestsSeen && !ov.surging && !hive) this.banner(`HIVE NEST<small>Bugs keep coming out of it. Blow it up!</small>`, 'nest'); this.nestsSeen = nests; // t251
    this.fogHud(p);
    // event chip: the surge (or the calm before it) and the drop's distance + time left
    const u = p.role === 'survivor' ? p.unit : null, parts: string[] = [];
    if (ov.fog.kind) parts.push(`<b class="warn">🌫 FOG HUNT ${Math.ceil(ov.fogLeft)}s</b>`);
    else if (ov.final) parts.push(`<b class="surge">⚠ FINAL SURGE</b>`);
    else if (ov.surgeLeft > 0) parts.push(`<b class="surge">⚠ SURGE ${Math.ceil(ov.surgeLeft)}s</b>`);
    else if (ov.surgeT <= SURV.surgeWarn + 4 && ov.left - SURV.surgeLen > SURV.finalLen + 15) parts.push(`<b class="warn">Surge in ${Math.ceil(ov.surgeT)}s</b>`);
    if (ov.uplink.at) { const d = u ? Math.round(Math.hypot(ov.uplink.at.x - u.x, ov.uplink.at.y - u.y) * ov.S) : 0, me = !!u && ov.uplink.inside(u), n = ov.uplink.held; parts.push(`<b class="${n ? 'uplink' : 'uplink empty'}">🚁 ${me ? 'You hold the landing spot' : n ? 'Landing spot held' : 'Landing spot empty'}${u && !me ? ` · ${d} m` : ''}</b>`); } // t256
    if (ov.drop && !hive) parts.push(`<b class="drop">📦 ${u ? Math.round(Math.hypot(ov.drop.x - u.x, ov.drop.y - u.y) * ov.S) + ' m · ' : ''}${Math.ceil(ov.drop.t)}s</b>`);
    const near = nests && !hive ? ov.nests.nearest(u ?? { x: 0, y: 0 }) : null; if (near) parts.push(`<b class="nest">🕳 ${nests > 1 ? `${nests} nests` : 'Nest'}${u ? ` · ${Math.round(near.m)} m` : ''}</b>`); // t251
    const html = parts.join(''), ev = this.el['ov-event']; ev.hidden = !html; if (ev.innerHTML !== html) ev.innerHTML = html;
    // boss bar
    const b = ov.brute?.alive ? ov.brute : null; this.el['ov-boss'].hidden = !b;
    if (b) this.el['ov-boss-hp'].style.width = `${Math.max(0, Math.min(100, (b.hp / Math.max(1, b.maxHp)) * 100)).toFixed(1)}%`;
  }
  /** Both modes: banner fade, +★ popups, perks / Fury, the F prompt at a station or a supply drop. */
  private sharedHud(p: OvPlayer) {
    const { ov } = this.h, live = ov.phase === 'live';
    this.bannerT -= 0.12;
    if (this.bannerT <= 0 && !this.el['ov-banner'].hidden) this.el['ov-banner'].classList.add('out');
    if (this.bannerT <= -0.8) this.el['ov-banner'].hidden = true;
    // +points popups (summed over ~0.35 s so a stream of hits reads as +10 +20 …)
    if (this.lastPts >= 0 && p.points > this.lastPts) this.popAcc += p.points - this.lastPts;
    this.lastPts = p.points; this.popT -= 0.12;
    if (this.popAcc > 0 && this.popT <= 0) {
      const d = document.createElement('div'); d.className = 'ov-pop'; d.textContent = `+${this.popAcc}`; d.style.setProperty('--dx', `${Math.round(Math.random() * 60 - 30)}px`);
      this.el['ov-popups'].appendChild(d); setTimeout(() => d.remove(), 1100); this.popAcc = 0; this.popT = 0.35;
    }
    // perks owned
    const pk = p.role === 'survivor' ? [...p.perks.map((k) => ovStation(k)!).filter(Boolean).map((st) => `<span style="--c:${st.color}" title="${esc(st.name)} — ${esc(st.blurb)}">${st.icon}</span>`),
      p.forge ? `<span style="--c:#ffb02e" title="Weapon forged ×${FORGE.mul[p.forge]} damage">🔥${p.forge > 1 ? '²' : ''}</span>` : '', p.furyT > 0 ? `<span class="fury" style="--c:#ff4d2e" title="Fury: double damage">💢 ${Math.ceil(p.furyT)}</span>` : ''].join('') : '';
    if (this.el['ov-perks'].innerHTML !== pk) this.el['ov-perks'].innerHTML = pk;
    // t197: fallen squadmates: a chip with the closest one, and the prompt when you stand over them
    const down = live ? ov.downed().filter((q) => q !== p) : [], u = p.role === 'survivor' ? p.unit : null, dEl = this.el['ov-down'];
    const dh = p.role === 'turned' ? '' : down.map((q) => `<b>🩸 ${esc(pname(q))} is down${q.reviver >= 0 ? ` · reviving ${Math.round(q.reviveK * 100)}%` : u ? ` · ${Math.round(Math.hypot(q.bodyX - u.x, q.bodyY - u.y) * ov.S)} m` : ''}</b>`).join('');
    dEl.hidden = !dh; if (dEl.innerHTML !== dh) dEl.innerHTML = dh;
    const fallen = live ? ov.myDowned() : null;
    if (fallen) {
      const pr = this.el['ov-prompt'], mine = fallen.reviver === p.pid, html = mine ? `<b class="ok">Reviving ${esc(pname(fallen))}</b> — stay close<i class="ov-rev"><s style="width:${Math.round(fallen.reviveK * 100)}%"></s></i>`
        : fallen.reviver >= 0 ? `${esc(pname(ov.player(fallen.reviver)!))} is reviving ${esc(pname(fallen))}` : `<kbd>F</kbd><kbd class="pad">Ⓨ</kbd> revive <b class="ok">${esc(pname(fallen))}</b> · +${DOWN.pts} ★`;
      pr.hidden = false; if (pr.innerHTML !== html) pr.innerHTML = html; return;
    }
    this.stationPrompt(p);
  }
  /** what F does at the station you stand at */
  private stationPrompt(p: OvPlayer) {
    const { ov } = this.h, live = ov.phase === 'live' && p.role === 'survivor';
    const st = live ? ov.myStation() : null, lb = st ? ov.stationLabel(st.id) : null, pr = this.el['ov-prompt'];
    pr.hidden = !lb;
    if (lb) {
      const can = isFinite(lb.cost) && p.points >= lb.cost;
      const html = lb.kind === 'gear' ? `<kbd>F</kbd><kbd class="pad">Ⓨ</kbd> <b style="color:${lb.color}">${esc(lb.name)}</b> — change your character` : lb.kind === OV_DROP.kind ? `<kbd>F</kbd><kbd class="pad">Ⓨ</kbd> open the <b style="color:${lb.color}">${esc(lb.name)}</b> — ${esc(lb.blurb)}` : `<kbd>F</kbd><kbd class="pad">Ⓨ</kbd> <b style="color:${lb.color}">${esc(lb.name)}</b> — ${esc(lb.blurb)} · <b class="${can ? 'ok' : 'no'}">${esc(lb.price)}</b>`;
      if (pr.innerHTML !== html) pr.innerHTML = html;
    }
  }
  private banner(html: string, cls: string) {
    const b = this.el['ov-banner']; b.innerHTML = html; b.className = 'ov-banner ' + cls; b.hidden = false; this.bannerT = 2.6;
    void b.offsetWidth; b.classList.add('in');
  }
  private shopSig = '';
  private shopCollapsed = false;
  private renderShop(p: OvPlayer) {
    const sig = `${p.points}|${p.towers}|${this.h.view.placing ?? ''}|${this.shopCollapsed ? 1 : 0}`;
    if (sig === this.shopSig) return; this.shopSig = sig;
    // t196: built once, then updated in place: a rebuild on every kill reset the strip's scroll and cut off a swipe
    const root = this.el['ov-shop'];
    if (!root.querySelector('.ov-shop-row')) {
      root.innerHTML = `<div class="ov-shop-bar"><div class="ov-shop-h"></div><div class="ov-shop-auto"></div><button type="button" class="ov-shop-toggle" id="ov-shop-toggle" aria-expanded="true">▾ Hide</button></div><div class="ov-shop-hint"></div><div class="ov-shop-row">${OV_SHOP.map((it) =>
        `<button type="button" class="ov-buy" data-id="${it.id}" title="${esc(towerById(it.id).name)} — ${esc(it.label)}"><img src="${assetUrl(it.icon)}" alt=""><b>${esc(towerById(it.id).name)}</b><small>${esc(it.label)}</small><em></em></button>`).join('')}</div>`;
      for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend']) root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
      const tog = root.querySelector<HTMLButtonElement>('#ov-shop-toggle')!;
      tog.onclick = (e) => {
        e.stopPropagation();
        this.shopCollapsed = !this.shopCollapsed;
        if (this.shopCollapsed) this.h.view.placing = null;
        this.shopSig = '';
        this.tick();
      };
      root.querySelectorAll<HTMLButtonElement>('.ov-buy').forEach((b, i) => b.onclick = (e) => {
        e.stopPropagation();
        const me = this.me;
        const it = OV_SHOP[i], cost = this.h.ov.shopCost(it);
        if (!me || me.points < cost) {
          const have = me?.points ?? 0;
          this.h.g.toast(`Need ★ ${cost} pts (you have ${have}) — earn points from kills`, '#ffd84a');
          this.h.g.sfx('error');
          return;
        }
        const id = b.dataset.id!; this.h.view.placing = this.h.view.placing === id ? null : id; this.shopSig = '';
        const u = me.unit; if (u && this.h.view.placing) this.h.focus(u.x, u.y);
        this.tick();
      });
    }
    root.classList.toggle('collapsed', this.shopCollapsed);
    const tog = root.querySelector<HTMLButtonElement>('#ov-shop-toggle');
    if (tog) { tog.textContent = this.shopCollapsed ? '▴ Build' : '▾ Hide'; tog.setAttribute('aria-expanded', String(!this.shopCollapsed)); }
    const minCost = Math.min(...OV_SHOP.map((it) => this.h.ov.shopCost(it)));
    const poorAll = p.points < minCost;
    root.querySelector('.ov-shop-h')!.innerHTML = `<b>Tactical map</b> · ★ ${p.points} pts · towers ${p.towers}${poorAll ? ` <span class="ov-shop-need">· need ★ ${minCost} to build</span>` : ''}`;
    const dev = inputDevice();
    root.querySelector('.ov-shop-hint')!.textContent = this.h.view.placing
      ? dev === 'touch' ? 'Tap anywhere on the map to place · tap the tower again to cancel'
        : dev === 'pad' ? `Move with the left stick, Ⓐ places anywhere on the map · ${backGlyph()} cancels`
        : 'Click anywhere on the map to place · right-click / Esc cancels'
      : poorAll
        ? `Not enough points yet (need ★ ${minCost}+) — kill enemies to earn points.`
        : dev === 'touch' ? 'Pick a tower, then tap the map to place.'
        : 'Kills earn points. Spend them on towers anywhere on the map.';
    root.querySelectorAll<HTMLButtonElement>('.ov-buy').forEach((b, i) => {
      const it = OV_SHOP[i], cost = this.h.ov.shopCost(it), poor = p.points < cost;
      b.disabled = false;
      b.setAttribute('aria-disabled', String(poor));
      b.classList.toggle('poor', poor);
      b.classList.toggle('on', this.h.view.placing === it.id);
      b.querySelector('em')!.textContent = poor ? `Need ★ ${cost}` : `★ ${cost}`;
    });
  }
  /** Map click while placing (tactical view). */
  place(x: number, y: number): boolean {
    const id = this.h.view.placing; if (!id) return false;
    const why = this.h.act('place', { id, x: Math.round(x), y: Math.round(y) });
    if (why) { this.h.g.toast(why, '#ff8a7a'); this.h.g.sfx('error'); }
    else { this.h.view.placing = null; this.h.g.toast(`${towerById(id).name} placed`, '#9ff7b0'); }
    this.shopSig = ''; return true;
  }

  private missionScreen(kind: 'pick' | 'end', sc: HTMLElement, p: OvPlayer) {
    if (sc.dataset.sig === kind) return;
    sc.dataset.sig = kind; if (kind === 'end') this.record.close(p);
    const { ov, g } = this.h, run = ov.rounds!;
    const brief = kind === 'pick', won = ov.result === 'survivors';
    const cleared = run.signal?.kind === 'rescue' || won ? 5 : Math.max(0, run.wait > 0 ? run.round : run.round - 1);
    const title = brief ? 'Last Signal' : won ? 'Extraction complete' : 'Signal lost';
    const description = brief ? 'Five waves are closing on the coast. Rifle troops take their gun from the racks, the others fight with their own weapon. Repel the hive, then hold the rescue beacon until the flight crew locks on.'
      : won ? 'The crew has you aboard.' : run.signal?.kind === 'rescue' ? 'The landing zone fell before the flight crew could reach you.' : 'The hive overran your position.';
    const metrics = brief ? '' : `<dl class="mission-stats"><div><dt>Rounds cleared</dt><dd>${cleared} / 5</dd></div><div><dt>Field time</dt><dd>${mmss(run.elapsed)}</dd></div><div><dt>Hostiles defeated</dt><dd>${p.kills}</dd></div><div><dt>Field relay</dt><dd>${run.supplied ? 'Linked' : 'Offline'}</dd></div></dl>`;
    sc.innerHTML = `<section class="mission-brief" role="dialog" aria-modal="true" aria-labelledby="mission-title">
      <img src="${assetUrl('assets/campaign/last-signal.webp')}" alt="">
      <div class="mission-copy"><p class="mission-location">Breakwater <span>/</span> ${esc(g.map.name)}</p>
      <h2 id="mission-title">${title}</h2><p class="mission-intro">${description}</p>${metrics}
      ${brief ? `<p class="mission-radio">Field relay <span>After wave two, link for ${SIGNAL.supplyPoints} points and a full heal.</span></p>` : ''}
      <div class="mission-actions"><button type="button" class="mission-primary${brief ? ' ov-pick' : ''}" ${brief ? 'data-cls="marine"' : 'id="ov-retry"'}>${brief ? 'Deploy as rifleman' : 'Replay mission'} <span aria-hidden="true">→</span></button>
      <button type="button" id="ov-again">Main menu</button></div>
      ${brief ? `<p class="mission-as">Or deploy as</p><div class="mission-troops">${OV_UNITS.filter((u) => !u.vehicle && u.id !== 'marine').map((u) => `<button type="button" class="ov-pick" data-cls="${u.id}" id="ov-${u.id}" title="${esc(u.blurb)}"><img src="${assetUrl(u.portrait)}" alt=""><b>${esc(u.name)}</b><small>${esc(u.role)}</small></button>`).join('')}</div>` : ''}</div></section>`;
    if (!brief) sc.querySelector('.mission-actions')!.before(endCard(this.record.tour));
    const primary = sc.querySelector<HTMLButtonElement>('.mission-primary')!;
    for (const b of sc.querySelectorAll<HTMLButtonElement>('.mission-troops .ov-pick')) b.addEventListener('click', () => { const why = this.h.act('pick', { id: b.dataset.cls! }); if (why) g.toast(why, '#ff8a7a'); else this.tick(); });
    primary.onclick = () => {
      if (brief) {
        const why = this.h.act('pick', { id: 'marine' });
        if (why) g.toast(why, '#ff8a7a'); else this.tick();
      } else {
        const url = new URL(location.href);
        url.searchParams.set('mission', 'last-signal'); url.searchParams.set('map', g.map.id);
        location.assign(url.href);
      }
    };
    sc.querySelector<HTMLButtonElement>('#ov-again')!.onclick = () => this.h.menu();
    primary.focus({ preventScroll: true });
  }

  /** Every mob and boss a player can be. */
  private monGrid(on: string, full: string, off = false) { // t248: `full` = why no boss can be picked now
    return OV_MONSTERS.map((m) => `<button class="ov-pick bug${m.boss ? ' boss' : ''}${m.boss && full && on !== m.id ? ' full' : ''}${on === m.id ? ' on' : ''}" data-mon="${m.id}"${off || (m.boss && full && on !== m.id) ? ' disabled' : ''}>${m.boss ? '<span class="tag">BOSS</span>' : ''}
          <img src="${assetUrl(m.portrait)}" alt=""><b>${esc(m.name)}</b><small>❤ ${risenHp(m)}${m.boss ? ' (heals)' : ''} · ${m.fly ? '✈' : '🏃'} ${m.run.toFixed(0)} m/s · ${m.fly ? (m.hit ? 'fireballs + ram' : 'ram') : (m.hit ? 'club ' : 'bite ') + RISEN.bite} · ${esc(m.ability)}${m.ability2 ? ' + ' + esc(m.ability2) : ''}${m.ability3 ? ' + ' + esc(m.ability3) : ''}</small>${m.boss && full && on !== m.id ? '<em class="ov-why">🔒 Boss places are full</em>' : ''}<p>${esc(m.blurb)}</p></button>`).join('');
  }
  private render(kind: string) {
    const { ov } = this.h, sc = this.el['ov-screen'], p = this.me!;
    if (kind !== this.screen) sc.scrollTop = 0; this.screen = kind; sc.hidden = !kind; sc.className = 'ov-screen ' + kind;
    if (!kind) { sc.innerHTML = ''; return; }
    if (ov.rounds && (kind === 'pick' || kind === 'end')) { this.missionScreen(kind, sc, p); return; }
    if (kind === 'pick' || kind === 'wait') {
      const others = ov.players.filter((q) => q !== p);
      const roster = others.length ? `<div class="ov-roster">${others.map((q) => `<span style="--pc:${PCOLORS[q.pid % PCOLORS.length]}"><i></i>${esc(pname(q))} · ${q.hive || q.side ? '🪲 on the hive’s side' : q.cls ? '✔ ' + esc(ovUnit(q.cls).name) : 'choosing…'}</span>`).join('')}</div>` : '';
      if (kind === 'wait' && p.side) this.side = 'hive';
      const hv = this.side === 'hive', full = hv ? ov.bossFull(p) : '', sig = kind + '|' + roster + '|' + this.picked + '|' + this.side + '|' + p.mon + '|' + full;
      if (sc.dataset.sig === sig) return; sc.dataset.sig = sig;
      sc.innerHTML = `<div class="ov-card"><button type="button" class="btn ov-back" data-back="${kind === 'wait' ? 'Change' : 'Back'}">‹ ${kind === 'wait' ? 'Change' : 'Back'}</button><h2>🪲 Overrun</h2>
        <p class="ov-sub">The hive is loose on ${esc(this.h.g.map.name)}. ${hv ? `${ov.phase === 'live' ? '<b>The match is under way</b>: pick' : 'Pick'} your monster and hunt the survivors down. You stay with the hive to the end: each time you fall you rise again.${ov.humans().every((q) => q === p || q.side) ? ` At least ${SIDE_PREY} AI soldiers will be there to hunt.` : ''}` : ov.phase === 'live' ? '<b>The match is under way</b>: pick your unit and you land beside your team.' : 'Pick your unit — the team spawns together in first person.'} ${ov.hiveRounds ? `<b>Hive Rounds</b>: endless rounds that get tougher every time. Every hit and kill pays ★ — spend it at the glowing stations around the spawn (perks, a Weapon Forge, the Hive Cache). Best so far: <b>round ${this.best()}</b>.` : ov.endless ? `<b>No time limit</b>: hold out as long as you can. The hive grows stronger all the time.${this.bestTime() ? ` Best so far: <b>${mmss(this.bestTime())}</b>.` : ''}` : `Survive <b>${Math.round(ov.total / 60)} min</b>.`}${ov.players.length > 1 ? ' If you fall, a teammate can revive you. Fall twice and you rise as a monster or a boss.' : ''}${full ? ` <b>${esc(full)}.</b>` : ''}</p>
        <div class="ov-sides" role="group" aria-label="Choose your side">${([['human', '🧍 Survivors', 'Hold out against the hive'], ['hive', '🪲 The hive', 'Play as a mob or a boss']] as const).map(([s, n, t]) => `<button type="button" class="${s}${this.side === s ? ' on' : ''}" data-side="${s}" aria-pressed="${this.side === s}"${kind === 'wait' ? ' disabled' : ''}><b>${n}</b><small>${t}</small></button>`).join('')}</div>
        <div class="ov-grid">${hv ? this.monGrid(p.mon, full, kind === 'wait') : OV_UNITS.filter((u) => !u.vehicle).map((u) => `<button class="ov-pick${p.cls === u.id || this.picked === u.id ? ' on' : ''}" data-cls="${u.id}" ${kind === 'wait' ? 'disabled' : ''}>
          <img src="${assetUrl(u.portrait)}" alt=""><b>${esc(u.name)}</b><small>${esc(u.role)} · ❤ ${u.hp}${u.shield ? ` · 🛡 ${u.shield}` : ''}</small><p>${esc(u.blurb)}</p>${u.perks?.length ? `<span class="ov-kit" aria-label="Starts with">${u.perks.map((id) => { const k = fpPerk(id)!, [n, b] = perkText(k, perkHands(u.id)); return `<i style="--c:${k.color}" title="${esc(b)}">${k.icon} ${esc(n)}</i>`; }).join('')}</span>` : ''}</button>`).join('')}</div>
        ${roster}${kind === 'wait' ? '<p class="ov-wait">Waiting for the squad to pick…</p>' : ''}
        <p class="ov-help">${hv ? HIVE_HELP : ''}</p><p class="ov-help"${hv ? ' hidden' : ''}>${ov.hiveRounds ? `Hits earn ${RND.hitPts} ★, kills ${RND.killPts}+ ★. ` : ''}Kills earn ★ points (Scavenger ${OV_POINTS.scavenger} · Hunter ${OV_POINTS.hunter} · Charger ${OV_POINTS.charger} · turned player ${OV_TURNED_POINTS})${ov.players.length > 1 ? ', <b>shared equally by the whole team</b>' : ''}. Press <b>B</b> (gamepad View) to build towers right where you look, or <b>E</b> for the tactical map. ${ov.rounds ? '' : 'Walk up to the glowing <b>stations</b> and press <b>F</b> (gamepad Ⓨ) to buy perks, a <b>🔥 Weapon Forge</b> or the <b>🎁 Hive Cache</b>. '}Change character any time at the <b>🧰 Gear Station</b> by the start.${ov.hiveRounds || ov.rounds ? '' : ` Watch for <b>📦 supply drops</b> (a beam of light: get there first) and <b>⚠ hive surges</b>.${ov.endless ? ' Now and then a <b>🌫 fog</b> rolls in with a hunt in it: live through it and everybody gets a perk.' : ''}${ov.endless ? '' : ' At the end a <b>🚁 landing spot</b> opens: the clock only runs while one of you is in the circle.'}`}</p></div>`;
      sc.querySelectorAll<HTMLButtonElement>('.ov-pick').forEach((b) => b.onclick = () => {
        const id = b.dataset.mon ?? b.dataset.cls!, why = this.h.act('pick', b.dataset.mon ? { id, side: 'hive' } : { id }); if (why) { this.h.g.toast(why, '#ff8a7a'); return; }
        this.picked = id; this.tick();
      });
      sc.querySelectorAll<HTMLButtonElement>('[data-side]').forEach((b) => b.onclick = () => { this.side = b.dataset.side as 'human' | 'hive'; this.tick(); sc.querySelector<HTMLElement>(`[data-side="${this.side}"]`)?.focus({ preventScroll: true }); });
      sc.querySelector<HTMLElement>('[data-back]')!.onclick = () => {
        if (kind === 'wait') { this.h.act('unpick', {}); this.picked = ''; this.tick(); }
        else if (this.h.mp) this.root.querySelector<HTMLElement>('#ov-leave')!.click(); else backToSetup();
      };
      const head = document.createElement('div'), h2 = sc.querySelector('.ov-card h2')!; head.className = 'ov-top'; h2.before(head); head.append(sc.querySelector('[data-back]')!, h2, rankPlate('ov-rank'));
      return;
    }
    if (kind === 'turn') {
      const full = ov.bossFull(p), sig = `turn|${p.mon}|${p.respawnT > 0}|${full}|${p.falls}`;
      if (sc.dataset.sig === sig) { const c = sc.querySelector('.ov-cd'), n = String(Math.ceil(p.respawnT)); if (c && c.textContent !== n) c.textContent = n; return; } sc.dataset.sig = sig; // t240: only the number changes, so a press is never lost
      sc.innerHTML = `<div class="ov-card bug"><h2>${p.falls ? '☠ Your monster fell' : p.side ? '🪲 You play for the hive' : '☠ You were overrun'}</h2>
        <p class="ov-sub">${p.falls ? `${p.mon ? `You rise again as the <b>${esc(ovMonster(p.mon).name)}</b> unless you pick another.` : 'Choose what you rise as next.'} Small ones are back sooner than bosses.` : p.side && p.mon ? `You rise as the <b>${esc(ovMonster(p.mon).name)}</b> unless you pick another. Hunt down the survivors.` : 'The hive takes you. Choose the mob or boss you rise as, then hunt down the survivors.'} ${p.respawnT > 0 ? `Respawn in <b class="ov-cd">${Math.ceil(p.respawnT)}</b> s` : p.mon ? 'Rising…' : '<b>Pick a monster</b>'}${full ? ` <b>${esc(full)}.</b>` : ''}</p>
        <div class="ov-grid">${this.monGrid(p.mon, full)}</div>
        <p class="ov-help">${HIVE_HELP}</p></div>`;
      sc.querySelectorAll<HTMLButtonElement>('.ov-pick').forEach((b) => b.onclick = () => { const why = this.h.act('turn', { id: b.dataset.mon }); if (why) this.h.g.toast(why, '#ff8a7a'); else { p.mon = b.dataset.mon!; sc.dataset.sig = ''; this.tick(); } });
      return;
    }
    if (kind === 'out') {
      if (sc.dataset.sig === 'out') return; sc.dataset.sig = 'out';
      sc.innerHTML = `<div class="ov-card small"><h2>☠ Overrun</h2><p class="ov-sub">You fell. Watching the last stand…</p></div>`;
      return;
    }
    if (kind === 'end') {
      if (sc.dataset.sig === 'end') return; sc.dataset.sig = 'end'; this.record.close(p);
      const surv = ov.result === 'survivors', mine = p.role === 'survivor' || (p.role !== 'turned' && p.role !== 'turning' && surv);
      const hive = p.role === 'turned' || p.role === 'turning', bestT = ov.endless ? this.bestTime() : 0, held = Math.floor(ov.elapsed); if (ov.endless && !hive) this.bestTime(held); // t240: how long your prey lasted is not your record
      const won = hive && !surv ? true : ov.endless ? held > bestT : surv ? mine : p.role === 'turned' || p.role === 'turning';
      const title = hive && ov.endless ? `🪲 The hive wins: they held out for ${mmss(held)}` : ov.endless ? `💀 Your team held out for ${mmss(held)}` : ov.hiveRounds ? (won ? `🪲 The hive wins — round ${ov.round}` : `💀 Overrun at round ${ov.round}`) : surv ? (won ? '🏆 You survived the Overrun!' : '🪲 The survivors held out') : won ? '🪲 The hive wins — they were all overrun' : '💀 Overrun — the last survivor fell';
      const best = ov.hiveRounds ? this.best() : 0; if (ov.hiveRounds && !hive) this.best(ov.round);
      const rows = ov.players.map((q) => `<tr style="--pc:${PCOLORS[q.pid % PCOLORS.length]}"><td><i></i>${esc(pname(q))}</td><td>${q.role === 'survivor' ? '🧍 ' + esc(ovUnit(q.cls).name) : q.role === 'down' ? '🩸 Down' : q.mon ? '🪲 ' + esc(ovMonster(q.mon).name) : '💀'}</td><td>${q.kills}</td><td>${q.hunts}</td><td>${ov.medals.row(q).best}</td><td>${q.earned}</td><td>${q.deaths}</td></tr>`).join('');
      sc.innerHTML = `<div class="ov-card end ${won ? 'won' : 'lost'}"><h2>${title}</h2>
        <p class="ov-sub">${ov.hiveRounds ? `Reached <b>round ${ov.round}</b> in ${mmss(ov.elapsed)}${ov.round > best ? ' · 🏅 new best!' : ` · best: round ${best}`}` : `${ov.endless ? (hive ? `You brought down <b>${p.hunts}</b> survivor${p.hunts === 1 ? '' : 's'}` : held > bestT ? '🏅 New best time!' : `Best time: ${mmss(bestT)}`) : surv ? `The rescue flight got you out · time survived ${mmss(ov.total)}` : `Fell with ${mmss(ov.timeLeft)} left`}${ov.rounds ? '' : ` · ⚠ ${ov.surgesHeld} surge${ov.surgesHeld === 1 ? '' : 's'} held · 📦 ${ov.dropsOpened} supply drop${ov.dropsOpened === 1 ? '' : 's'} opened`}`} · ${this.h.g.stats.kills} monsters killed</p>
        <table class="ov-table"><tr><th>Player</th><th>Ended as</th><th>Kills</th><th>Hunted</th><th>Best streak</th><th>★ earned</th><th>Deaths</th></tr>${rows}</table>
        <div class="row">${this.h.mp ? '' : '<button class="btn big go" id="ov-replay">Play again</button>'}<button class="btn big${this.h.mp ? ' go' : ''}" id="ov-again">Main menu</button></div></div>`;
      sc.querySelector('.ov-table')!.before(endCard(this.record.tour));
      const replay = sc.querySelector<HTMLButtonElement>('#ov-replay'); if (replay) { replay.onclick = () => playAgain({ map: this.h.g.map.id, minutes: ov.endless ? NO_LIMIT : Math.round(ov.total / 60), bots: ov.players.filter((q) => q.bot && !q.hive).length, hive: ov.players.filter((q) => q.hive).length, ...(ov.hiveRounds ? { hiveRounds: true } : {}), ...(this.h.g.dayTime ? { time: this.h.g.dayTime } : {}) }); replay.focus({ preventScroll: true }); }
      (sc.querySelector('#ov-again') as HTMLElement).onclick = () => this.h.menu();
    }
  }
  /** t223: longest match without a time limit on this browser, in seconds (saves `reached` when it beats it). */
  bestTime(reached = 0): number {
    let b = 0; try { b = +(localStorage.getItem('bof.endlessBest') ?? 0) || 0; if (reached > b) localStorage.setItem('bof.endlessBest', String(reached)); } catch { /* */ }
    return Math.max(b, reached);
  }
  /** Best Hive Rounds round on this browser (saves `reached` when it beats it). */
  best(reached = 0): number {
    let b = 0; try { b = +(localStorage.getItem('bof.hiveBest') ?? 0) || 0; if (reached > b) { localStorage.setItem('bof.hiveBest', String(reached)); } } catch { /* */ }
    return Math.max(b, reached);
  }
  dispose() { clearInterval(this.timer); this.record.dispose(); this.root.remove(); document.body.classList.remove('ov-mode', 'ov-tactical'); }
}

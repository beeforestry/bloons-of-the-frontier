// =============================================================================
// Main-menu modes (Single Player / Co-Op Defense / 1v1 Versus) + the network
// lobby: 4-digit room code, copyable ?room=1234 link, player list with ready
// state, and host-only match settings.
// =============================================================================
import { NetSession, NetError, testIce, lastRoom, setLastRoom, ICE_LABEL, type Msg, type Stage, type FailCode } from '../net/Net';
import { DEFAULT_SETTINGS, type MpSettings, type PlayerInfo, type Mode } from '../net/Sync';
import { PLAYABLE_MAPS as MAPS, resolveMapId } from '../data/maps';
import { DIFFICULTIES } from '../data/difficulty';
import { PCOLORS, PNAMES, MAX_TEAM, maxSeats } from '../core/players';
import { friends } from '../net/friends';
import { self, readCard } from '../net/names';
import { assetUrl } from '../assetUrl';
import { HIVE_AI, OV_MAPS, OV_DEFAULT_MIN, OV_LIMITS } from '../overrun/data';
import { tabRoom, setTabRoom, savedRoom, dropRoom, asHost, takeAsked, howFar, type RoomSave } from '../net/room';
import { DAY_NIGHT, asTime, keepTime, lastTime, type DayTime } from '../data/daytime';

export interface MpStart { net: NetSession; settings: MpSettings; players: PlayerInfo[]; localPid: number; /** t226: bring this match back */ resume?: RoomSave }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** t215: survival can also leave the light to the mode (Hive Rounds on El Morro at night, Breakwater at sunset) */
const OV_TIMES: [DayTime, string][] = [['', 'Mode default'], ...DAY_NIGHT];
const botOpts = (max: number): [number, string][] => Array.from({ length: Math.max(0, max) + 1 }, (_, i) => [i, i ? String(i) : 'None']);

export class Lobby {
  net: NetSession | null = null;
  settings: MpSettings = { ...DEFAULT_SETTINGS };
  players: PlayerInfo[] = [];
  localPid = 0;
  code = '';
  status = '';
  private el: HTMLElement;
  constructor(private onStart: (s: MpStart) => void, private onSolo?: (o: { rounds?: boolean; hiveRounds?: boolean; map: string; minutes: number; bots: number; hive?: number; time?: DayTime }) => void) {
    const modes = document.createElement('div');
    modes.id = 'modes';
    modes.setAttribute('role', 'group'); modes.setAttribute('aria-label', 'Tower defense mode');
    modes.innerHTML = `<button class="mode-pick on" data-mode="solo" aria-pressed="true"><b>Single Player</b><small>Classic campaign</small></button>
      <button class="mode-pick" data-mode="coop" aria-pressed="false"><b>Co-Op Defense</b><small>2–4 players · shared HQ</small></button>
      <button class="mode-pick" data-mode="versus" aria-pressed="false"><b>1v1 Versus</b><small>Defender vs Invader</small></button>`;
    document.getElementById('mode-slot')!.appendChild(modes);
    this.el = document.createElement('div'); this.el.id = 'mp-panel'; this.el.hidden = true;
    document.getElementById('mp-slot')!.appendChild(this.el);
    for (const b of Array.from(modes.children) as HTMLElement[]) b.onclick = () => this.pickMode(b.dataset.mode as 'solo' | Mode);
    const defense = document.getElementById('menu-defense') as HTMLButtonElement;
    const survival = document.getElementById('menu-survival') as HTMLButtonElement;
    defense.onclick = () => this.pickMode('solo'); survival.onclick = () => this.pickMode('overrun');
    defense.disabled = survival.disabled = false;
    document.getElementById('menu-back')!.onclick = () => this.home();
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.querySelector('#menu.show[data-screen="setup"]') &&
          !document.querySelector('#bug-report, #combo-guide')) this.home();
    });
    const room = new URLSearchParams(location.search).get('room');
    (window as unknown as { __lobby?: Lobby }).__lobby = this;
    const mine = tabRoom(), take = takeAsked();
    if (room && take === room && savedRoom('guest', room)) { this.pickMode('coop', true); void this.takeOver(room); return; }
    if (room && mine?.code === room) { // t226: the host's own page came back: open the room again instead of looking for a host
      this.pickMode('coop', true); const s = savedRoom('host', room); void (s ? this.reopen(s) : this.host(mine)); return;
    }
    try { if (sessionStorage.getItem('bof.setup') === 'overrun' && !room) this.pickMode('overrun'); sessionStorage.removeItem('bof.setup'); } catch { /* private mode */ } // t246: back from survival's start screen
    const own = room ? null : savedRoom('host');
    if (own) {
      const b = document.createElement('button'); b.id = 'menu-reopen'; b.className = 'btn big go'; b.type = 'button'; b.textContent = `↩ Reopen your match · room ${own.code} · ${howFar(own)}`;
      b.onclick = () => { this.pickMode('coop', true); void this.reopen(own); }; document.getElementById('continue-slot')!.after(b);
    }
    const last = room || own ? null : lastRoom();
    if (last) { // dropped out and came back through the front door: one tap to the same match
      const b = document.createElement('button'); b.id = 'menu-rejoin'; b.className = 'btn big go'; b.type = 'button'; b.textContent = `↩ Rejoin your match · room ${last}`;
      b.onclick = () => { this.pickMode('coop', true); void this.join(last); }; document.getElementById('continue-slot')!.after(b);
    }
    if (room && /^\d{4}$/.test(room)) { this.pickMode('coop', true); void this.join(room); }
  }
  /** t227: a friend's room, from the friends list. */
  joinFriend(room: string) { if (this.navigationLocked) return; this.pickMode('coop', true); void this.join(room); }
  get idle() { return !this.navigationLocked && !this.launched; }
  private hosting = false;
  private launched = false;
  private get navigationLocked() { return !!this.net || this.joining || this.hosting || this.testing; }
  private syncNavigation() {
    const locked = this.navigationLocked;
    for (const b of document.querySelectorAll<HTMLButtonElement>('#menu-back, #modes button, #ov-rounds, #ov-hive, #ov-solo, #mp-host, #mp-joinb, #mp-testb')) b.disabled = locked;
    const back = document.getElementById('menu-back')!;
    back.title = this.net ? 'Leave your room first to return to the main menu' : locked ? 'Wait for the connection check to finish' : 'Return to the main menu';
  }
  private showScreen(screen: 'home' | 'setup', focus?: HTMLElement) {
    const menu = document.getElementById('menu')!;
    const changed = menu.dataset.screen !== screen;
    menu.dataset.screen = screen;
    document.getElementById('menu-home')!.hidden = screen !== 'home';
    document.getElementById('menu-setup')!.hidden = screen !== 'setup';
    if (changed) { menu.scrollTop = 0; focus?.focus({ preventScroll: true }); }
  }
  private home() {
    if (this.navigationLocked || document.getElementById('menu')!.inert) return;
    this.showScreen('home', document.getElementById(document.getElementById('mode-slot')!.hidden ? 'menu-survival' : 'menu-defense')!);
    document.body.classList.remove('menu-mp');
  }
  private pickMode(m: 'solo' | Mode, silent = false) {
    if (this.navigationLocked && !silent) return;
    for (const b of document.querySelectorAll<HTMLElement>('.mode-pick')) {
      const selected = b.dataset.mode === m;
      b.classList.toggle('on', selected); b.setAttribute('aria-pressed', String(selected));
    }
    document.getElementById('mode-slot')!.hidden = m === 'overrun';
    document.getElementById('solo-setup')!.hidden = m !== 'solo';
    document.body.classList.toggle('menu-mp', m !== 'solo');
    this.el.hidden = m === 'solo';
    if (m !== 'solo' && m !== this.settings.mode && !silent) { this.prog = null; this.status = ''; }
    if (m === 'overrun' && this.settings.mode !== 'overrun') { this.settings.matchMin = OV_DEFAULT_MIN; this.settings.ovBots ??= 1; }
    if (m !== 'overrun' && this.settings.matchMin <= 0) this.settings.matchMin = 8; // Hive Rounds (0) is Overrun-only
    this.settings.map = resolveMapId(this.settings.map);
    const title = document.getElementById('setup-title')!;
    title.textContent = m === 'overrun' ? 'Survival' : 'Tower Defense';
    document.getElementById('setup-description')!.textContent = m === 'overrun' ? 'Choose a survival game and battlefield.' : 'Plan your defense alone, together or against a rival.';
    this.showScreen('setup', silent ? undefined : title);
    if (m !== 'solo') { if (!silent) this.settings.time = lastTime(m === 'overrun' ? 'survival' : 'defense'); this.settings.mode = m; this.renderEntry(); } // t215
    this.syncNavigation();
  }
  /** t78 Overrun: single-player / offline setup (map, length, AI squadmates). */
  private ovSoloHtml() {
    const s = this.settings, mapName = (id: string) => MAPS.find((m) => m.id === id)?.name ?? id;
    const sel = (id: string, opts: [string | number, string][], v: string | number) => `<select id="${id}">${opts.map(([k, t]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    return `<div class="ov-solo">
      <div class="launcher-step">1 · Choose a battlefield</div>
      <div class="lobby-settings">
        <label>Map ${sel('ov-map', OV_MAPS.map((m) => [m, mapName(m)]), s.map)}</label>
        <label>Time limit ${sel('ov-min', OV_LIMITS, s.matchMin || OV_DEFAULT_MIN)}</label>
        <label>AI squadmates ${sel('ov-bots', botOpts(MAX_TEAM - 1), s.ovBots ?? 1)}</label>
        <label>AI enemies ${sel('ov-foes', botOpts(HIVE_AI.max), s.ovHive ?? 0)}</label>
        <label>Time of day ${sel('ov-time', OV_TIMES, s.time ?? '')}</label>
      </div>
      <div class="launcher-step">2 · Choose a solo survival game</div>
      <div class="survival-games">
        <button class="survival-game" id="ov-rounds"><img src="${assetUrl('assets/campaign/last-signal.webp')}" alt=""><span><b>Breakwater <em>Last Signal</em></b><small>Solo mission · five rounds and a coastal extraction</small></span><span aria-hidden="true">→</span></button>
        <button class="survival-game" id="ov-hive"><img src="${assetUrl('assets/v3/bug_titan.webp')}" alt=""><span><b>Hive Rounds</b><small>Endless waves · survival with AI squadmates</small></span><span aria-hidden="true">→</span></button>
        <button class="survival-game" id="ov-solo"><img src="${assetUrl('assets/v3/marine_1.webp')}" alt=""><span><b>Overrun</b><small>Hold out as long as you can, or until the time limit you set · with AI squadmates</small></span><span aria-hidden="true">→</span></button>
      </div>
      <p class="hint">Breakwater uses your selected map. The time limit applies to Overrun; AI squadmates and AI enemies are available in Hive Rounds and Overrun. AI enemies play for the hive: they rise as monsters and bosses, use their attacks and keep coming back, stronger as the match goes on. One makes a good fight; three or more are brutal. By default Hive Rounds on El Morro is played at night and Breakwater at sunset.</p>
    </div>`;
  }
  private renderEntry() {
    const ovr = this.settings.mode === 'overrun';
    this.el.innerHTML = `${ovr ? this.ovSoloHtml() + '<div class="launcher-step online-step">3 · Or play online with friends (up to 8, AI squadmates included)</div>' : ''}<div class="mp-entry">
      <button class="btn big go" id="mp-host">🏠 Host a ${this.settings.mode === 'coop' ? 'Co-Op' : ovr ? 'Overrun' : 'Versus'} room</button>
      <div class="mp-join"><input id="mp-code" inputmode="numeric" maxlength="4" placeholder="Code" aria-label="Room code" value="${esc(this.typed)}"><button class="btn big" id="mp-joinb" ${this.joining ? 'disabled' : ''}>${this.joining ? 'Joining…' : 'Join'}</button></div>
      </div><p class="mp-status${this.status.startsWith('⚠') ? ' err' : ''}" id="mp-status" role="status">${esc(this.status)}</p>
      <div id="mp-prog">${this.progHtml()}</div>
      <div class="mp-test"><button class="btn small" id="mp-testb" ${this.testing ? 'disabled' : ''}>🔌 ${this.testing ? 'Testing…' : 'Test connection'}</button><span id="mp-testr">${this.testRes}</span></div>
      <p class="hint">Peer-to-peer (WebRTC, TURN relay fallback). Share the 4-digit code or the link.${this.settings.mode === 'versus' ? '' : ' Friends can also join after the match has started.'} Works on most home/office networks; some strict mobile/corporate NATs can block direct connections.</p>`;
    (this.el.querySelector('#mp-host') as HTMLElement).onclick = () => void this.host();
    if (ovr) {
      const v = (id: string) => (this.el.querySelector('#' + id) as HTMLSelectElement).value;
      const keep = () => { this.settings.map = resolveMapId(v('ov-map')); this.settings.matchMin = +v('ov-min'); this.settings.ovBots = +v('ov-bots'); this.settings.ovHive = +v('ov-foes'); this.settings.time = asTime(v('ov-time')); keepTime('survival', this.settings.time); };
      for (const id of ['ov-map', 'ov-min', 'ov-bots', 'ov-foes', 'ov-time']) (this.el.querySelector('#' + id) as HTMLSelectElement).onchange = keep;
      (this.el.querySelector('#ov-rounds') as HTMLElement).onclick = () => { keep(); this.onSolo?.({ map: this.settings.map, minutes: 0, bots: 0, rounds: true, time: this.settings.time }); };
      (this.el.querySelector('#ov-hive') as HTMLElement).onclick = () => { keep(); this.onSolo?.({ map: this.settings.map, minutes: 0, bots: this.settings.ovBots ?? 0, hive: this.settings.ovHive ?? 0, hiveRounds: true, time: this.settings.time }); };
      (this.el.querySelector('#ov-solo') as HTMLElement).onclick = () => { keep(); this.onSolo?.({ map: this.settings.map, minutes: this.settings.matchMin, bots: this.settings.ovBots ?? 0, hive: this.settings.ovHive ?? 0, time: this.settings.time }); };
    }
    const inp = this.el.querySelector('#mp-code') as HTMLInputElement;
    (this.el.querySelector('#mp-joinb') as HTMLElement).onclick = () => { if (this.joining) return; if (/^\d{4}$/.test(inp.value.trim())) void this.join(inp.value.trim()); else this.setStatus('⚠ Enter the 4-digit room code'); };
    (this.el.querySelector('#mp-testb') as HTMLElement).onclick = () => void this.testConn();
    this.bindProg();
    this.syncNavigation();
    inp.onkeydown = (e) => { if (e.key === 'Enter') (this.el.querySelector('#mp-joinb') as HTMLElement).click(); };
  }
  private joining = false;
  /** join progress (t47): staged status + specific failure with Retry. */
  prog: { code: string; stage: Stage; detail?: string; fail?: { code: FailCode; msg: string } } | null = null;
  private testing = false;
  private testRes = '';
  private progHtml(): string {
    const p = this.prog; if (!p) return '';
    const steps: [Stage, string][] = [['signal', 'Signaling server'], ['room', `Finding room ${p.code}`], ['link', 'Opening connection (direct or relay)']];
    const order: Stage[] = ['signal', 'room', 'link', 'done'];
    const failAt: Stage | null = p.fail ? ({ signal: 'signal', 'not-found': 'room', timeout: p.stage, ice: 'link', webrtc: 'signal' } as Record<string, Stage>)[p.fail.code] ?? p.stage : null;
    const cur = order.indexOf(failAt ?? p.stage);
    const li = steps.map(([st, label], i) => {
      const cls = failAt === st ? 'bad' : i < cur ? 'ok' : i === cur ? 'run' : 'todo';
      const ic = cls === 'bad' ? '✖' : cls === 'ok' ? '✔' : cls === 'run' ? '<i class="spin"></i>' : '○';
      return `<li class="${cls}" data-stage="${st}"><span>${ic}</span>${label}${st === 'link' && p.stage === 'done' && p.detail ? ` — ${p.detail}` : ''}</li>`;
    }).join('');
    const TIPS: Record<FailCode, string> = {
      'not-found': 'Ask the host for the 4 digits: during a match they are on the host\'s pause screen. The host has to have the game open.',
      signal: 'Check your internet. Some school/work Wi-Fi blocks the matchmaking server — try mobile data.',
      ice: 'Try both players on the same Wi-Fi, or switch one player to mobile data / a phone hotspot. Use “Test connection”: if it finds no relay candidates, TURN is blocked on this network.',
      timeout: 'Ask the host to keep the lobby open, then Retry. If it keeps happening, try the same Wi-Fi or mobile data.',
      taken: 'Somebody else has this room open.', full: 'The room already has the maximum number of players.', started: 'Wait for the match to end, or ask the host for a new room.',
      closed: 'The host closed the connection — ask them to reopen the room.', webrtc: 'Use an up-to-date Chrome, Edge, Firefox or Safari.',
    };
    const f = p.fail ? `<div class="mp-fail" data-fail="${p.fail.code}"><b>⚠ ${esc(p.fail.msg)}</b><p>💡 ${TIPS[p.fail.code]}</p><button class="btn small go" id="mp-retry">↻ Retry</button></div>` : '';
    const own = savedRoom('host', p.code), copy = own ? null : savedRoom('guest', p.code), w = this.waiting === p.code;
    const more = this.opening || !(w || (own && p.fail)) ? '' : `<div class="mp-wait"><p>${own ? `This was your room (${howFar(own)}).` : `The host's phone may be locked or loading the page again. We keep trying${copy ? `; if the host is not coming back, go on from ${howFar(copy)} with your copy, and the others can join you with the same code` : ''}.`}</p>${own ? '<button class="btn small go" id="mp-reopen">↩ Open it again</button>' : copy ? '<button class="btn small go" id="mp-take">▶ Carry on without the host</button>' : ''}</div>`;
    return `<ol class="mp-steps">${li}</ol>${w && p.fail?.code !== 'full' ? '' : f}${more}`;
  }
  private renderProg() { const e = this.el.querySelector('#mp-prog'); if (e) { e.innerHTML = this.progHtml(); this.bindProg(); } }
  private bindProg() {
    const code = this.prog?.code, tk = this.el.querySelector('#mp-take') as HTMLElement | null, ro = this.el.querySelector('#mp-reopen') as HTMLElement | null;
    if (tk && code) tk.onclick = () => void this.takeOver(code); if (ro && code) ro.onclick = () => { const s = savedRoom('host', code); if (s) void this.reopen(s); };
    const r = this.el.querySelector('#mp-retry') as HTMLElement | null; if (r && this.prog) { const c = this.prog.code; r.onclick = () => void this.join(c); } }
  /** test hook / UI: show a failure state without a real network failure. */
  showFail(code: FailCode, msg: string, room = '1234', stage: Stage = 'link') { this.prog = { code: room, stage, fail: { code, msg } }; this.status = ''; this.joining = false; this.renderEntry(); }
  async testConn() {
    if (this.navigationLocked) return;
    this.testing = true; this.testRes = 'Gathering network candidates…'; this.renderEntry();
    let html: string;
    try {
      const r = await testIce();
      const lvl = r.relay ? 'green' : r.srflx ? 'yellow' : 'red';
      const say = r.relay ? 'TURN relay works — you should be able to connect from almost any network.'
        : r.srflx ? 'Direct (STUN) only — no relay. Works on most home Wi-Fi, but strict mobile/corporate networks may fail.'
        : 'No public route found — peer-to-peer is likely blocked on this network. Try mobile data or another Wi-Fi.';
      html = `<b class="lvl ${lvl}" data-lvl="${lvl}">●</b> ${say} <small>(host ${r.host} · srflx ${r.srflx} · relay ${r.relay} · ${ICE_LABEL[r.source]} · ${(r.ms / 1000).toFixed(1)} s)</small>`;
    } catch (e) { html = `<b class="lvl red" data-lvl="red">●</b> WebRTC unavailable: ${esc((e as Error).message)}`; }
    this.testing = false; this.testRes = html; this.renderEntry();
  }
  private typed = '';
  private setStatus(s: string) { this.status = s; const e = this.el.querySelector('#mp-status'); if (e) e.textContent = s; this.errorCls(s.startsWith('⚠')); }
  private errorCls(on: boolean) { this.el.querySelector('#mp-status')?.classList.toggle('err', on); }
  get link() { return `${location.origin}${location.pathname}?room=${this.code}`; }

  /** t226: the match we were in: its host may be back any second, so keep knocking. */
  private waiting = ''; private waitT = 0; private tries = 0; private opening = false;
  private stopWaiting() { clearTimeout(this.waitT); this.waiting = ''; this.tries++; this.joining = false; this.trying?.close(); this.trying = null; }
  private trying: NetSession | null = null;
  /** Host again: the same room, the match as it was at the last checkpoint. If a friend took over meanwhile, join them. */
  async reopen(s: RoomSave, ms = 9000) {
    this.stopWaiting(); if (this.navigationLocked) return;
    this.hosting = this.opening = true; this.prog = null; this.status = `Opening room ${s.code} again…`; this.renderEntry();
    const done = () => { this.hosting = this.opening = false; this.syncNavigation(); };
    for (let i = 0; ; i++) {
      const n = new NetSession('host', maxSeats(s.settings.mode));
      try { await n.reopen(s.code, s.tok, ms); }
      catch (e) {
        n.close();
        if (!(e instanceof NetError && e.code === 'taken')) { done(); this.setStatus(`⚠ Could not open the room again: ${(e as Error).message}`); this.prog = { code: s.code, stage: 'signal', fail: { code: 'signal', msg: (e as Error).message } }; this.renderEntry(); return; }
        done(); if (await this.join(s.code, 9000)) { dropRoom('host', s.code); setTabRoom(null); return; }
        if (i >= 6) return; // the server lets a dead host's code go after a minute or so
        this.hosting = this.opening = true; this.prog = null; this.status = `Waiting for room ${s.code} to come free…`; this.renderEntry(); continue;
      }
      done(); this.net = n; this.code = n.code; this.localPid = 0; this.settings = s.settings; this.players = s.players.map((p) => ({ ...p, ready: true, ...(p.pid ? {} : self.card()) }));
      if (s.seats) n.seatList = s.seats; n.oldHost = s.oldHost ?? -1;
      this.hostTab(n); this.resume = s; dropRoom('guest'); setLastRoom(null); this.launch(); return;
    }
  }
  private resume?: RoomSave;
  /** A guest goes on as the host, from the last checkpoint the host sent. */
  async takeOver(code: string) { const s = savedRoom('guest', code); if (s) await this.reopen(asHost(s), 2500); }
  private hostTab(n: NetSession) {
    setTabRoom({ code: n.code, tok: n.tok, settings: this.settings }); history.replaceState(null, '', `?room=${n.code}`);
    // a running match can come back (src/net/room.ts), so guests are only sent away when it can't
    window.addEventListener('beforeunload', () => { if (!this.launched || !savedRoom('host', n.code)) n.bye(); });
  }
  async host(again?: { code: string; tok: string; settings: MpSettings }) {
    if (this.navigationLocked) return;
    if (again) { this.settings = again.settings; this.settings.map = resolveMapId(this.settings.map); this.pickMode(this.settings.mode, true); }
    this.hosting = true; this.syncNavigation();
    const n = new NetSession('host', maxSeats(this.settings.mode));
    this.setStatus('Opening room…');
    try { if (again) await n.reopen(again.code, again.tok).catch(() => n.host()); else await n.host(); this.code = n.code; } catch (e) { this.hosting = false; this.syncNavigation(); this.setStatus(`⚠ Could not open a room: ${(e as Error).message}`); return; }
    this.hosting = false;
    this.net = n; this.localPid = 0;
    this.players = [{ pid: 0, name: 'P1 (host)', ready: true, ...self.card() }];
    n.onJoin = (pid) => { if (this.launched) return; this.players = this.players.filter((p) => p.pid !== pid); this.players.push({ pid, name: `P${pid + 1}`, ready: false, ...n.cards.get(pid) }); this.players.sort((a, b) => a.pid - b.pid); this.setStatus(`${n.cards.get(pid)?.nick || `P${pid + 1}`} joined`); this.pushLobby(); };
    n.onLeave = (pid) => { if (this.launched) return; const was = this.players.find((p) => p.pid === pid)?.nick; this.players = this.players.filter((p) => p.pid !== pid); this.setStatus(`${was || `P${pid + 1}`} left the room`); this.pushLobby(); };
    n.onMsg = (pid, m) => this.hostMsg(pid, m);
    n.onStatus = (s) => { if (!this.launched) this.setStatus(s); };
    this.hostTab(n);
    this.status = 'Room open — share the code or the invite link';
    this.renderLobby();
  }
  async join(code: string, ms = 25000): Promise<boolean> {
    if (this.navigationLocked) return false;
    this.typed = code; const my = ++this.tries; if (this.waiting !== code) { clearTimeout(this.waitT); this.waiting = ''; }
    const n = this.trying = new NetSession('client'); n.want = savedRoom('host', code) ? 0 : savedRoom('guest', code)?.me ?? -1;
    this.status = ''; this.prog = { code, stage: 'signal' };
    n.onStage = (st, d) => { if (!this.prog || this.prog.code !== code) return; this.prog.stage = st; this.prog.detail = d; this.renderProg(); };
    n.onMsg = (_p, m) => this.clientMsg(m);
    n.onLeave = () => { this.status = n.endReason === 'bye' ? '⚠ The host left — the room is closed' : '⚠ Lost connection to the host'; this.net = null; this.renderEntry(); this.errorCls(true); };
    this.joining = true; this.renderEntry(); if (!this.waiting) this.el.querySelector('#mp-prog')?.scrollIntoView({ block: 'center' });
    try { await n.join(code, ms); } catch (e) {
      if (my !== this.tries) return false; this.joining = false; this.trying = null; const er = e as Error;
      this.prog = { code, stage: n.stage, fail: { code: er instanceof NetError ? er.code : 'timeout', msg: er.message } };
      if (code === lastRoom() && er instanceof NetError && er.code === 'started') setLastRoom(null);
      else if ((code === lastRoom() || savedRoom('guest', code)) && er instanceof NetError && er.code !== 'full' && er.code !== 'webrtc') { this.waiting = code; this.waitT = window.setTimeout(() => { if (this.waiting === code && this.prog?.code === code) void this.join(code); }, 4000); }
      this.renderEntry(); return false;
    }
    if (my !== this.tries) { n.close(); return false; }
    this.prog = null; this.waiting = ''; this.trying = null;
    this.joining = false;
    this.net = n; this.code = code;
    history.replaceState(null, '', `?room=${code}`);
    this.status = `Connected to room ${code}${n.route ? ` (${n.route})` : ''}`; return true;
  }
  private hostMsg(pid: number, m: Msg) {
    const p = this.players.find((x) => x.pid === pid); if (!p) return;
    if (m.t === 'ready') { p.ready = !!m.on; this.pushLobby(); }
    else if (m.t === 'who') { const c = readCard(m.who); this.net?.cards.set(pid, c); Object.assign(p, c); this.pushLobby(); }
  }
  private clientMsg(m: Msg) {
    if (m.t === 'welcome') this.localPid = m.pid as number;
    else if (m.t === 'lobby') { const was = this.settings.mode; this.players = m.players as PlayerInfo[]; this.settings = m.settings as MpSettings; this.settings.map = resolveMapId(this.settings.map); if (was !== this.settings.mode || !document.getElementById('room-code')) this.pickMode(this.settings.mode, true); /* not every time: it moves the focus */ this.renderLobby(); }
    else if (m.t === 'start') { this.settings = m.settings as MpSettings; this.settings.map = resolveMapId(this.settings.map); this.players = m.players as PlayerInfo[]; this.launch(); }
  }
  private pushLobby() { this.net?.broadcast({ t: 'lobby', players: this.players, settings: this.settings, code: this.code }); this.renderLobby(); }
  /** Co-op and Survival can start with the host alone: friends come in with the code later. */
  private get canStart() { const n = this.players.length; return n <= maxSeats(this.settings.mode) && (this.settings.mode !== 'versus' || n === 2) && this.players.every((p) => p.ready); }
  renderLobby() {
    this.syncNavigation();
    const box = document.activeElement as HTMLInputElement | null, typing = box?.id === 'lobby-name' ? { v: box.value, at: box.selectionStart ?? 16 } : null; // somebody joining must not eat what you type
    const host = this.net?.role === 'host', s = this.settings;
    const me = this.players.find((p) => p.pid === this.localPid);
    const roleOf = (pid: number) => s.mode !== 'versus' ? '' : (pid === 0) === (s.hostRole === 'defender') ? '🛡 Defender' : '🦠 Invader';
    const sel = (id: string, opts: [string | number, string][], v: string | number) => `<select id="${id}" ${host ? '' : 'disabled'}>${opts.map(([k, t]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    this.el.innerHTML = `<div class="lobby">
      <div class="lobby-code"><span>${s.mode === 'coop' ? '🤝 Co-Op Defense' : s.mode === 'overrun' ? '🪲 Overrun' : '⚔ 1v1 Versus'} · Room</span><b id="room-code">${this.code}</b>
        <button class="btn small" id="copy-link" title="${esc(this.link)}">🔗 Copy invite link</button>${'share' in navigator ? '<button class="btn small" id="share-link">📤 Share</button>' : ''}</div>
      <input class="lobby-link" id="room-link" readonly value="${esc(this.link)}">
      <ul class="lobby-players">${this.players.map((p) => `<li style="--pc:${PCOLORS[p.pid]}"><i></i><b>P${p.pid + 1}</b> ${p.pid === this.localPid ? `<input id="lobby-name" maxlength="16" placeholder="Your name" aria-label="Your name" autocomplete="off" value="${esc(typing?.v ?? friends.name)}">` : esc(readCard(p).nick || PNAMES[p.pid])}${p.pid === 0 ? ' · host' : ''}${p.pid === this.localPid ? ' (you)' : ''} <em>${roleOf(p.pid)}</em><span class="${p.ready ? 'ok' : 'wait'}">${p.ready ? '✔ Ready' : '… not ready'}</span></li>`).join('')}
        ${Array.from({ length: Math.max(0, 2 - this.players.length) }, () => '<li class="empty"><i></i>Waiting for a player…</li>').join('')}</ul>
      ${s.mode === 'versus' ? '' : `<p class="hint">${this.players.length}/${maxSeats(s.mode)} seats taken. Friends can also join after the match starts${s.mode === 'overrun' ? '; they replace an AI squadmate if the team is full' : ''}.</p>`}
      <div class="lobby-settings">${s.mode === 'overrun' ? `
        <label>Map ${sel('set-map', MAPS.filter((m) => OV_MAPS.includes(m.id)).map((m) => [m.id, m.name]), s.map)}</label>
        <label>Match ${sel('set-match', [...OV_LIMITS, [0, '🪲 Hive Rounds']], s.matchMin)}</label>
        <label>AI squadmates ${sel('set-bots', botOpts(MAX_TEAM - this.players.length), Math.min(s.ovBots ?? 0, MAX_TEAM - this.players.length))}</label>
        <label>AI enemies ${sel('set-foes', botOpts(HIVE_AI.max), s.ovHive ?? 0)}</label>
        <label>Time of day ${sel('set-time', OV_TIMES, s.time ?? '')}</label>` : `
        <label>Map ${sel('set-map', MAPS.map((m) => [m.id, m.name]), s.map)}</label>
        <label>Difficulty ${sel('set-diff', DIFFICULTIES.map((d) => [d.id, `${d.icon} ${d.name}`]), s.diff)}</label>
        <label>Starting ¢ ${sel('set-credits', [[400, '400'], [650, '650'], [900, '900'], [1500, '1500'], [3000, '3000']], s.credits)}</label>
        ${s.mode === 'coop' ? `<label>Wave timer ${sel('set-timer', [[0, 'Manual'], [15, '15 s'], [25, '25 s'], [40, '40 s']], s.waveTimer)}</label>`
          : `<label>Match ${sel('set-match', [[4, '4 min'], [6, '6 min'], [8, '8 min'], [12, '12 min']], s.matchMin)}</label><label>Host plays ${sel('set-role', [['defender', '🛡 Defender'], ['invader', '🦠 Invader']], s.hostRole)}</label>`}
        <label>Speed ${sel('set-speed', [[1, '1×'], [2, '2×']], s.speed)}</label>
        <label>Time of day ${sel('set-time', DAY_NIGHT, s.time || 'day')}</label>`}
      </div>
      <div class="row lobby-btns">
        ${host ? '' : `<button class="btn big ${me?.ready ? '' : 'go'}" id="btn-ready">${me?.ready ? '✖ Not ready' : '✔ Ready'}</button>`}
        ${host ? `<button class="btn big go" id="btn-mpstart" ${this.canStart ? '' : 'disabled'}>▶ Start match</button>` : '<span class="hint">The host starts the match</span>'}
        <button class="btn" id="btn-leave">Leave</button>
      </div>
      <p class="mp-status" id="mp-status" role="status">${esc(this.status)}</p></div>`;
    const $ = (id: string) => this.el.querySelector('#' + id) as HTMLElement | null;
    $('copy-link')!.onclick = () => {
      const i = $('room-link') as HTMLInputElement; i.select();
      const ok = () => this.setStatus('✔ Invite link copied — send it to your friends');
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(this.link).then(ok, () => { document.execCommand('copy'); ok(); });
      else { document.execCommand('copy'); ok(); }
    };
    const sh = $('share-link'); if (sh) sh.onclick = () => { navigator.share({ title: 'Balloons of the Frontier', text: `Join my room ${this.code}`, url: this.link }).catch(() => {}); };
    $('btn-leave')!.onclick = () => { if (this.net?.role === 'host') { this.net.bye(); setTabRoom(null); } const n = this.net; setTimeout(() => { n?.close(); location.href = location.pathname; }, 150); };
    const nm = $('lobby-name') as HTMLInputElement | null; if (nm) {
      const save = () => { if (nm.value.trim() === friends.name) return; friends.name = nm.value; const c = self.card(); if (me) Object.assign(me, c); if (host) this.net?.broadcast({ t: 'lobby', players: this.players, settings: this.settings, code: this.code }); else this.net?.send(0, { t: 'who', who: c }); };
      nm.oninput = save; if (typing) { nm.focus({ preventScroll: true }); nm.setSelectionRange(typing.at, typing.at); }
    }
    const rd = $('btn-ready'); if (rd) rd.onclick = () => { const on = !me?.ready; if (me) me.ready = on; this.net?.send(0, { t: 'ready', on }); this.renderLobby(); };
    const st = $('btn-mpstart'); if (st) st.onclick = () => { if (!this.canStart) return; for (const p of this.players) this.net!.send(p.pid, { t: 'start', settings: this.settings, players: this.players }); this.launch(); };
    if (host) {
      const bind = (id: string, k: keyof MpSettings, num = false) => { const e = $(id) as HTMLSelectElement | null; if (e) e.onchange = () => { (this.settings as unknown as Record<string, unknown>)[k] = num ? +e.value : e.value; if (k === 'map') this.settings.map = resolveMapId(this.settings.map); this.pushLobby(); }; };
      bind('set-map', 'map'); bind('set-diff', 'diff'); bind('set-credits', 'credits', true); bind('set-timer', 'waveTimer', true); bind('set-match', 'matchMin', true); bind('set-role', 'hostRole'); bind('set-speed', 'speed', true); bind('set-bots', 'ovBots', true); bind('set-foes', 'ovHive', true); bind('set-time', 'time');
    }
  }
  private launch() {
    if (!this.net) return;
    this.launched = true;
    this.settings.ovBots = Math.max(0, Math.min(this.settings.ovBots ?? 0, MAX_TEAM - this.players.length));
    // from here Sync takes care of who drops, comes back or joins late (Versus: only the two who started)
    if (this.net.role === 'host') this.net.lockSlots(this.players.map((p) => p.pid), this.settings.mode !== 'versus');
    this.onStart({ net: this.net, settings: { ...this.settings, map: resolveMapId(this.settings.map) }, players: this.players.map((p) => ({ ...p })), localPid: this.localPid, resume: this.resume });
  }
}

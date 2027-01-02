// Entry point: boot assets, map select, input handling, main loop, test hooks.
import { SCALE } from './core/scale';
import { FLIGHT } from './data/units';
import { fusionFee } from './data/fusion';
import { openComboGuide } from './ui/ComboGuide';
import { rankPlate } from './ui/record';
import { defenseRecord, takeAgain } from './ui/service';
import { ELEM_TUNE } from './systems/Elements';
import { canSee, blockers as losBlockers } from './systems/LineOfSight';
import './style.css';
import './ui/polish.css';
import { startMenu, menuSfx } from './ui/mainMenu';
import { steadyPage, guardMatch } from './ui/phone';
import { startBack, backArmed } from './ui/back';
import { showLoading } from './ui/loading';
import { Game, TOWER_MAX } from './game/Game';
import { Renderer, dmgTextPx, type ViewState } from './render/Renderer';
import { Hud } from './ui/Hud';
import { loadSprites, loadMapImage, mapThumb, IMG } from './render/sprites';
import { assetUrl } from './assetUrl';
import { PLAYABLE_MAPS, DEFAULT_MAP, resolveMap, resolveMapId } from './data/maps';
import { validateAll, towerPower } from './data/validate';
import { PATHS, upKey, upCount } from './data/paths';
import { discovered, isDiscovered } from './data/recipes';
import { PROX, updateProximity } from './systems/Proximity';
import { RAGE, CRIT, OVERLOAD, KNOCK, overloadCost } from './systems/Boosts';
import { DEATH_TUNE } from './systems/Deaths';
import { pickTarget } from './systems/TargetingSystem';
import { dist } from './core/math';
import type { AbilityId, Formation, Stance, TargetingMode, Vec } from './core/types';
import { get2dSfxDiagnostics, playEnemyDeath, playGameCue, reset2dSfxDiagnostics, set2dSfxSettings, unlock2dSfx, type EnemyDeathSound, type GameCue } from './audio/sfx2d';
import type { Squad } from './entities/Unit';
import type { Garrisonable } from './entities/Garrison';
import { towerById, TOWERS } from './data/towers';
import { DIFFICULTIES, difficultyById, type DifficultyId } from './data/difficulty';
import { Tutorial, TUTORIAL_KEY } from './ui/Tutorial';
import { ENEMIES } from './data/enemies';
import { Lobby, type MpStart } from './ui/Lobby';
import { Sync } from './net/Sync';
import { NetHud } from './ui/NetHud';
import { NetBox } from './ui/NetBox';
import { setLastRoom } from './net/Net';
import { dropRoom, setTabRoom } from './net/room';
import { friends } from './net/friends';
import { setupFriends } from './ui/Friends';
import { maxSeats } from './core/players';
import type { PingKind, Sfx3dName } from './game/Game';
import { SoundScout } from './audio/scout';
import { music, musicButton, MUSIC_NAMES } from './audio/music';
import { getVolume, setChannelVolume, onVolumeChange } from './audio/volumes';
import { openAudio } from './ui/AudioMenu';
import { installConsoleCapture, watchForCrash, setReportHooks, last as reportLast, capturePng, logEvent, setReportContext, openBugReport, flushQueue, queued, buildReport, submit, issueUrl, reportText, transport, cooldownLeft, BUILD, type ReportCategory } from './ui/BugReport';
import { PauseMenu, phone } from './ui/PauseMenu';
import { pad, BTN, startGamepad, activeModal, padFocus } from './ui/Gamepad';
import { Overrun } from './overrun/Overrun';
import { ReturnFP } from './ui/ReturnFP';
import { OverrunUI } from './overrun/OverrunUI';
import { OV_DEFAULT_MIN } from './overrun/data';
import type { Unit } from './entities/Unit';
import type { Enemy } from './entities/Enemy';
/** t78 Overrun (single player / offline): map, match length, AI squadmates. */
export interface OvStart { rounds?: boolean; hiveRounds?: boolean; map: string; minutes: number; bots: number; hive?: number; time?: DayTime }
import { DAY_NIGHT, asTime, keepTime, lastTime, type DayTime } from './data/daytime';
import { readSave, writeSave, clearSave, applySave, snapshot, type SaveData } from './game/Save';
installConsoleCapture(); try { watchForCrash(); } catch { /* no storage */ }

const LS = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } } };

declare global { interface Window { __game?: ReturnType<typeof testHooks>; __lobby?: Lobby } }

async function boot() {
  startGamepad(); startBack(); steadyPage();
  // the music starts with the first tap or key, in the menu already, and follows the volume button
  music.enableSong(assetUrl('assets/music/sebastian-song.mp3'));
  const applyVolumes = () => {
    const effects = getVolume('sfx') / 100;
    menuSfx.setVolume(effects); set2dSfxSettings({ muted: effects <= 0, volume: effects });
    music.setVolume(getVolume('music') / 100);
    if (effects <= 0) try { window.speechSynthesis?.cancel(); } catch { /* no speech */ }
  };
  applyVolumes(); onVolumeChange(applyVolumes); music.listen();
  document.getElementById('btn-menu-music')!.onclick = () => openAudio();
  { const b = document.getElementById('btn-music')!; musicButton(b, () => '♫'); music.onChange(() => { const n = MUSIC_NAMES[music.level] + (music.playing ? ', playing' : ''); b.classList.toggle('on', music.level > 0); b.classList.toggle('hushed', music.level === 0); b.title = `Music: ${n.toLowerCase()} (click for on, soft or off)`; b.setAttribute('aria-label', `Music: ${n}`); }); }
  for (const id of ['topbar', 'layout', 'bottombar']) document.getElementById(id)!.inert = true;
  // Dev-time upgrade-rule validation (also enforced in `npm run build`).
  const issues = validateAll();
  if (issues.length) { console.warn(`[validate] ${issues.length} data issue(s):`); for (const i of issues) console.warn('  ' + i); }
  const menu = document.getElementById('maps')!;
  for (const m of PLAYABLE_MAPS) {
    const b = document.createElement('button');
    b.className = 'map-pick'; b.dataset.map = m.id;
    b.innerHTML = `<img src="${assetUrl(mapThumb(m.image))}" alt="" fetchpriority="high"><span>${m.name}</span>`;
    b.onclick = () => start(m.id, diff);
    menu.appendChild(b);
  }
  // Menu cards first (their small thumbnails go out ahead), then everything else in the background: game sprites (~3 MB) and full map art keep loading while the player picks a mode;
  // start() waits for the sprites only if someone clicks before they land.
  spritesReady = loadSprites(PLAYABLE_MAPS.map((m) => m.image), false).then(() => { spritesDone = true; });
  // Difficulty select (remembered). Medium is the default so a bare map click = Medium.
  const qs = new URLSearchParams(location.search);
  let diff = (qs.get('diff') ?? LS.get('bof.difficulty') ?? 'medium') as DifficultyId;
  if (!DIFFICULTIES.some((d) => d.id === diff)) diff = 'medium';
  const dEl = document.getElementById('diffs')!;
  const paint = () => { for (const b of Array.from(dEl.children) as HTMLElement[]) b.classList.toggle('on', b.dataset.diff === diff); };
  for (const d of DIFFICULTIES) {
    const b = document.createElement('button'); b.className = 'diff-pick'; b.dataset.diff = d.id;
    b.innerHTML = `${d.icon} <b>${d.name}</b><small>${d.waves} waves · ${d.blurb}</small>`;
    b.onclick = () => { diff = d.id; LS.set('bof.difficulty', diff); paint(); };
    dEl.appendChild(b);
  }
  paint();
  // t215: day or night (remembered; ?time=night on a link wins)
  soloTime = asTime(qs.get('time')) || lastTime('defense') || 'day';
  const tEl = document.getElementById('times')!;
  const paintT = () => { for (const b of Array.from(tEl.children) as HTMLElement[]) { const on = b.dataset.time === soloTime; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } for (const t of ['morning', 'sunset', 'night']) menu.classList.toggle('at-' + t, soloTime === t); };
  for (const [id, label] of DAY_NIGHT) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'time-pick'; b.dataset.time = id; b.textContent = label;
    b.onclick = () => { soloTime = id; keepTime('defense', id); paintT(); };
    tEl.appendChild(b);
  }
  paintT();
  document.getElementById('btn-menu-bug')!.onclick = () => openBugReport();
  document.getElementById('btn-gfx')!.onclick = () => void import('./ui/GraphicsMenu').then((m) => m.openGraphics());
  document.getElementById('btn-combos')!.onclick = () => openComboGuide();
  { const b = document.getElementById('btn-layout')!; b.hidden = !phone(); b.onclick = () => void import('./ui/touchEditor').then((m) => m.openTouchEditor()); } // t228
  // t55: Continue the autosaved single-player match (co-op / versus are not saved)
  const sv = readSave();
  if (sv) {
    const m = resolveMap(sv.map), d = DIFFICULTIES.find((x) => x.id === sv.diff);
    const box = document.createElement('div'); box.id = 'continue-box'; box.className = 'continue-box';
    box.innerHTML = `<button id="btn-continue" class="btn continue" type="button"><b>Continue</b><span>${m.name.split(',')[0]} · ${d?.name ?? sv.diff} · Wave ${sv.wave + 1}</span></button>
      <button id="btn-discard" class="btn small" type="button" title="Delete this save" aria-label="Delete this save">✕</button>
      <div class="cont-hint">Autosaved ${new Date(sv.at).toLocaleString()} · single player only, co-op and versus matches are not saved</div>`;
    document.getElementById('continue-slot')!.appendChild(box);
    document.getElementById('btn-continue')!.onclick = () => start(sv.map, sv.diff, false, undefined, sv);
    document.getElementById('btn-discard')!.onclick = () => { if (window.confirm('Delete your saved tower defense match?')) { clearSave(); box.remove(); } };
  }
  setTimeout(() => { void flushQueue().then((n) => { if (n) console.info(`[report] sent ${n} queued report(s)`); }); }, 1500);
  document.getElementById('btn-tutorial')!.onclick = () => { LS.set(TUTORIAL_KEY, '0'); start(DEFAULT_MAP, diff, true); };
  // Single Player / Co-Op Defense / 1v1 Versus on the main menu; ?room=1234 invite links auto-join.
  window.__lobby = new Lobby((mp) => start(mp.settings.map, mp.settings.diff, false, mp), (o) => start(o.map, 'medium', false, undefined, undefined, o));
  const side = document.createElement('div'); side.className = 'brand-side'; document.getElementById('menu-title')!.closest('.launcher-brand')!.append(side); side.append(rankPlate('menu-rank'));
  const lob = window.__lobby as Lobby, mapOf = (id: string) => PLAYABLE_MAPS.find((m) => m.id === id)?.name ?? '';
  friends.doing = () => lob.net && lob.code ? { at: 'lobby', mode: modeName(lob.settings), map: mapOf(lob.settings.map), far: '', room: lob.code, n: lob.players.length, max: maxSeats(lob.settings.mode) } : { at: 'menu', mode: '', map: '', far: '', room: '', n: 0, max: 0 };
  setupFriends({ join: (r) => lob.joinFriend(r), canJoin: () => lob.idle, room: () => (lob.net ? lob.code : '') }, side);
  const q = qs.get('map'), again = qs.has('room') ? null : takeAgain(); // t212: "Play again" on a survival end screen
  startMenu(!!again || !!q || qs.has('room') || qs.has('mission') || qs.has('friend')); // t277
  if (again) { const map = resolveMapId(again.map); start(map, 'medium', false, undefined, undefined, { ...again, map }); return; }
  if (qs.get('mission') === 'last-signal' && !qs.has('room')) {
    const map = resolveMapId(q ?? 'morro');
    start(map, 'medium', false, undefined, undefined, { map, rounds: true, minutes: 0, bots: 0, time: asTime(qs.get('time')) });
  } else if (q && !qs.has('room')) start(resolveMapId(q), diff);
}

/** t227: how a mode is called in the friends list */
const modeName = (s: { mode: string; matchMin: number }, solo = false) => (s.mode === 'versus' ? '1v1 Versus' : s.mode === 'overrun' ? (s.matchMin === 0 ? 'Hive Rounds' : 'Overrun') : solo ? 'Tower Defense' : 'Co-Op Defense');
/** tower defense alone: the picked time of day */
let soloTime: DayTime = 'day';
let spritesReady: Promise<void> = Promise.resolve();
let spritesDone = false;
let startQueued = false;
function start(...args: Parameters<typeof startNow>) {
  if (spritesDone) return startNow(...args);
  if (startQueued) return;
  startQueued = true;
  document.getElementById('menu')!.inert = true;
  const hide = showLoading();
  void spritesReady.then(() => { hide(); startQueued = false; startNow(...args); });
}
function startNow(mapId: string, diffId: DifficultyId = 'medium', forceTutorial = false, mp?: MpStart, resume?: SaveData, ovs?: OvStart) {
  document.getElementById('menu')!.classList.remove('show');
  for (const id of ['topbar', 'layout', 'bottombar']) document.getElementById(id)!.inert = false;
  const map = resolveMap(mapId);
  void loadMapImage(map.image); // already in flight from boot; this is a no-op unless the map was not preloaded
  if (resume && resume.map !== map.id) resume = undefined; // hidden/unknown save: start El Morro fresh, do not crash
  if (mp && mp.settings.map !== map.id) mp.settings.map = map.id;
  if (ovs && ovs.map !== map.id) ovs.map = map.id;
  const g = new Game(map, difficultyById(diffId));
  g.dayTime = asTime(mp ? mp.settings.time : ovs ? ovs.time : resume ? resume.time : forceTutorial ? 'day' : soloTime); // t215
  // t135: co-op host loads the first-person AI when a remote player possesses something (the local view loads it via Possess)
  let fpLoading = false;
  g.fpWanted = () => { if (fpLoading) return; fpLoading = true; void import('./fps/fpai').then((m) => m.startFpAi(g)).catch(() => {}).finally(() => { fpLoading = false; }); };
  // t78 Overrun: first-person survival vs the hive (solo/offline or over the co-op netcode)
  const ovMode = !!ovs || mp?.settings.mode === 'overrun';
  if (ovMode) g.mode = 'overrun';
  // Multiplayer: host-authoritative sync (single player never creates it)
  const sync = mp ? new Sync(g, mp.net, mp.settings, mp.players, mp.localPid, mp.resume) : null;
  const ov = ovMode ? new Overrun(g, mp
    ? { minutes: mp.settings.matchMin ?? OV_DEFAULT_MIN, bots: mp.settings.ovBots ?? 0, hive: mp.settings.ovHive ?? 0, humans: mp.players.map((p) => p.pid), localPid: mp.localPid }
    : { rounds: ovs!.rounds, hiveRounds: ovs!.hiveRounds, minutes: ovs!.minutes, bots: ovs!.bots, hive: ovs!.hive, humans: [0], localPid: 0 }) : null;
  if (ov && !mp) g.waves.start = () => false;
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const view: ViewState = { placing: null, deploying: null, hoverCell: null, mouse: null, selTower: null, selSquad: null, selBuilding: null, selPad: null, power: null, rallyFor: null,
    selSquads: [], box: null, boxMode: false, queueMode: false, patrolMode: false, patrolPts: [], showFps: false };
  // WebAudio SFX (unlocked on first input); the counter lets the e2e verify cues fire headless.
  const sfx = menuSfx, sfxCount: Record<string, number> = {};
  // 2026-11-24: world sounds with a position (pops, blasts, zaps) play positionally while in first person
  const SFX3D = new Set<string>(['pop', 'splat', 'explosion', 'smash', 'zap', 'boss', 'mac', 'laser', 'hypno', 'emp', 'fuse']);
  g.sfxHook = (n, x, y) => {
    sfxCount[n] = (sfxCount[n] ?? 0) + 1;
    // Keep the existing wave cue count for e2e_t55, but play the richer 2D wave-start.
    if (n === 'wave') { playGameCue('wave-start'); return; }
    if (x != null && y != null && SFX3D.has(n) && sfx.at3d(n as Sfx3dName, x, y, n === 'mac' ? 0.5 : 1.2)) return;
    sfx.play(n);
  };
  g.sfx3d = (n, x, y, lift, own) => sfx.at3d(n, x, y, lift, own);
  g.noiseHook = (n, x, y, o) => { if (x != null && y != null && sfx.at3d(n, x, y, o?.lift, o?.own, o?.k, o?.rate)) return; sfx.map(n, x, y, o?.k, o?.rate); };
  g.sfx2dFire = (_type, tier = 0, voice, x, y) => sfx.map(voice ?? 'dart', x, y, 1 + 0.06 * tier);
  g.sfx2dDeath = (kind) => playEnemyDeath(kind as EnemyDeathSound);
  g.sfx2dCue = (kind) => playGameCue(kind as GameCue);
  // t101: first-person weapon/foley audio (counted like sfxCount so the e2e can verify it headless)
  const fpCount: Record<string, number> = {}; let engineOn = 0, ambCalls = 0, ambH = 0;
  g.fpAudio = { shot: (n, k) => { fpCount[n] = (fpCount[n] ?? 0) + 1; sfx.fp(n, k); }, engine: (on, speed, heavy) => { engineOn = on ? (heavy ? 2 : 1) : 0; sfx.engine(on, speed, heavy); },
    ambient: (kind, h, near, night) => { ambCalls++; ambH = h; sfx.ambient(kind, h, near, night); }, crashes: () => sfx.crashes, listener: (l) => sfx.listen(l), bus: () => sfx.bus(), at3d: (n, x, y, lift) => { sfx.at3d(n, x, y, lift ?? 0.6); } };
  // Voice lines ("Orders received!", "Moving out!", "Under attack!") via speechSynthesis; toggle 🗣.
  let voiceOn = LS.get('bof.voice') !== '0', lastVoice = 0, lastLine = '';
  const voiceLog: string[] = [];
  const vBtn = document.getElementById('btn-voice');
  const syncVoice = () => { if (vBtn) { vBtn.classList.toggle('on', voiceOn); vBtn.textContent = voiceOn ? '🗣' : '🔇'; vBtn.title = `Unit voice lines: ${voiceOn ? 'on' : 'off'}`; } };
  vBtn?.addEventListener('click', () => { voiceOn = !voiceOn; LS.set('bof.voice', voiceOn ? '1' : '0'); syncVoice(); if (!voiceOn) try { speechSynthesis.cancel(); } catch { /* */ } });
  syncVoice();
  g.voiceHook = (line) => {
    const now = performance.now();
    if (now - lastVoice < 2500 || (line === lastLine && now - lastVoice < 8000)) return;
    lastVoice = now; lastLine = line; voiceLog.push(line);
    if (!voiceOn || sfx.muted) return;
    try { const u = new SpeechSynthesisUtterance(line); u.rate = 1.15; u.pitch = 0.8; u.volume = 0.8 * Math.min(1, sfx.volume / 0.35); speechSynthesis.speak(u); } catch { /* no TTS */ }
  };
  // t55: quick sound-effects steps 🔇/🔈/🔉/🔊, synchronized with the Sound effects slider.
  const VOLS = [0, 0.15, 0.35, 0.7], VICONS = ['🔇', '🔈', '🔉', '🔊'];
  const sBtn = document.getElementById('btn-sfx');
  const soundVolume = () => getVolume('sfx') / 100;
  const syncVol = () => {
    const v = soundVolume(), vi = v <= 0 ? 0 : v <= 0.15 ? 1 : v < 0.7 ? 2 : 3;
    if (sBtn) { sBtn.textContent = VICONS[vi]; sBtn.title = `Sound effects: ${v > 0 ? Math.round(v * 100) + '%' : 'muted'} (click to change)`; sBtn.classList.toggle('on', v > 0); }
  };
  const cycleVolume = () => {
    const v = soundVolume(), next = VOLS.find((x) => x > v + 0.001) ?? 0;
    LS.set('bof.vol', String(next)); sfx.unlock(); setChannelVolume('sfx', next * 100);
    if (next > 0) sfx.play('select');
    return next;
  };
  sBtn?.addEventListener('click', cycleVolume);
  const stopVolumeSync = onVolumeChange(() => { if (sBtn && !sBtn.isConnected) stopVolumeSync(); else syncVol(); });
  g.fpAudio.volume = soundVolume;
  g.fpAudio.cycleVolume = cycleVolume;
  syncVol();
  g.bus.on('wave', (e) => { if (e.active) g.sfx('wave', g.hq.x, g.hq.y); else playGameCue('wave-end'); });
  g.bus.on('gameover', (e) => g.sfx(e.won ? 'victory' : 'defeat', g.hq.x, g.hq.y));
  const unlock = () => { sfx.unlock(); unlock2dSfx(); sfx.warm(); };
  window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
  const r = new Renderer(canvas, g);
  // what the player hears of the world: the middle of the map view, or the ears of whoever they are playing
  sfx.mapEar = () => { const a = r.screenToWorld(0, 0), b = r.screenToWorld(r.vw, r.vh); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, hw: Math.max(1, (b.x - a.x) / 2), hh: Math.max(1, (b.y - a.y) / 2) }; };
  const scout = new SoundScout(g, () => { const l = sfx.ear; if (l) return { x: l.x / l.S, y: l.z / l.S, r: 45 / l.S, fp: true }; const m = sfx.mapEar!(); return { x: m.x, y: m.y, r: Math.hypot(m.hw, m.hh) * 1.1, fp: false }; }, (l) => sfx.loops(l));
  music.scene = () => ({ paused: g.paused, fp: !!sfx.ear, over: g.state !== 'playing', loud: sfx.mix?.loud() ?? 0 });
  const hud = new Hud(g, view, document.body);
  const btnBuild = document.getElementById('btn-mode-build'), btnTroops = document.getElementById('btn-mode-troops'), btnPowers = document.getElementById('btn-mode-powers'), btnDock = document.getElementById('btn-dock');
  const compactUi = () => window.matchMedia('(max-width: 820px), (max-height: 500px) and (max-width: 1100px)').matches;
  const syncDockBtn = () => {
    if (!btnDock) return;
    const open = !document.body.classList.contains('dock-collapsed');
    btnDock.textContent = open ? '▾' : '▴';
    btnDock.setAttribute('aria-expanded', String(open));
    btnDock.title = open ? 'Collapse the drawer' : 'Expand the drawer';
  };
  const setMode = (mode: 'build' | 'troops' | 'powers', opts?: { keepCollapsed?: boolean }) => {
    document.body.classList.toggle('mode-build', mode === 'build');
    document.body.classList.toggle('mode-troops', mode === 'troops');
    document.body.classList.toggle('mode-powers', mode === 'powers');
    if (!opts?.keepCollapsed) document.body.classList.remove('dock-collapsed');
    btnBuild?.classList.toggle('on', mode === 'build');
    btnTroops?.classList.toggle('on', mode === 'troops');
    btnPowers?.classList.toggle('on', mode === 'powers');
    syncDockBtn();
  };
  btnBuild?.addEventListener('click', () => setMode('build'));
  btnTroops?.addEventListener('click', () => setMode('troops'));
  btnPowers?.addEventListener('click', () => setMode('powers'));
  btnDock?.addEventListener('click', () => { document.body.classList.toggle('dock-collapsed'); syncDockBtn(); });
  if (compactUi()) setMode('build', { keepCollapsed: document.body.classList.contains('dock-collapsed') });
  window.matchMedia('(max-width: 820px)').addEventListener('change', () => { if (compactUi() && !document.body.classList.contains('mode-build') && !document.body.classList.contains('mode-troops') && !document.body.classList.contains('mode-powers')) setMode('build'); });
  window.matchMedia('(max-height: 500px) and (max-width: 1100px)').addEventListener('change', () => { if (compactUi() && !document.body.classList.contains('mode-build') && !document.body.classList.contains('mode-troops') && !document.body.classList.contains('mode-powers')) setMode('build'); });
  if (!mp && resume) { applySave(g, resume); g.toast(`Resumed at wave ${resume.wave + 1}`, '#9ff7b0'); }
  if (!mp && !ov) g.spawnFreeCollector(0);
  // t55 autosave (single player): every wave end + when the page is hidden; a finished match clears it
  if (!mp && !ov) {
    g.bus.on('wave', (e) => { if (!e.active) writeSave(g, diffId); });
    g.bus.on('gameover', () => clearSave());
    const hide = () => { if (g.state === 'playing' && (g.waves.index > 0 || g.towers.length > 0)) writeSave(g, diffId); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hide(); });
    window.addEventListener('pagehide', hide);
  }
  friends.looking = false; document.getElementById('friends-box')?.remove(); document.querySelectorAll('.fr-pop').forEach((e) => e.remove()); // t227: from here the game only answers
  friends.doing = () => {
    const over = g.state !== 'playing' && !ov, mode = ov?.rounds ? 'Breakwater' : modeName({ mode: ov ? 'overrun' : mp ? mp.settings.mode : 'coop', matchMin: ov?.hiveRounds ? 0 : -1 }, !mp);
    const far = ov ? (ov.phase === 'done' ? 'just finished' : ov.hiveRounds ? `round ${Math.max(1, ov.round)}` : ov.rounds ? '' : `${Math.max(1, Math.ceil((ov.endless ? ov.elapsed : ov.total - ov.timeLeft) / 60))} min in`) : over ? 'just finished' : `wave ${g.waves.active ? g.waves.current : g.waves.index + 1}`;
    const open = !!sync && mp!.settings.mode !== 'versus' && !over && ov?.phase !== 'done';
    return { at: sync ? 'match' : 'solo', mode, map: map.name, far, room: open ? sync!.net.code : '', n: sync ? sync.players.length : 1, max: sync ? maxSeats(mp!.settings.mode) : 1 };
  };
  if (sync) { // t234: "Recently played with"
    const meet = () => friends.met(sync.players.filter((p) => p.pid !== sync.localPid).map((p) => ({ nick: p.nick ?? '', code: p.code ?? '' })), [friends.doing().mode, map.name].filter(Boolean).join(' · '));
    sync.onPlayers = meet; meet(); setInterval(() => { if (g.state === 'playing' && ov?.phase !== 'done') meet(); }, 60000);
  }
  backArmed(() => !!(view.placing || view.deploying || view.power || view.rallyFor || view.patrolMode || view.queueMode));
  guardMatch(() => g.state === 'playing' && ov?.phase !== 'done', mp ? null : () => { g.paused = true; });
  const pauseMenu = new PauseMenu(g, () => { if (g.netPause) g.netPause(false); else g.paused = false; });
  document.getElementById('btn-bug')!.onclick = () => openBugReport();
  logEvent(`start map=${mapId} diff=${diffId} mode=${mp ? mp.settings.mode : 'solo'}`);
  g.bus.on('wave', (e) => logEvent(`wave ${e.wave}/${e.total} ${e.active ? 'started' : 'cleared'} hq=${Math.ceil(g.hq.health.hp)} cash=${Math.floor(g.res.credits)}`));
  g.bus.on('gameover', (e) => logEvent(`gameover won=${e.won} wave=${g.waves.index}`));
  g.bus.on('toast', (e) => logEvent(`toast ${e.text}`));
  if (sync && !sync.isHost) { const box = new NetBox(sync.net.code); sync.onEvent = (ev) => { box.on(ev); }; g.bus.on('gameover', () => { setLastRoom(null); dropRoom('guest'); }); }
  if (!ov) { const role = () => (mp?.settings.mode === 'versus' ? sync!.localRole as 'defender' | 'invader' : null); (window as unknown as { __record?: unknown }).__record = defenseRecord(g, { easy: 0.8, medium: 1, hard: 1.4, impoppable: 1.8 }[diffId], role); }
  const netHud = sync && !ov ? new NetHud(g, sync) : null;
  window.addEventListener('resize', () => r.resize());
  new ResizeObserver(() => r.resize()).observe(canvas);
  // Start zoomed out on the whole battlefield, then the player can dive in.
  r.cam.zoom = r.minZoom; r.clamp();
  // On a narrow portrait screen the whole map would be a thin strip: open on the
  // base at a height-fit zoom instead (pinch out / minimap still show everything).
  if (r.vw < 700 && r.vh > r.vw) r.focus(g.hq.x - r.vw / (2 * (r.vh / g.map.height)) + 120, g.hq.y, r.vh / g.map.height);

  // ------------------------------------------------------------ input
  // Mouse: left-click selects / commands, LEFT-DRAG box-selects troops (smooth box,
  // corner brackets, select chirp), right-click = move / garrison (Shift queues),
  // right- or middle-drag pans, wheel zooms. Touch: tap = click, one-finger drag pans
  // (or box-selects when the ⬚ Select mode button is on), long-press (500 ms) queues
  // a waypoint, two fingers pinch-zoom. WASD / arrows / screen edges pan.
  const local = (ev: { clientX: number; clientY: number }) => { const b = canvas.getBoundingClientRect(); return { x: ev.clientX - b.left, y: ev.clientY - b.top }; };
  const toMap = (ev: { clientX: number; clientY: number }): Vec => { const l = local(ev); return r.screenToWorld(l.x, l.y); };
  type Ptr = { x: number; y: number; sx: number; sy: number; moved: boolean; button: number; touch: boolean; box: boolean; lp: number; long: boolean };
  const ptrs = new Map<number, Ptr>();
  let pinch: { d: number; zoom: number } | null = null, edge: { x: number; y: number } | null = null;
  canvas.style.touchAction = 'none';
  const busy = () => !!(view.placing || view.deploying || view.power || view.rallyFor);
  canvas.addEventListener('pointerdown', (ev) => {
    const l = local(ev), touch = ev.pointerType !== 'mouse';
    // Multiplayer pings: Alt+Click (desktop) or long-press with nothing selected (touch)
    if (netHud && ev.altKey && !touch) { netHud.openPing(l.x, l.y, toMap(ev)); ev.preventDefault(); return; }
    const pt: Ptr = { x: l.x, y: l.y, sx: l.x, sy: l.y, moved: false, button: ev.button, touch, box: false, lp: 0, long: false };
    ptrs.set(ev.pointerId, pt);
    canvas.setPointerCapture?.(ev.pointerId);
    if (ptrs.size === 2) { for (const q of ptrs.values()) { clearTimeout(q.lp); q.box = false; } view.box = null; const [p1, p2] = [...ptrs.values()]; pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1, zoom: r.cam.zoom }; }
    if (netHud && touch && ptrs.size === 1 && !view.selSquads.length && !busy()) {
      const at = toMap(ev);
      pt.lp = window.setTimeout(() => { if (pt.moved || ptrs.size !== 1) return; pt.long = true; navigator.vibrate?.(20); netHud.openPing(l.x, l.y, at); }, 550);
    }
    if (touch && ptrs.size === 1 && view.selSquads.length && !busy()) {
      const at = toMap(ev);
      pt.lp = window.setTimeout(() => {
        if (pt.moved || ptrs.size !== 1) return;
        pt.long = true; navigator.vibrate?.(20);
        if (view.patrolMode) view.patrolPts.push(at); else g.moveGroup(view.selSquads, at, true);
        g.sfx('command'); hud.refresh(true);
      }, 500);
    }
  });
  canvas.addEventListener('pointermove', (ev) => {
    const l = local(ev), p = r.screenToWorld(l.x, l.y);
    if (ev.pointerType === 'mouse') {
      view.mouse = p; view.hoverCell = hover(p); edge = l;
      // energy orbs and credit crates collect on hover (scrap needs infantry to gather it)
      const rr = 30 / Math.max(0.5, r.cam.zoom);
      for (const pk of g.pickups) if (pk.alive && pk.kind !== 'scrap' && Math.abs(pk.x - p.x) < rr && Math.abs(pk.y - p.y) < rr && dist(pk, p) < rr) { pk.collect(g, 1, 'hover'); g.stats.hover++; }
    }
    const pt = ptrs.get(ev.pointerId); if (!pt) return;
    if (ptrs.size >= 2 && pinch) {
      pt.x = l.x; pt.y = l.y; pt.moved = true;
      const [p1, p2] = [...ptrs.values()], d = Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1;
      const cx = (p1.x + p2.x) / 2, cy = (p1.y + p2.y) / 2;
      r.zoomAt(cx, cy, (pinch.zoom * (d / pinch.d)) / r.cam.zoom);
      return;
    }
    const dx = l.x - pt.x, dy = l.y - pt.y;
    if (!pt.moved && Math.hypot(l.x - pt.sx, l.y - pt.sy) > (pt.touch ? 10 : 6)) {
      pt.moved = true; clearTimeout(pt.lp);
      // decide drag kind once: box-select or pan
      pt.box = !busy() && ((!pt.touch && pt.button === 0) || (pt.touch && view.boxMode));
      if (pt.box) { const a = r.screenToWorld(pt.sx, pt.sy); view.box = { x0: a.x, y0: a.y, x1: p.x, y1: p.y }; }
    }
    if (pt.moved) {
      if (pt.box && view.box) { view.box.x1 = p.x; view.box.y1 = p.y; }
      else r.pan(-dx, -dy);
    }
    pt.x = l.x; pt.y = l.y;
    if (ev.pointerType !== 'mouse') { view.mouse = p; view.hoverCell = hover(p); }
  });
  const up = (ev: PointerEvent) => {
    const pt = ptrs.get(ev.pointerId); ptrs.delete(ev.pointerId);
    if (pt) clearTimeout(pt.lp);
    if (ptrs.size < 2) pinch = null;
    if (!pt || ev.type === 'pointercancel') { view.box = null; return; }
    if (pt.box && view.box) { const b = view.box; view.box = null; boxSelect(b.x0, b.y0, b.x1, b.y1, ev.shiftKey); return; }
    if (pt.long || pt.moved || pinch || ptrs.size) return;
    if (pt.button === 0) click(toMap(ev), ev.shiftKey);
    else if (pt.button === 2) command(toMap(ev), ev.shiftKey);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') { view.mouse = null; view.hoverCell = null; edge = null; } });
  canvas.addEventListener('wheel', (ev) => { ev.preventDefault(); const l = local(ev); r.zoomAt(l.x, l.y, Math.exp(-ev.deltaY * 0.0015)); }, { passive: false });
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
  const keys = new Set<string>();
  window.addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  /** Select every (non-worker) troop squad inside a world-space box. */
  function boxSelect(x0: number, y0: number, x1: number, y1: number, add = false): number {
    const xa = Math.min(x0, x1), xb = Math.max(x0, x1), ya = Math.min(y0, y1), yb = Math.max(y0, y1);
    const hit = new Set<Squad>();
    for (const u of g.units) if (u.alive && u.dropT <= 0 && u.x >= xa - 8 && u.x <= xb + 8 && u.y >= ya - 8 && u.y <= yb + 8) hit.add(u.squad);
    let list = [...hit];
    if (list.some((q) => q.data.role !== 'worker')) list = list.filter((q) => q.data.role !== 'worker');
    if (add) list = [...new Set([...view.selSquads.filter((q) => q.alive), ...list])];
    if (!list.length) { hud.select(null, null); return 0; }
    hud.select(null, list[0], list);
    g.fx({ kind: 'ring', x: (xa + xb) / 2, y: (ya + yb) / 2, r: Math.max(xb - xa, yb - ya) / 2, color: '#7fd3ff', dur: 0.3 });
    return list.length;
  }
  /** t56: placement ghost spot (free placement); an invalid spot still shows a red ghost at the cursor. */
  function hover(p: Vec) {
    if (!view.placing || towerById(view.placing).kind === 'path') return null;
    return g.placementSpot(view.placing, p) ?? { ...g.grid.worldToCell(p), x: p.x, y: p.y, bad: true };
  }
  function garrisonableAt(p: Vec): Garrisonable | null {
    const tw = g.towerAt(p);
    if (tw && tw.gSlots() > 0) return tw;
    return g.envs.find((e) => !e.broken && dist(e, p) < 70) ?? null;
  }
  /** Right-click / command: garrison the structure under the cursor, else move (Shift queues). */
  function command(p: Vec, queue = false) {
    if (ovUI) { view.placing = null; return; } // t78: no RTS orders in Overrun (right-click cancels placement)
    if (busy()) { view.placing = view.deploying = null; view.power = null; view.rallyFor = null; hud.refresh(true); return; }
    const sqs = view.selSquads.filter((q) => q.alive);
    if (sqs.length) {
      if (view.patrolMode) { view.patrolPts.push(p); g.sfx('command'); return; }
      const gs = garrisonableAt(p);
      if (gs) { for (const q of sqs) g.garrisonSquad(q, gs); return; }
      g.moveGroup(sqs, p, queue || view.queueMode); g.sfx('command'); return;
    }
    if (view.selBuilding?.data.id === 'barracks') g.setRally(view.selBuilding, p);
  }
  function click(p: Vec, keep = false) {
    if (ovUI) { if (view.placing) ovUI.place(p.x, p.y); return; } // t78: the tactical map only places towers
    if (netHud?.mapClick(p)) return;
    if (view.power) {
      const id = view.power;
      if (g.castPower(id, p)) { view.power = null; g.sfx('ability'); }
      hud.refresh(true); return;
    }
    if (view.rallyFor) { g.setRally(view.rallyFor, p); view.rallyFor = null; g.sfx('command'); hud.refresh(true); return; }
    if (view.placing) {
      if (towerById(view.placing).kind === 'path') { if (g.placeBarrier(view.placing, p) && !keep) view.placing = null; hud.refresh(true); return; }
      const cell = g.placementSpot(view.placing, p);
      if (cell && g.placeTower(view.placing, cell)) { if (!keep) view.placing = null; view.hoverCell = hover(p); }
      else if (!cell) { g.toast(g.towersFull ? `${TOWER_MAX} towers is all the game can carry` : "Can't build there"); g.sfx('error'); }
      hud.refresh(true); return;
    }
    if (view.deploying) {
      const sq = g.deploySquad(view.deploying, p); view.deploying = null;
      if (sq) { hud.select(null, sq); g.sfx('command'); } else hud.refresh(true);
      return;
    }
    const pk = g.pickups.find((k) => k.alive && dist(k, p) < 26);
    if (pk) { pk.collect(g, 1, 'click'); return; }
    const sqs = view.selSquads.filter((q) => q.alive);
    if (sqs.length && view.patrolMode) { view.patrolPts.push(p); g.sfx('command'); hud.refresh(true); return; }
    const hit = g.units.filter((u) => !u.garrison && u.dropT <= 0).map((u) => ({ u, d: u.data.flies ? Math.min(dist(u, p), Math.max(0, dist({ x: u.x, y: u.y - FLIGHT.px * 0.34 * SCALE.sprite }, p) - 40)) : dist(u, p) })).sort((a, b) => a.d - b.d)[0]; // (an aircraft is drawn above the spot it is over)
    if (hit && hit.d < 26) {
      const u = hit.u;
      if (keep && sqs.length) { const l = sqs.includes(u.squad) ? sqs.filter((q) => q !== u.squad) : [...sqs, u.squad]; hud.select(null, l[0] ?? null, l); }
      else hud.select(null, u.squad);
      return;
    }
    if (sqs.length && (keep || view.queueMode)) { g.moveGroup(sqs, p, true); g.sfx('command'); return; }
    const env = g.envs.find((e) => !e.broken && dist(e, p) < 70);
    if (env && sqs.length) { for (const q of sqs) g.garrisonSquad(q, env); return; }
    const tw = g.towerAt(p);
    if (tw) { hud.select(tw, null); return; }
    // t57: selected relocatable vehicle — left-click ground/water to move it
    if (view.selTower?.alive && view.selTower.data.movable && !sqs.length) {
      if (g.moveTower(view.selTower, p)) { hud.refresh(true); return; }
    }
    const br = sqs.length ? null : g.barriers.find((b) => b.alive && Math.abs(b.x - p.x) < 34 && p.y > b.y - 48 && p.y < b.y + 26);
    if (br) { hud.selectBarrier(br); return; }
    if (env) { g.toast(`${env.gName()}: select troops, then click/right-click it to garrison (−50% damage taken, +35% range)`); return; }
    const ob = g.obstacles.find((o) => dist(o, p) < (o.shortcut ? 80 : 50));
    if (ob?.shortcut && !sqs.length) { hud.selectShortcut(ob.shortcut); return; }
    const osc = g.shortcuts.find((s) => s.open && Math.hypot(s.mid.x - p.x, s.mid.y - p.y) < 60);
    if (osc && !sqs.length) { hud.selectShortcut(osc); return; }
    if (ob && !sqs.length) { g.toast(`${ob.kind === 'rock' ? 'Boulders' : 'Fallen tree'} — clear with explosives, a Burst Berry or the Orbital Barrage to free build space`); return; }
    const bl = g.buildings.find((b) => Math.abs(b.x - p.x) < (b.isHQ ? 100 : 62) && p.y > b.y - (b.isHQ ? 150 : 110) && p.y < b.y + (b.isHQ ? 80 : 56));
    if (bl && !sqs.length) { hud.selectBase(bl, null); return; }
    const pad = g.pads.find((pd) => !pd.building && dist(pd, p) < 56);
    if (pad && !sqs.length) { hud.selectBase(null, pad); return; }
    if (sqs.length) { g.moveGroup(sqs, p, false); g.sfx('command'); return; }
    hud.select(null, null);
  }
  const fpsEl = document.getElementById('fps');
  // Collapsible build panel: ◧ button / H key, smooth slide, remembered.
  const pBtn = document.getElementById('btn-panel');
  const setPanel = (hidden: boolean) => {
    document.body.classList.toggle('panel-hidden', hidden); LS.set('bof.panelHidden', hidden ? '1' : '0');
    if (pBtn) { pBtn.textContent = hidden ? '▤ Build' : '◧ Hide'; pBtn.classList.toggle('on', hidden); pBtn.title = `${hidden ? 'Show' : 'Hide'} the build panel (H)`; }
    setTimeout(() => r.resize(), 300);
  };
  const togglePanel = () => setPanel(!document.body.classList.contains('panel-hidden'));
  pBtn?.addEventListener('click', togglePanel);
  setPanel(LS.get('bof.panelHidden') === '1');
  document.getElementById('btn-box')?.addEventListener('click', () => { view.boxMode = !view.boxMode; hud.refresh(true); });
  document.getElementById('btn-autoarmy')?.addEventListener('click', () => { g.setAutoArmy(!g.autoArmy[g.localPid]); hud.refresh(true); });
  const formBtn = document.getElementById('btn-form');
  const syncForm = () => {
    if (!formBtn) return;
    const line = g.formation === 'line', lab = formBtn.querySelector('.btn-lab');
    if (formBtn.childNodes[0] && formBtn.childNodes[0].nodeType === 3) formBtn.childNodes[0].textContent = line ? '━ ' : '┃ ';
    if (lab) lab.textContent = line ? 'Line' : 'Column';
    else formBtn.textContent = document.body.classList.contains('hud-compact') ? (line ? '━' : '┃') : (line ? '━ Line' : '┃ Column');
  };
  formBtn?.addEventListener('click', () => { g.formation = g.formation === 'line' ? 'column' : 'line'; syncForm(); hud.refresh(true); });
  // 👁 Possess / First-Person (t37): three.js lives in its own lazy chunk, loaded on first use.
  let possessing = false;
  type FPTarget = Parameters<NonNullable<typeof hud.onPossess>>[0] | Unit | Enemy;
  let lastFP: FPTarget | null = null;
  const enterFP = (o: FPTarget) => {
    if (possessing) return; possessing = true;
    sync?.net.busy(); // building the 3D world can freeze a slow phone for many seconds
    g.toast(ov ? '🎯 Deploying…' : `👁 ${g.briefStatus()}`, '#7fe8ff');
    import('./fps/Possess').then((m) => { const p = m.possess({ g, onExit: (left) => { possessing = false; lastFP = left ?? o; keys.clear(); hud.refresh(true); ovUI?.onExitFP(); returnUI.update(true); }, again: () => { if (ovUI) ovUI.backToFP(); else if (o.alive) enterFP(o); } }, o, { overrun: !!ov }); if (!p) possessing = false; })
      .catch((e) => { possessing = false; console.error('possess load failed', e); g.toast('Could not load the 3D view', '#ff8a6a'); });
  };
  hud.onPossess = (o) => { if (!ov) enterFP(o); };
  // t78 Overrun screens + actions (solo / host run them directly, a client asks the host)
  const ovAct = (a: string, d: Record<string, unknown>) => !ov ? 'no match' : sync && !sync.isHost ? (sync.ovAct(a, d), '') : ov.action(g.localPid, a, d);
  if (ov) ov.actLocal = ovAct; // Hive Rounds buy stations (F / Y in first person)
  const ovUI: OverrunUI | null = ov ? new OverrunUI({ g, ov, view, mp: !!mp, act: ovAct, enterFP, inFP: () => possessing, focus: (x, y) => {
        // Towers go anywhere (t258): show a good 300 m around the unit to begin with, also on a phone.
        const shop = document.getElementById('ov-shop'), sr = shop && !shop.hidden ? shop.getBoundingClientRect() : null;
        const band = sr ? Math.max(80, sr.top) : r.vh;
        const fit = (r.vw * 0.72) / 2400;
        const z = Math.max(r.minZoom, Math.min(0.9, fit));
        r.focus(x, y, z);
        // centre the unit in the strip of map left above the shop
        if (sr && band < r.vh) r.pan(0, (r.vh - band) / 2);
      }, menu: () => { sync?.dispose(); location.href = location.pathname; } }) : null;
  if (ov) {
    setTimeout(() => { void import('./fps/Possess').then((m) => m.prefetch(g)).catch(() => {}); }, 600); // t237: 3D loads while you pick
    r.focus(g.map.rally?.[0] ?? g.hq.x, g.map.rally?.[1] ?? g.hq.y, Math.max(r.minZoom, 0.7));
    (window as unknown as { __overrun?: unknown }).__overrun = {
      ...ov.hooks(), ui: ovUI, act: ovAct,
      pick: (id: string) => ovAct('pick', { id }), turn: (id: string) => ovAct('turn', { id }),
      place: (id: string, x: number, y: number) => ovAct('place', { id, x, y }),
      inFP: () => possessing, tactical: () => { void import('./fps/Possess').then((m) => m.current()?.exit()); },
      backToFP: () => ovUI!.backToFP(),
      shop: (id: string | null) => { view.placing = id; ovUI!.tick(); return view.placing; },
      clickMap: (x: number, y: number) => click({ x, y }),
      toScreen: (x: number, y: number) => { const q = r.worldToScreen(x, y), b = canvas.getBoundingClientRect(); return { x: q.x + b.left, y: q.y + b.top }; },
      screen: () => (document.getElementById('ov-screen')?.hidden ? '' : document.getElementById('ov-screen')!.className.replace('ov-screen', '').trim()),
    };
  }
  // Returning to first person from the tactical map.
  const returnTarget = (): FPTarget | null => {
    if (possessing || !lastFP || g.state !== 'playing') return null;
    let o = lastFP;
    if ('squad' in o && (!o.alive || o.garrison)) {
      const other = o.squad.units.find((u) => u.alive && !u.garrison);
      if (!other) return null;
      o = other;
    }
    if (!o.alive) return null;
    if (o.possessedBy >= 0 && o.possessedBy !== g.localPid && g.net !== 'solo') return null;
    return o;
  };
  const canReturnFP = (): boolean => {
    if (possessing) return false;
    if (ovUI) {
      const b = document.getElementById('ov-fp');
      if (!b || b.hidden) return false;
      const p = ov?.me;
      return !!p && (p.role === 'survivor' ? !!p.unit?.alive : p.role === 'turned' ? !!p.enemy?.alive : p.role === 'down' && !!ov?.survivors().some((q) => q.unit?.alive));
    }
    return !!returnTarget();
  };
  const returnFP = () => {
    if (!canReturnFP() || activeModal()) return;
    if (ovUI) { ovUI.backToFP(); return; }
    const o = returnTarget();
    if (!o) return;
    view.placing = view.deploying = null; view.power = null; view.rallyFor = null;
    view.patrolMode = false; view.queueMode = false; view.patrolPts = [];
    hud.select(null, null);
    enterFP(o);
  };
  const padCancelsFirst = (): boolean => busy() || pad.hud || !!hud.selShortcut || !!(
    view.selTower || view.selSquad || view.selSquads.length || view.selBuilding || view.selPad || view.selBarrier || view.patrolMode || view.queueMode
  );
  const selectedOtherFP = (): boolean => {
    if (ov) return false;
    const o = returnTarget();
    if (!o) return false;
    if (view.selTower) return view.selTower !== o;
    if (view.selSquad) return !('squad' in o) || o.squad !== view.selSquad;
    return false;
  };
  const returnUI = new ReturnFP({
    survival: !!ov,
    available: canReturnFP,
    state: () => ({ cancelFirst: padCancelsFirst(), otherSelected: selectedOtherFP() }),
    back: returnFP,
  });
  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    if ((ev.target as HTMLElement)?.tagName === 'INPUT') return;
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); if (k.startsWith('arrow')) ev.preventDefault(); return; }
    if (ov) { if (ev.key === 'Escape') { view.placing = null; ovUI?.tick(); } else if (k === 'f') { view.showFps = !view.showFps; if (fpsEl) fpsEl.hidden = !view.showFps; } return; } // t78: no TD hotkeys in Overrun
    const sq = view.selSquads.filter((q) => q.alive);
    if (ev.key === 'Escape') { view.placing = view.deploying = null; view.power = null; view.rallyFor = null; view.patrolMode = false; view.queueMode = false; view.patrolPts = []; hud.select(null, null); }
    else if (ev.key === ' ') { ev.preventDefault(); g.waves.start(g); }
    else if (k === 'x') { g.activateRage(); hud.refresh(true); } // t106 Rage
    else if (k === 'u' && hud.upTarget) hud.buyPath();
    else if (hud.upTarget && (k === ',' || k === '.' || k === '/')) { ev.preventDefault(); hud.buyPath(k === ',' ? 0 : k === '.' ? 1 : 2); } // the three upgrade paths
    else if (k === 'u' && view.selBuilding) { view.selBuilding.upgrade(g); hud.refresh(true); }
    else if ((ev.key === 'Delete' || ev.key === 'Backspace') && view.selTower) { g.sellTower(view.selTower); hud.select(null, null); }
    else if (k === 't' && view.selTower) { g.cycleTargeting(view.selTower); hud.refresh(true); }
    else if (k === 'e' && !ev.ctrlKey && !ev.metaKey && !ev.altKey && canReturnFP() && !selectedOtherFP()) {
      if (!ev.repeat && !(ev.target as HTMLElement)?.closest?.('textarea,select,[contenteditable=true]')) returnFP();
    }
    else if (k === 'e' && (view.selTower || view.selSquad)) { if (!ev.repeat || !lastFP) hud.possessSelected(); }
    else if (k === 'f') { view.showFps = !view.showFps; if (fpsEl) fpsEl.hidden = !view.showFps; }
    else if (k === 'q') { view.boxMode = !view.boxMode; hud.refresh(true); }
    else if (k === 'v') { g.formation = g.formation === 'line' ? 'column' : 'line'; syncForm(); g.toast(`Formation: ${g.formation}`); hud.refresh(true); }
    else if (k === 'g') { if (sq.length) { const on = !sq.every((q) => q.auto); for (const q of sq) g.setSquadAuto(q, on); g.toast(`Auto ${on ? 'ON' : 'OFF'} for ${sq.length} squad(s)`, on ? '#8ff7b0' : '#ffd84a'); } else g.setAutoArmy(!g.autoArmy[g.localPid]); hud.refresh(true); }
    else if (k === 'p' && sq.length) hud.togglePatrol();
    else if (k === 'r' && sq.length) { for (const q of sq) g.setStance(q, 'retreat'); hud.refresh(true); }
    else if (/^[1-9]$/.test(k)) { hud.abilityUse[+k - 1]?.(); }
    else if (k === 'o') g.orderOrganizeFarms();
    else if (k === 'm') { view.power = 'mac'; hud.refresh(true); }
    else if (k === 'j') { view.power = 'heal'; hud.refresh(true); }
    else if (k === 'h') togglePanel();
    else if (k === 'b') { r.focus(g.hq.x - 200, g.hq.y, Math.max(r.minZoom, 0.8)); }
    else if (k === 'z' || k === '0') { r.cam.zoom = r.minZoom; r.clamp(); }
    else if (k === '=' || k === '+') r.zoomAt(r.vw / 2, r.vh / 2, 1.2);
    else if (k === '-') r.zoomAt(r.vw / 2, r.vh / 2, 1 / 1.2);
  });

  // ------------------------------------------------------------ drag-to-place (BTD6 style)
  // Press a tower card and drag it onto the map: the ghost + range ring follow the pointer,
  // releasing on open ground builds it there (Shift keeps placing), releasing back over the
  // panel cancels. A plain click on a card still arms placement as before. On touch, a swipe
  // along the card list keeps scrolling it instead.
  let drag: { id: string; x: number; y: number; moved: boolean; pid: number; touch: boolean } | null = null;
  const overCanvas = (ev: { clientX: number; clientY: number }) => { const b = canvas.getBoundingClientRect(); return ev.clientX >= b.left && ev.clientX <= b.right && ev.clientY >= b.top && ev.clientY <= b.bottom && !(document.elementFromPoint(ev.clientX, ev.clientY)?.closest('#side, #topbar, #bottombar, #minimap, #abilities, #powers, #stage-btns')); };
  const endDrag = () => { drag = null; document.body.classList.remove('dragging-tower'); };
  let swallowClick = false;
  document.getElementById('tower-cards')?.addEventListener('click', (ev) => { if (swallowClick) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  document.getElementById('tower-cards')?.addEventListener('pointerdown', (ev) => {
    const card = (ev.target as HTMLElement).closest<HTMLElement>('.card[data-tower]');
    if (!card || ev.button !== 0 || ov) return;
    drag = { id: card.dataset.tower!, x: ev.clientX, y: ev.clientY, moved: false, pid: ev.pointerId, touch: ev.pointerType !== 'mouse' };
  });
  window.addEventListener('pointermove', (ev) => {
    if (!drag || ev.pointerId !== drag.pid) return;
    if (!drag.moved) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (Math.hypot(dx, dy) < 10) return;
      if (drag.touch) { // a swipe along the list scrolls it: up/down in the landscape column, sideways in the portrait strip
        const strip = getComputedStyle(document.getElementById('tower-cards')!).flexDirection === 'row';
        if (strip ? Math.abs(dx) > Math.abs(dy) * 0.8 : Math.abs(dy) > Math.abs(dx) * 1.2) { endDrag(); return; }
      }
      drag.moved = true;
      view.placing = drag.id; view.deploying = null; view.power = null; view.rallyFor = null; hud.select(null, null); hud.refresh(true);
      document.body.classList.add('dragging-tower');
    }
    if (overCanvas(ev)) { const p = toMap(ev); view.mouse = p; view.hoverCell = hover(p); }
    else view.hoverCell = null;
  });
  window.addEventListener('pointerup', (ev) => {
    if (!drag || ev.pointerId !== drag.pid) return;
    const d = drag; endDrag();
    if (!d.moved) return; // plain click: the card's onclick toggles placement
    swallowClick = true; setTimeout(() => { swallowClick = false; }, 0); // a drag released over its own card is not a click
    if (overCanvas(ev)) click(toMap(ev), ev.shiftKey);
    else { view.placing = null; view.hoverCell = null; hud.refresh(true); } // dropped back on the panel: cancel
  });
  window.addEventListener('pointercancel', (ev) => { if (drag && ev.pointerId === drag.pid) { if (drag.moved) { view.placing = null; hud.refresh(true); } endDrag(); } });

  // ------------------------------------------------------------ controller (2D battlefield)
  // Left stick drives a virtual cursor (pans at the screen edge), right stick pans, LT/RT zoom
  // around the cursor. A = left click, X = right-click order (troops) or Upgrade (tower /
  // building), B = cancel / deselect, Y = start wave / call early, LB/RB = previous / next tower
  // card (across faction tabs), D-pad ↑ Rage · ↓ targeting · ←/→ game speed, L3 = HQ,
  // R3 = zoom out, View/Back = HUD focus mode (every button), Start = pause.
  const padCur = { x: 0, y: 0, placed: false };
  const padEl = document.createElement('div'); padEl.id = 'pad-cursor'; padEl.hidden = true;
  (document.getElementById('stage') ?? document.body).appendChild(padEl);
  let lastCard: string | null = null;
  const vis = (el: Element) => { const b = (el as HTMLElement).getBoundingClientRect(); return b.width > 1 && b.height > 1 && !(el as HTMLElement).closest('[hidden]'); };
  const cycleCard = (dir: 1 | -1) => {
    const cards = () => Array.from(document.querySelectorAll<HTMLElement>('#tower-cards .card')).filter(vis);
    let list = cards();
    if (!view.placing && lastCard) { const c = list.find((e) => e.dataset.tower === lastCard); if (c) { c.click(); return; } }
    const i = list.findIndex((e) => e.dataset.tower === view.placing);
    let j = i < 0 ? (dir > 0 ? 0 : list.length - 1) : i + dir;
    if (j < 0 || j >= list.length) { // walk to the neighbouring faction tab
      const tabs = Array.from(document.querySelectorAll<HTMLElement>('#faction-tabs button')).filter(vis);
      const ti = tabs.findIndex((t) => t.classList.contains('on'));
      if (tabs.length > 1) { tabs[(ti + dir + tabs.length) % tabs.length].click(); list = cards(); j = dir > 0 ? 0 : list.length - 1; }
      else j = (j + list.length) % list.length;
    }
    const c = list[j]; if (!c) return;
    if (view.placing === c.dataset.tower) return;
    c.click(); c.scrollIntoView?.({ block: 'nearest' });
  };
  const speedStep = (dir: 1 | -1) => {
    const bs = Array.from(document.querySelectorAll<HTMLElement>('[data-speed]')).filter(vis).sort((a, b) => +a.dataset.speed! - +b.dataset.speed!);
    if (!bs.length) { const one = document.getElementById('btn-speed'); if (one && vis(one) && dir > 0) one.click(); return; }
    const i = bs.findIndex((b) => +b.dataset.speed! === g.speed);
    bs[Math.max(0, Math.min(bs.length - 1, (i < 0 ? 0 : i) + dir))].click();
  };
  let backHold = 0;
  pad.game = (s, dt) => {
    if (!s.down(BTN.B)) backHold = 0;
    if (possessing || g.state !== 'playing' && !ov) { padEl.hidden = true; return; }
    const b = canvas.getBoundingClientRect(), st = padEl.parentElement!.getBoundingClientRect();
    if (!padCur.placed || padCur.x > b.width || padCur.y > b.height) { padCur.x = b.width / 2; padCur.y = b.height / 2; padCur.placed = true; }
    // cursor: speed curve (fine near the centre of the stick, fast at full tilt)
    const m = Math.hypot(s.lx, s.ly), vk = m ? (260 + 1100 * m * m) * dt / m : 0;
    padCur.x = Math.max(0, Math.min(b.width - 1, padCur.x + s.lx * m * vk));
    padCur.y = Math.max(0, Math.min(b.height - 1, padCur.y + s.ly * m * vk));
    let px = s.rx * 950 * dt, py = s.ry * 950 * dt;
    const E = 28;
    if (padCur.x < E && s.lx < 0) px += s.lx * 800 * dt; if (padCur.x > b.width - E && s.lx > 0) px += s.lx * 800 * dt;
    if (padCur.y < E && s.ly < 0) py += s.ly * 800 * dt; if (padCur.y > b.height - E && s.ly > 0) py += s.ly * 800 * dt;
    if (px || py) r.pan(px, py);
    const z = (s.rt - s.lt);
    if (Math.abs(z) > 0.05) r.zoomAt(padCur.x, padCur.y, Math.exp(z * 1.7 * dt));
    padEl.hidden = false;
    padEl.style.transform = `translate(${b.left - st.left + padCur.x}px, ${b.top - st.top + padCur.y}px)`;
    const p = r.screenToWorld(padCur.x, padCur.y);
    view.mouse = p; view.hoverCell = hover(p);
    const rr = 30 / Math.max(0.5, r.cam.zoom);
    for (const pk of g.pickups) if (pk.alive && pk.kind !== 'scrap' && Math.abs(pk.x - p.x) < rr && Math.abs(pk.y - p.y) < rr && dist(pk, p) < rr) { pk.collect(g, 1, 'hover'); g.stats.hover++; }
    const sq = view.selSquads.filter((q) => q.alive);
    padEl.className = view.placing ? 'place' : view.power || view.deploying || view.rallyFor ? 'target' : sq.length ? 'order' : '';
    if (s.pressed(BTN.A)) { const was = view.placing; const n = g.towers.length; click(p); if (was) { lastCard = was; if (g.towers.length > n) pad.rumble(0.25, 0.4, 70); } }
    if (s.pressed(BTN.X)) {
      if (sq.length || busy()) command(p);
      else if (hud.upTarget?.alive) padFocus(document.querySelector<HTMLElement>('#sel-panel [data-path]')); // into the panel, on the first open path
      else if (view.selBuilding) { view.selBuilding.upgrade(g); hud.refresh(true); }
    }
    if (s.pressed(BTN.B)) {
      const cancel = padCancelsFirst();
      if (busy()) command(p);
      else { view.patrolMode = false; view.queueMode = false; view.patrolPts = []; hud.select(null, null); }
      if (canReturnFP()) {
        if (!cancel) { padEl.hidden = true; returnFP(); return ''; }
        // Holding the same button returns directly after cancelling; a short press keeps its old meaning.
        backHold = performance.now();
      }
    } else if (backHold && s.down(BTN.B) && performance.now() - backHold >= 550) {
      backHold = 0;
      if (canReturnFP()) { padEl.hidden = true; returnFP(); return ''; }
    }
    if (!ov) {
      if (s.pressed(BTN.Y)) { if (g.waves.start(g)) pad.rumble(0.4, 0.2, 90); }
      if (s.pressed(BTN.RB)) cycleCard(1);
      if (s.pressed(BTN.LB)) cycleCard(-1);
      if (s.pressed(BTN.UP)) { g.activateRage(); hud.refresh(true); }
      if (s.pressed(BTN.DOWN) && view.selTower) { g.cycleTargeting(view.selTower); hud.refresh(true); }
      if (s.pressed(BTN.RIGHT)) speedStep(1);
      if (s.pressed(BTN.LEFT)) speedStep(-1);
      if (s.pressed(BTN.L3)) r.focus(g.hq.x - 200, g.hq.y, Math.max(r.minZoom, 0.8));
    }
    if (s.pressed(BTN.R3)) { r.cam.zoom = r.minZoom; r.clamp(); }
    if (s.pressed(BTN.START)) document.getElementById('btn-pause')?.click();
    if (s.pressed(BTN.BACK)) { pad.hud = true; padEl.hidden = true; }
    // context hint
    if (view.placing) return 'Ⓐ Place · Ⓑ Cancel · LB/RB Other tower · LT/RT Zoom';
    if (view.power || view.deploying || view.rallyFor) return 'Ⓐ Target here · Ⓑ Cancel';
    if (sq.length) return `Ⓧ Move / garrison ${sq.length} squad${sq.length > 1 ? 's' : ''} · Ⓐ Select · Ⓑ Deselect · ⧉ Orders`;
    if (view.selBarrier) return 'Ⓧ Upgrades · Ⓑ Deselect';
    if (view.selTower) return `Ⓧ Upgrades · ✚↓ Targeting · ⧉ Sell / more · Ⓑ Deselect`;
    const early = g.waves.earlyBonus(g);
    return `Ⓐ Select · RB Build · Ⓨ ${early ? `Call early +¢${early}` : g.waves.active ? 'Wave running' : 'Start wave'} · ✚↑ Rage · ⧉ HUD · ☰ Pause`;
  };
  // e2e: put the pad cursor on a canvas point (CSS px) / read the view
  (window as unknown as { __padGame?: unknown }).__padGame = { cursor: (x: number, y: number) => { padCur.x = x; padCur.y = y; padCur.placed = true; }, at: () => ({ ...padCur }), view, el: padEl };
  // leaving HUD focus mode automatically once a card / troop / power was picked there
  let padWasBusy = false;
  const padFrame = () => {
    const b2 = busy();
    if (pad.hud && b2 && !padWasBusy) pad.hud = false;
    padWasBusy = b2;
    if (!pad.active || pad.hud || possessing || activeModal()) padEl.hidden = true;
  };

  // ------------------------------------------------------------ minimap
  const mm = document.getElementById('minimap') as HTMLCanvasElement | null;
  const mctx = mm?.getContext('2d') ?? null;
  const mmScale = () => (mm ? mm.width / g.map.width : 1);
  if (mm) {
    const bgIm = IMG['map:' + g.map.image];
    const mmJump = (ev: PointerEvent) => { const b = mm.getBoundingClientRect(); const k = g.map.width / b.width; r.focus((ev.clientX - b.left) * k, (ev.clientY - b.top) * k); };
    let mmDown = false;
    mm.style.touchAction = 'none';
    mm.addEventListener('pointerdown', (ev) => { mmDown = true; mm.setPointerCapture?.(ev.pointerId); mmJump(ev); ev.stopPropagation(); });
    mm.addEventListener('pointermove', (ev) => { if (mmDown) mmJump(ev); });
    mm.addEventListener('pointerup', () => { mmDown = false; });
    mm.height = Math.round(mm.width * (g.map.height / g.map.width));
    void bgIm;
  }
  let mmT = 0;
  let mmBg: HTMLCanvasElement | null = null, mmBgOf: unknown = null; // t297: the map picture at the little map's own size, scaled down once and not ten times a second
  function drawMinimap() {
    if (!mm || !mctx) return;
    const k = mmScale(), bgIm = IMG['map:' + g.map.image];
    if (bgIm && (mmBgOf !== bgIm || mmBg?.width !== mm.width || mmBg?.height !== mm.height)) { mmBgOf = bgIm; mmBg = document.createElement('canvas'); mmBg.width = mm.width; mmBg.height = mm.height; const x = mmBg.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(bgIm, 0, 0, mm.width, mm.height); x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(0, 0, mm.width, mm.height); }
    if (mmBg) mctx.drawImage(mmBg, 0, 0); else { mctx.fillStyle = 'rgba(0,0,0,0.15)'; mctx.fillRect(0, 0, mm.width, mm.height); }
    for (const b of g.buildings) { mctx.fillStyle = b.isHQ ? '#7fd3ff' : '#cfeeff'; const s = b.isHQ ? 7 : 4; mctx.fillRect(b.x * k - s, b.y * k - s, s * 2, s * 2); }
    for (const p of g.pads) if (!p.building) { mctx.strokeStyle = 'rgba(127,211,255,0.8)'; mctx.strokeRect(p.x * k - 3, p.y * k - 3, 6, 6); }
    mctx.fillStyle = '#ffe14d'; for (const t of g.towers) mctx.fillRect(t.x * k - 1.5, t.y * k - 1.5, 3, 3);
    mctx.fillStyle = '#5fd0ff'; for (const u of g.units) mctx.fillRect(u.x * k - 1, u.y * k - 1, 2, 2);
    for (const e of g.enemies) { if (g.overrun?.fog?.lost(e) && !g.overrun.fog.thin) continue; /* t291 */ mctx.fillStyle = e.data.boss ? '#ff2a2a' : e.data.family === 'bug' ? '#ff8a3a' : '#ff5a8a'; const s = e.data.boss ? 3 : 1.5; mctx.fillRect(e.x * k - s, e.y * k - s, s * 2, s * 2); }
    const tl = r.screenToWorld(0, 0), br = r.screenToWorld(r.vw, r.vh);
    mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5; mctx.strokeRect(tl.x * k, tl.y * k, (br.x - tl.x) * k, (br.y - tl.y) * k);
    if (g.map.osm) { // t123: ODbL attribution for the OSM-derived lanes / buildings (aerial NOAA, elevation USGS: public domain)
      mctx.font = '9px sans-serif'; mctx.textBaseline = 'bottom'; const txt = '© OpenStreetMap contributors';
      mctx.fillStyle = 'rgba(0,0,0,0.55)'; mctx.fillRect(0, mm.height - 12, mctx.measureText(txt).width + 6, 12);
      mctx.fillStyle = '#e8eef2'; mctx.fillText(txt, 3, mm.height - 1.5);
    }
  }

  // FPS meter + auto-quality governor (drops particle caps / shockwave refraction /
  // damage numbers when frames dip below 45 fps, restores above 57).
  const fps = { cur: 60, lowT: 0, highT: 0, acc: 0, n: 0, t: 0, sample: null as null | number[] };
  let last = performance.now(), simLast = last;
  // Wall-clock sim, independent of how long a frame takes to draw. rAF used to pass
  // Math.min(0.1, raw) once per painted frame, so a 1 s first-person / SwiftShader
  // frame only advanced 0.1 s of game time — Overrun timers, the spawn director,
  // monster hunts, and first-person walking all ran ~10× slow. A 50 ms backup tick
  // also covers a background tab (replaces the host-only catch-up).
  const tickSim = (budget = 0.25) => {
    const now = performance.now();
    let raw = (now - simLast) / 1000;
    if (raw < 0.001) return;
    simLast = now;
    raw = Math.min(budget, raw);
    while (raw > 0.001) {
      const dt = Math.min(0.1, raw); raw -= dt;
      let sk = 1; if (g.slowT > 0) { g.slowT -= dt; sk = DEATH_TUNE.bossSlow.k; } // t107 boss-kill slow motion (solo)
      g.update(dt * sk);
      sync?.update(dt);
    }
  };
  setInterval(() => { tickSim(0.25); }, 50);
  let frameErrT = 0;
  function frame(now: number) {
    const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now;
    fps.acc += raw; fps.n++; fps.t += raw;
    if (fps.sample) fps.sample.push(raw);
    if (fps.t >= 0.5) {
      fps.cur = fps.n / fps.acc; fps.acc = 0; fps.n = 0;
      if (fps.cur < 45) { fps.lowT += fps.t; fps.highT = 0; } else if (fps.cur > 57) { fps.highT += fps.t; fps.lowT = 0; } else { fps.lowT = fps.highT = 0; }
      if (fps.lowT >= 1.5 && r.quality < 2) { r.setQuality(r.quality + 1); fps.lowT = 0; }
      if (fps.highT >= 4 && r.quality > 0) { r.setQuality(r.quality - 1); fps.highT = 0; }
      fps.t = 0;
      if (view.showFps && fpsEl) fpsEl.textContent = `${fps.cur.toFixed(0)} FPS · Q${r.quality} · ${r.drawn.parts} parts · ${r.debris.live.length} debris · ${g.enemies.length} foes · ${r.drawn.objs} drawn`;
    }
    try {
    tickSim(0.25);
    padFrame();
    pauseMenu.update();
    returnUI.update();
    netHud?.update(dt);
    hud.update(dt);
    tut?.update(dt);
    scout.update(dt);
    // keyboard + screen-edge panning (speed in screen px / s)
    const sp = 900 * dt;
    let px = 0, py = 0;
    if (keys.has('a') || keys.has('arrowleft')) px -= sp; if (keys.has('d') || keys.has('arrowright')) px += sp;
    if (keys.has('w') || keys.has('arrowup')) py -= sp; if (keys.has('s') || keys.has('arrowdown')) py += sp;
    if (edge && ptrs.size === 0 && document.hasFocus()) {
      const E = 18;
      if (edge.x < E) px -= sp * 0.8; else if (edge.x > r.vw - E) px += sp * 0.8;
      if (edge.y < E) py -= sp * 0.8; else if (edge.y > r.vh - E) py += sp * 0.8;
    }
    if (px || py) r.pan(px, py);
    if (!document.body.classList.contains('possess-on')) r.draw(view); // the 3D view covers the screen while possessed
    mmT -= dt; if (mmT <= 0) { mmT = 0.1; drawMinimap(); }
    } catch (e) { // t48: one bad frame must never kill the loop or leave a half-cleared canvas
      if (now - frameErrT > 1000) { frameErrT = now; console.error('[frame]', e); }
      try { const cx = r.ctx as CanvasRenderingContext2D & { reset?: () => void }; if (cx.reset) cx.reset(); else for (let i = 0; i < 32; i++) cx.restore(); r.ctx.setTransform(1, 0, 0, 1, 0, 0); r.ctx.globalAlpha = 1; r.ctx.globalCompositeOperation = 'source-over'; } catch { /* */ }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // First-play tutorial (auto on the first match; replay via 🎓 in the menu).
  let tut: Tutorial | null = null;
  if (!mp && !ov && !resume && (forceTutorial || !Tutorial.done())) { tut = new Tutorial(g, view, () => `${Math.round(r.cam.x)},${Math.round(r.cam.y)},${r.cam.zoom.toFixed(2)}`); tut.start(); }
  setReportContext(() => ({ map: g.map.id, difficulty: g.diff.id, wave: g.waves.freeplay ? `freeplay ${g.waves.index}` : `${g.waves.index}/${g.waves.total}`, mode: g.mode === 'solo' ? 'SP' : g.mode, view: document.getElementById('possess-root') ? 'FP' : '2D', coop: !!mp, fps: Math.round(fps.cur), quality: r.quality, speed: g.speed, paused: g.paused, state: g.state, hq: Math.ceil(g.hq.health.hp), credits: Math.floor(g.res.credits), towers: g.towers.length, squads: g.squads.length, enemies: g.enemies.length, canvas }));
  if (sync?.isHost && mp!.settings.mode !== 'versus') { // t226: the match outlives this page
    if (mp!.resume?.ov) ov!.restore(mp!.resume.ov);
    if (mp!.resume) g.toast('Your match is back. Friends get in again with the same code.', '#9ff7b0');
    let n = 0; const save = () => { sync.checkpoint(n++ % 3 === 0); };
    const timer = window.setInterval(save, 8000); g.bus.on('wave', (e) => { if (!e.active) { n = 0; save(); } });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sync.checkpoint(true); }); window.addEventListener('pagehide', () => sync.checkpoint());
    g.bus.on('gameover', () => dropRoom('host')); // Freeplay after a win saves again
    const box = new NetBox(sync.net.code); sync.net.onTaken = () => { g.paused = true; clearInterval(timer); dropRoom('host'); setTabRoom(null); box.on({ k: 'taken' }); };
  }
  setReportHooks({ pause: () => { if (mp || g.paused) return; g.paused = true; return () => { g.paused = false; }; }, save: () => (ov ? undefined : snapshot(g, diffId)) });
  window.__game = Object.assign(testHooks(g, view, hud, click, r), {
    report: { build: (c: ReportCategory, d: string, shot = true) => buildReport(c, d, shot), submit, queued, issueUrl, reportText, transport, cooldownLeft, BUILD, open: openBugReport, flush: flushQueue, last: reportLast, capturePng },
    shakeTest: (n: number, a = 16) => { for (let i = 0; i < n; i++) g.shake(a); return g.shakeAmt; },
    shakeState: () => ({ amt: g.shakeAmt, scale: g.shakeScale, calls: g.shakeCalls }),
    pauseMenu: () => ({ visible: !pauseMenu.el.hidden }),
    tutorial: () => ({ active: !!tut?.active, step: tut?.i ?? -1, steps: tut?.steps ?? 0, done: Tutorial.done(), visible: !(document.getElementById('tutorial')?.hidden ?? true) }),
    tutNext: () => tut?.go(tut.i + 1), tutSkip: () => tut?.finish(),
    panel: () => ({ hidden: document.body.classList.contains('panel-hidden'), sideW: document.getElementById('side')!.getBoundingClientRect().width, stored: LS.get('bof.panelHidden') }),
    togglePanel,
    voice: () => ({ on: voiceOn, log: [...voiceLog] }),
    towerList: () => TOWERS.filter((t) => t.kind !== 'path').map((t) => [t.id, t.footprint ?? 1, PATHS[t.id] ? 9 : 0]),
    los: { canSee: (i: number, x: number, y: number) => canSee(g, g.towers[i], { x, y }), blockers: () => losBlockers(g) },
    diff: () => ({ ...g.diff, total: g.waves.total, freeplay: g.waves.freeplay, dartCost: towerById('dart_monkey').tiers[0].cost }),
    skipTo: (n: number) => g.waves.skipTo(n),
    freeplay: () => g.startFreeplay(),
    allies: () => g.allies.map((e) => ({ id: e.data.id, hp: Math.round(e.hp), x: Math.round(e.x), y: Math.round(e.y), d: Math.round(e.progress), power: e.allyPower })),
    hypnoTest: (enemyId = 'red') => { const e = g.spawnEnemy(enemyId, 300); for (let i = 0; i < 3; i++) e.update(g, 1 / 30); const ok = g.hypnotize(e, null, 1); return { ok, ally: e.ally, hp: e.hp, max: e.maxHp }; },
    bosses: () => g.enemies.filter((e) => e.alive && e.data.bossKit).map((e) => ({ id: e.data.id, phase: e.bossPhase, hp: Math.round(e.hp), max: Math.round(e.maxHp), shield: Math.round(e.shield), size: e.data.size })),
    spawn: (id: string, lane?: number, frac?: number, hpMul = 1) => { if (lane === undefined) return g.spawnEnemy(id, 0).uid; const L = lane % g.paths.length; return g.spawnEnemy(id, g.paths[L].length * (frac ?? 0), 0, L, hpMul).uid; },
    damageBoss: (frac: number) => { for (const e of g.enemies) if (e.alive && e.data.bossKit) { e.shield = 0; e.hp = Math.max(1, e.maxHp * frac); } },
    stats: () => ({ ...g.stats }),
    // t104 fusion + predictive aiming
    fusion: (i: number) => { const t = g.towers[i]; if (!t) return null; const fp = g.fusionPartner(t);
      return { id: t.data.id, uid: t.uid, tier: t.tier, fused: t.fused, max: t.main != null, up: upKey(t.up), open: t.open, name: t.t.name, sell: t.sellValue, invested: t.invested, partner: fp ? g.towers.indexOf(fp) : -1,
        fee: t.main != null ? fusionFee(t.data, t.up) : 0, branch: t.main, dmg: t.t.combat?.damage ?? 0, rate: t.t.combat?.fireRate ?? 0, range: t.t.combat?.range ?? 0, pierce: t.t.combat?.pierce ?? 0, maxHp: t.health.max, scale: t.t.visual.scale ?? 1, x: t.x, y: t.y }; },
    fuse: (i: number, j?: number) => g.fuseTowers(g.towers[i], j == null ? null : g.towers[j]),
    setLead: (on: boolean) => { g.leadAim = on; },
    // t105 hooks
    upgradePath: (i: number, p: number) => { const t = g.towers[i]; return !!t && t.upgrade(g, p); },
    pathInfo: (i: number) => { const t = g.towers[i]; if (!t) return null;
      return { id: t.data.id, up: [...t.up], steps: upCount(t.up), open: t.open, main: t.main, name: t.t.name, elem: t.elem ?? null, glow: t.t.visual.glow ?? null, power: towerPower(t.t), costs: [0, 1, 2].map((p) => t.upCost(g, p)), paths: PATHS[t.data.id]?.map((q) => q.steps.map((x) => x.name)) ?? null }; },
    recipe: (i: number) => { const t = g.towers[i]; if (!t) return null; const rp = g.recipePartner(t); return rp ? { id: rp.r.id, partner: g.towers.indexOf(rp.o), known: isDiscovered(rp.r.id) } : null; },
    fuseRecipe: (i: number, j?: number) => { const nt = g.fuseRecipe(g.towers[i], j == null ? null : g.towers[j]); return nt ? g.towers.indexOf(nt) : -1; },
    discovered: () => discovered(),
    prox: (i: number) => { const t = g.towers[i]; return t ? { elem: t.prox?.elem ?? null, from: t.prox?.elemFrom ? g.towers.indexOf(t.prox.elemFrom) : -1, support: t.prox?.support ? g.towers.indexOf(t.prox.support) : -1, rate: t.buffs.totals.ratePct } : null; },
    proxNow: () => updateProximity(g),
    tune: { PROX, RAGE, CRIT, OVERLOAD, KNOCK },
    // t107 hooks
    fx2d: () => ({ live: r.fx2d.live, particles: r.fx2d.particleCount, cap: r.fx2d.cap, spawned: r.fx2d.spawned, explosions: r.fx2d.explosions, reduceFlash: r.fx2d.reduceFlash, combat: { ...r.fx2d.combat }, attachedMuzzles: r.fx2d.attachedMuzzles, kinds: r.fx2d.kindCounts() }),
    popfx: () => ({ ...r.popfx.stats, live: r.popfx.shards.length, marks: r.popfx.marks.length, solids: r.popfx.solids.length, engine: !!r.popfx.engine }),
    deathFx: () => ({ seq: g.deathSeq, last: g.deaths.slice(-6).map((d) => ({ id: d.id, cause: d.cause, layer: d.layer, boss: d.boss, shatter: d.shatter, dx: +d.dx.toFixed(2), dy: +d.dy.toFixed(2) })), debris: r.debris.live.length, ground: r.debris.ground.length, cap: r.debris.cap, stats: r.debris.stats, byCause: g.stats.deathFx, slowT: g.slowT, kinds: r.debris.live.reduce((m, f) => { m[f.k] = (m[f.k] ?? 0) + 1; return m; }, {} as Record<number, number>), maxZ: Math.max(0, ...r.debris.live.map((f) => f.z)) }),
    debrisBias: () => { const fl = r.debris.live.filter((f) => f.k !== 3 && f.k !== 4 && Math.abs(f.vx) > 10); return fl.length ? fl.filter((f) => f.vx > 0).length / fl.length : null; },
    /** Kill an enemy with a given damage type from a point (x, y) -> death effect of that cause. */
    killWith: (uid: number, type: string, fx?: number, fy?: number, elem?: string) => { const e = g.enemies.find((x) => x.uid === uid); if (!e) return false; e.takeDamage(g, (e.hp + e.shield) * 4 + 60, type as never, fx != null ? { x: fx, y: fy! } : undefined, elem ? { elem: elem as never, antiAir: true, ap: true } : { antiAir: true, ap: true }); return !e.alive; },
    // t106 hooks
    boosts: () => ({ overload: g.overload, cost: overloadCost(g.overload), rageT: g.rageT, rageCd: g.rageCd, crit: g.critPct, rateMul: g.rateMul(), stats: { crits: g.stats.crits, kb: g.stats.knockbacks, rages: g.stats.rages } }),
    buyOverload: () => g.buyOverload(),
    rage: () => g.activateRage(),
    // t109 Threat Brief / contracts / Overload Routing
    threatBrief: () => {
      const cur = g.waves.plan(g), next = g.waves.plan(g, g.waves.index + 1);
      return { unlocked: g.briefUnlocked(), contracts: g.contractsUnlocked(), routing: g.routingUnlocked(),
        contract: g.contract, route: g.overloadRoute, overload: g.overload, status: g.briefStatus(),
        waves: [cur, next].filter(Boolean).map((p) => ({ wave: p!.wave, boss: p!.boss, hpMul: p!.hpMul,
          groups: p!.groups.map((x) => ({ id: x.id, name: x.name, count: x.count, hp: x.hp, cls: x.cls, air: x.air, lanes: x.lanes })),
          queue: p!.queue })) };
    },
    setContract: (id: string) => g.setContract(id as import('./systems/Contracts').ContractId),
    setOverloadRoute: (id: string) => g.setOverloadRoute(id as import('./systems/Boosts').OverloadRoute),
    towerDmgMul: (id: string) => { const d = ENEMIES[id]; return d ? g.towerDmgMul({ data: d }) : 1; },
    setOverload: (n: number) => { g.overload = Math.max(0, n) | 0; },
    incomeMul: () => g.incomeMul(),
    waveBonusMul: () => g.waveBonusMul(),
    setTargeting: (i: number, m: string) => { const t = g.towers[i]; if (t) g.setTargeting(t, m as never); return t?.targeting; },
    pick: (i: number) => { const t = g.towers[i]; if (!t || !t.t.combat) return null; const f = { hitsAir: t.data.hitsAir ?? true, hitsGround: t.data.hitsGround ?? true, antiAir: !!t.data.antiAir }; const e = pickTarget(g.enemies, t, t.range(t.t.combat.range), t.targeting, f); return e ? e.uid : null; },
    predict: (uid: number, t: number) => { const e = g.enemies.find((x) => x.uid === uid); return e ? e.predict(g, t) : null; },
    // t103 element combos
    elemTune: ELEM_TUNE,
    elemTowers: () => TOWERS.filter((t) => t.element).map((t) => ({ id: t.id, el: t.element, status: t.tiers[0].combat?.status ?? 0 })),
    elemState: (uid: number) => { const e = [...g.enemies, ...g.allies].find((x) => x.uid === uid); return e ? { ...e.el, alive: e.alive, hp: e.hp, maxHp: e.maxHp, stunT: e.stunT, x: e.x, y: e.y, armor: e.armor } : null; },
    elemHit: (uid: number, elem: string | null, dur: number, dmg: number, type = 'magic', heavy = false) => { const e = g.enemies.find((x) => x.uid === uid); if (!e) return -1;
      return e.takeDamage(g, dmg, type as import('./core/types').DamageType, undefined, { ap: true, antiAir: true, heavy, ...(elem ? { elem: elem as import('./core/types').Element, elemDur: dur } : {}) }); },
    elemPlace: (uid: number, x: number, y: number) => { const e = g.enemies.find((q) => q.uid === uid); if (e) { e.x = x; e.y = y; } },
    killAll: () => { let n = 0; for (const e of [...g.enemies]) if (e.alive) { e.shield = 0; (e as unknown as { die(g: Game, o: number): void }).die(g, 0); n++; } return n; },
    powerMode: () => view.power,
    focus: (x: number, y: number, z?: number) => r.focus(x, y, z),
    towerCost: (id: string) => towerById(id).tiers[0].cost,
    waveLabel: () => document.getElementById('wave')!.textContent,
    enemyIds: () => Object.values(ENEMIES).map((d) => ({ id: d.id, hp: d.hp, flying: d.flying, boss: !!d.boss, kit: !!d.bossKit })),
    boxSelect, command, sfxCount: () => ({ ...sfxCount }), fpSfx: () => ({ ...fpCount, engine: engineOn, played: sfx.fpPlayed, level: +sfx.engineLevel.toFixed(3) }),
    ambSfx: () => ({ kind: sfx.ambKind, level: sfx.ambLevel, wind: sfx.ambWind, gulls: sfx.gulls, crashes: sfx.crashes, calls: ambCalls, h: +ambH.toFixed(2), surf: sfx.ambSurf, near: sfx.ambNear }),
    sfx2d: () => get2dSfxDiagnostics(),
    sfx3d: () => sfx.spInfo(),
    mix: () => sfx.mixInfo(),
    mixPeaks: () => sfx.mix?.peaks() ?? null, music: () => music.info(),
    sfx3dAt: (n: Sfx3dName, x: number, y: number, lift = 1.5) => sfx.at3d(n, x, y, lift),
    sfx3dMeter: (ms = 500) => sfx.spMeter(ms),
    sfx3dTime: (n = 400) => { const t0 = performance.now(); for (let i = 0; i < n; i++) sfx.at3d('rifle', (i * 37) % g.map.width, (i * 53) % g.map.height, 2); return +((performance.now() - t0) / n).toFixed(4); },
    sfx2dReset: () => reset2dSfxDiagnostics(),
    sfxMap: () => sfx.mapInfo(), sfxHeard: () => ({ ...scout.stats }), noise: (n: Sfx3dName, x?: number, y?: number) => g.noise(n, x, y),
    sfx2dFire: (type: string, tier = 0) => g.sfx2dFire(type, tier),
    sfx2dDeath: (kind: EnemyDeathSound) => playEnemyDeath(kind),
    sfx2dCue: (kind: GameCue) => playGameCue(kind),
    fpsStart: () => { fps.sample = []; },
    fpsStop: () => { const s = fps.sample ?? []; fps.sample = null; const f = s.map((x) => 1 / Math.max(1e-4, x)).sort((a, b) => a - b); return { frames: s.length, avg: s.length / Math.max(1e-6, s.reduce((a, b) => a + b, 0)), p5: f[Math.floor(f.length * 0.05)] ?? 0, min: f[0] ?? 0, quality: r.quality, parts: r.parts.n }; },
    fpsNow: () => ({ fps: fps.cur, quality: r.quality }),
    setQuality: (q: number) => r.setQuality(q),
    keyFps: () => !!fpsEl && !fpsEl.hidden,
    // ---- multiplayer hooks (null in single player)
    mp: () => sync && ({ net: g.net, mode: g.mode, pid: sync.localPid, role: sync.localRole, snaps: sync.snaps, code: sync.net.code, players: sync.players.map((p) => p.pid),
      credits: g.res.credits, all: sync.isHost ? sync.players.map((p) => sync.creditsOf(p.pid)) : [...sync.allCredits], pings: g.pings.map((p) => ({ ...p })), telegraphs: g.telegraphs.map((t) => ({ label: t.label, lane: t.lane })),
      vs: sync.isHost ? sync.versus?.s ?? null : sync.vs, allow: [...sync.allowAlly], waveCountdown: sync.waveCountdown, towers: g.towers.map((t) => ({ id: t.data.id, owner: t.owner, tier: t.tier, c: t.cell.c, r: t.cell.r, disabled: t.disabledT })),
      enemies: g.enemies.map((e) => ({ id: e.data.id, smoke: e.smokeT, surge: e.surgeT, lane: e.lane })), stats: { combos: g.stats.combos } }),
    mpPing: (kind: PingKind, x: number, y: number) => sync?.ping(kind, { x, y }),
    mpDonate: (to: number, amount: number) => sync?.donate(to, amount),
    mpAllow: (on: boolean) => { sync?.allowAlly.set(sync.localPid, on); sync?.setAllow(on); },
    mpCard: (id: string, lane: number) => sync?.card(id, lane),
    mpSpell: (id: string, x: number, y: number) => sync?.spell(id, { x, y }),
    mpDigest: () => sync?.digest() ?? null,
    /** Quantized full-state hash for host-vs-client drift checks (compare while the host is paused). */
    mpStateHash: () => {
      if (!sync) return null;
      const q = (n: number, k = 1) => Math.round(Math.round(n * 10) / 10 / k); // via the snapshot's 0.1 rounding
      const parts = {
        wave: `${g.waves.index}:${g.waves.active ? 1 : 0}`, hq: String(q(g.hq.health.hp)),
        towers: g.towers.filter((t) => t.alive).map((t) => `${t.data.id}@${t.cell.c},${t.cell.r}:${t.tier}:${t.owner}:${t.targeting}`).sort().join(';'),
        squads: g.squads.filter((s) => s.alive).map((s) => `${s.data.id}:${s.owner}:${s.units.filter((u) => u.alive).map((u) => `${Math.round(Math.round(u.x) / 8)},${Math.round(Math.round(u.y) / 8)}`).join('/')}`).sort().join(';'),
        buildings: g.buildings.filter((b) => b.alive).map((b) => `${b.data.id}:${b.tier}:${b.owner}`).sort().join(';'),
        enemies: g.enemies.filter((e) => e.alive).map((e) => `${e.data.id}:${e.lane}:${q(e.progress, 8)}:${q(e.hp)}`).sort().join(';'),
        credits: (sync.isHost ? sync.players.map((p) => Math.floor(sync.creditsOf(p.pid))) : sync.players.map((p) => sync.allCredits[p.pid] ?? -1)).join(','),
      };
      const str = Object.values(parts).join('|');
      let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      return { h: (h >>> 0).toString(16), parts };
    },
    mpPause: (on: boolean) => { g.paused = on; },
    mpRequestDigest: () => sync?.requestDigest(),
    mpHostDigest: () => sync?.hostDigest ?? null,
    mpOpenPing: (x: number, y: number) => { const s = r.worldToScreen(x, y); netHud?.openPing(s.x, s.y, { x, y }); },
  });
}

/** Automation hooks for the headless Playwright playtest (and for debugging in devtools). */
function testHooks(g: Game, view: ViewState, hud: Hud, click: (p: Vec) => void, r: Renderer) {
  return {
    g,
    click,
    placeTower: (id: string, c: number, r: number) => !!g.placeTower(id, { c, r }),
    freeCells: () => { const out: [number, number][] = []; for (let r = 0; r < g.grid.rows; r++) for (let c = 0; c < g.grid.cols; c++) if (g.grid.isFree(c, r)) out.push([c, r]); return out; },
    deploy: (id: string, x: number, y: number) => !!g.deploySquad(id, { x, y }),
    organize: () => g.orderOrganizeFarms(),
    startWave: () => g.waves.start(g),
    save: () => { writeSave(g, g.diff.id as DifficultyId); return snapshot(g, g.diff.id as DifficultyId); },
    readSave,
    setSpeed: (n: number) => { g.speed = n; },
    addCredits: (n: number) => g.res.add(n),
    upgradeAll: () => { let n = 0; for (const t of g.towers) if (t.upgrade(g)) n++; return n; },
    research: (id: string) => g.researchUnit(id),
    selectTower: (i: number) => hud.select(g.towers[i] ?? null, null),
    selectSquad: (i: number) => hud.select(null, g.squads[i] ?? null),
    garrison: (i: number) => g.garrisonSquad(g.squads[i]),
    setView: (p: Partial<ViewState>) => Object.assign(view, p),
    farmCells: () => g.farms().map((f) => [f.cell.c, f.cell.r]),
    // camera (e2e converts world -> CSS px in the canvas)
    worldToScreen: (x: number, y: number) => r.worldToScreen(x, y),
    camFocus: (x: number, y: number, zoom?: number) => r.focus(x, y, zoom),
    camReset: () => { r.cam.zoom = r.minZoom; r.clamp(); },
    cam: () => ({ ...r.cam, minZoom: r.minZoom, vw: r.vw, vh: r.vh }),
    // base layer
    pads: () => g.pads.map((p) => ({ x: p.x, y: p.y, state: p.state, kind: p.building?.data.id ?? null })),
    build: (pad: number, id: string) => !!g.buildOnPad(g.pads[pad], id as 'supply'),
    finishBuilds: () => { for (const b of g.buildings) if (b.build) b.build.t = b.build.dur; },
    upgradeBuilding: (i: number) => g.buildings[i]?.upgrade(g) ?? false,
    train: (bIdx: number, unitId: string) => g.buildingsOf('barracks')[bIdx]?.enqueue(g, unitId) ?? false,
    power: (id: 'mac' | 'heal', x: number, y: number) => g.castPower(id, { x, y }),
    addEnergy: (n: number) => { g.energy = Math.min(100, g.energy + n); },
    lanePoint: (lane: number, frac: number) => { const p = g.paths[lane % g.paths.length]; return p.at(p.length * frac); },
    lanes: () => g.paths.length,
    sandbox: (tech = 2, pop = 60) => { g.techBonus = tech; g.popBonus = pop; g.deployCd = {}; if (g.res.scrap < 1000) g.res.add(1000 - g.res.scrap, 'scrap'); },
    // ---- RTS / t24-t25 hooks
    selectSquads: (idx: number[]) => { const l = idx.map((i) => g.squads[i]).filter(Boolean); hud.select(null, l[0] ?? null, l); return l.length; },
    selected: () => view.selSquads.map((q) => g.squads.indexOf(q)),
    moveGroup: (idx: number[], x: number, y: number, queue = false, formation: Formation = 'line') => g.moveGroup(idx.map((i) => g.squads[i]), { x, y }, queue, formation),
    move: (i: number, x: number, y: number, queue = false) => g.moveSquad(g.squads[i], { x, y }, queue),
    patrol: (i: number, pts: [number, number][]) => g.patrolSquad(g.squads[i], pts.map(([x, y]) => ({ x, y }))),
    squad: (i: number) => { const q = g.squads[i]; if (!q) return null; return { id: q.data.id, rally: q.rally, auto: q.auto, manual: q.manual, task: q.autoTask, autoHeal: q.autoHeal, lane: q.autoLane, owner: q.owner, waypoints: q.waypoints.length, patrol: q.patrol?.length ?? 0, patrolIdx: q.patrolIdx, stance: q.stance, targeting: q.targeting, formation: q.formation, face: q.face, center: q.center, n: q.units.length,
      units: q.units.map((u) => ({ x: u.x, y: u.y, hp: u.health.hp, max: u.health.max, stars: u.stars, xp: u.xp, garrison: u.garrison?.gName() ?? null, range: u.range(g), base: u.data.tiers[g.unitTier(u.data.id)].stats.range, dmgMul: u.dmgMul, rateMul: u.rateMul, stim: u.stimT })), cd: { ...q.abilityCd } }; },
    squadIndex: (id: string) => g.squads.findIndex((q) => q.data.id === id && q.alive),
    setStance: (i: number, st: Stance) => g.setStance(g.squads[i], st),
    setSquadTargeting: (i: number, m: TargetingMode) => g.setTargeting(g.squads[i], m),
    setTowerTargeting: (i: number, m: TargetingMode) => g.setTargeting(g.towers[i], m),
    ability: (i: number, id: AbilityId) => g.useAbility(g.squads[i], id),
    towerAbility: (i: number) => g.towers[i]?.useAbility(g) ?? false,
    towerInfo: (i: number) => { const t = g.towers[i]; return t ? { id: t.data.id, tier: t.tier, targeting: t.targeting, cd: t.abilityCd, sweep: !!t.sweep, ratePct: t.buffs.totals.ratePct, incomePct: t.buffs.totals.incomePct, garrisoned: t.garrisoned.length, slots: t.gSlots(), fixedAim: t.fixedAim, crates: t.farm?.crates ?? 0, x: t.x, y: t.y } : null; },
    towerIndex: (id: string) => g.towers.findIndex((t) => t.data.id === id),
    garrisonInto: (i: number, kind: 'env' | 'tower', j: number) => g.garrisonSquad(g.squads[i], kind === 'env' ? g.envs[j] : g.towers[j]),
    envs: () => g.envs.map((e) => ({ kind: e.kind, x: e.x, y: e.y, n: e.garrisoned.length, slots: e.gSlots() })),
    obstacles: () => g.obstacles.map((o) => ({ kind: o.kind, shortcut: !!o.shortcut, x: o.x, y: o.y, hp: o.hp, cells: o.cells.map((c) => [c.c, c.r]) })),
    cellFree: (c: number, rr: number) => g.grid.isFree(c, rr),
    barriers: () => g.barriers.map((b) => ({ id: b.data.id, x: b.x, y: b.y, hp: b.hp, fuse: b.fuse })),
    placeBarrier: (id: string, x: number, y: number) => !!g.placeBarrier(id, { x, y }),
    spawn: (id: string, lane: number, frac: number, hpMul = 1) => { const p = g.paths[lane % g.paths.length]; const e = g.spawnEnemy(id, p.length * frac, 0, lane % g.paths.length, hpMul); return e.uid; },
    enemy: (uid: number) => { const e = g.enemies.find((x) => x.uid === uid); return e ? { alive: e.alive, id: e.data.id, progress: e.progress, lane: e.lane, layers: e.layersPopped, route: !!e.route, remaining: e.remaining, hp: e.hp, maxHp: e.maxHp, shield: e.shield, shieldDown: e.shieldDown, armor: e.armor, stun: e.stunT, x: e.x, y: e.y, slow: e.slowAmt } : null; },
    killAllEnemies: () => { for (const e of g.enemies) e.alive = false; g.enemies = []; },
    addXp: (i: number, n: number) => { for (const u of g.squads[i].units) u.addXp(n); },
    spawnPickup: (x: number, y: number, v: number, kind: 'credit' | 'orb' | 'scrap') => g.spawnPickup(x, y, v, kind).uid,
    pickupsList: () => g.pickups.filter((p) => p.alive).map((p) => ({ uid: p.uid, kind: p.kind, x: p.x, y: p.y, v: p.value })),
    stats: () => ({ ...g.stats }),
    // ---- t26/t27 hooks: layers, shortcuts, damage text, scrap
    shortcuts: () => g.shortcuts.map((s) => ({ a: s.a, b: s.b, open: s.open, preview: s.preview, rerouted: s.rerouted, blocker: s.blocker ? { x: s.blocker.x, y: s.blocker.y, hp: s.blocker.hp, alive: s.blocker.alive } : null, cells: s.cells.length })),
    demolishShortcut: (i: number) => g.demolishShortcut(g.shortcuts[i]),
    blastAt: (x: number, y: number, r: number, dmg: number) => g.splash(x, y, r, dmg, 'explosive', { x, y }, 'boom', {}),
    pathLens: () => g.paths.map((p) => p.length),
    pathPoint: (lane: number, d: number) => g.paths[lane].at(d),
    selectShortcut: (i: number) => hud.selectShortcut(g.shortcuts[i] ?? null),
    selectHQ: () => hud.selectBase(g.hq, null),
    roadSpeed: (x: number, y: number) => g.roadSpeedMul({ x, y }),
    scrap: () => ({ scrap: g.res.scrap, earned: g.res.scrapEarned, spent: g.res.scrapSpent, by: { ...g.stats.scrapBy } }),
    setScrap: (n: number) => { const d = n - g.res.scrap; if (d > 0) g.res.add(d, 'scrap'); else if (d < 0) g.res.spend({ credits: 0, scrap: -d }); return g.res.scrap; },
    buyArmory: (id: string) => g.buyArmory(id as never),
    armory: () => [...g.armory],
    deployCost: (id: string) => g.deployCost(id),
    canDeploy: (id: string) => g.canDeploy(id),
    fieldBlock: (id: string) => g.fieldBlock(id),
    dmgNumber: (x: number, y: number, n: number, key?: number) => g.dmgNumber(x, y, n, '#ffffff', false, key),
    dmgEffects: () => g.effects.filter((e) => e.kind === 'dmg').map((e) => ({ text: e.text, val: e.val, hits: e.hits, crit: !!e.crit })),
    dmgPx: (zoom: number, crit = false) => dmgTextPx(zoom, crit),
    barSeen: (reset = false) => { const v = { ...r.barSeen }; if (reset) r.barSeen = { w: 0, h: 0, n: 0 }; return v; }, // t216
    glows: () => { let n = 0; for (let i = 0; i < r.parts.n; i++) if (r.parts.kind[i] === 0) n++; return n; }, // t216: glowing sparks alive on the 2D map (not pollen, dust or leaves)
    dmgSeen: (reset = false) => { const v = { ...r.dmgPxSeen }; if (reset) r.dmgPxSeen = { min: Infinity, max: 0, n: 0 }; return v; },
    zoomTo: (z: number) => { r.cam.zoom = z; r.clamp(); return r.cam.zoom; },
    zoomLimits: () => ({ min: r.minZoom, max: r.maxZoom }),
    effects: () => { const m: Record<string, number> = {}; for (const e of g.effects) m[e.kind] = (m[e.kind] ?? 0) + 1; return { ...m, shocks: g.shocks.length, shake: g.shakeAmt }; },
    view: () => ({ sel: view.selSquads.length, box: !!view.box, boxMode: view.boxMode, queue: view.queueMode, patrol: view.patrolMode }),
    fx: () => g.effects.length,
    setFormation: (f: Formation) => { g.formation = f; },
    state: () => ({
      credits: Math.floor(g.res.credits), lives: g.lives, wave: g.waves.index, waveActive: g.waves.active, state: g.state,
      towers: g.towers.length, units: g.units.length, squads: g.squads.length, enemies: g.enemies.length, kills: g.stats.kills,
      organizes: g.stats.organizes, pickups: g.stats.pickups, offline: g.towers.filter((t) => t.disabled).length,
      buffed: g.towers.filter((t) => t.buffs.count > 0).length + g.units.filter((u) => u.buffs.count > 0).length,
      garrisoned: g.units.filter((u) => u.garrison).length, sliding: g.towers.filter((t) => t.slide).length,
      hq: Math.ceil(g.hq.health.hp), hqMax: g.hq.health.max, pop: g.pop, popCap: g.popCap, tech: g.tech, energy: Math.floor(g.energy),
      buildings: g.buildings.map((b) => `${b.data.id}:${b.tier}${b.build ? '*' : ''}`), queued: g.buildings.reduce((n, b) => n + b.queue.length, 0),
      held: g.buildings.flatMap((b) => b.queue.filter((o) => o.held).map((o) => o.held)), trained: g.stats.trained, macHits: g.stats.macHits, supplyIncome: g.stats.supplyIncome,
      decals: g.decals.length, strikes: g.strikes.length,
    }),
  };
}

boot();

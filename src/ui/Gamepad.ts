// Gamepad / controller support (Xbox, PlayStation, Switch Pro… anything the browser
// exposes with the "standard" mapping). One rAF poll loop, three contexts:
//   1. First person (possessed tower / troop / bug): Possess registers `pad.fp`.
//   2. Menus and overlays (main menu, pause, game over, guides, bug report) and the
//      HUD focus mode (View / Back button): D-pad / left stick move a focus ring
//      between buttons by screen position, A presses, B backs out.
//   3. The 2D battlefield: the game registers `pad.game` (virtual cursor, see main.ts).
// The mouse / touch always win: moving the mouse hides the pad cursor until the pad is
// used again, so both can be used side by side.
import { goBack } from './back';

export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, HOME: 16 } as const;

export interface PadState {
  /** sticks after a radial dead zone, -1..1 */
  lx: number; ly: number; rx: number; ry: number;
  /** analog triggers 0..1 */
  lt: number; rt: number;
  down: (b: number) => boolean;
  /** went down this frame (with auto-repeat for the D-pad when `repeat` is set) */
  pressed: (b: number, repeat?: boolean) => boolean;
  released: (b: number) => boolean;
  /** human name of the connected pad */
  id: string;
}

/** A context handler; may return the button-hint line to show for the current situation. */
export type PadHandler = (s: PadState, dt: number) => string | void;

/** Registration points (the first-person view lives in a lazy chunk, so it plugs in here). */
export const pad = {
  game: null as PadHandler | null,
  fp: null as PadHandler | null,
  /** in-game HUD focus mode (View / Back toggles it) */
  hud: false,
  /** the pad was the last input device used */
  active: false,
  connected: false,
  /** test hook: a synthetic pad instead of navigator.getGamepads() */
  fake: null as null | { axes: number[]; buttons: number[]; id?: string },
  rumble(strong = 0.5, weak = 0.5, ms = 120) {
    if (!pad.active) return;
    try {
      const gp = firstPad() as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null;
      void gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => { /* */ });
    } catch { /* */ }
  },
};

const DEAD = 0.18;
function firstPad(): Gamepad | null {
  try { for (const gp of navigator.getGamepads?.() ?? []) if (gp && gp.connected) return gp; } catch { /* */ }
  return null;
}
function stick(x: number, y: number): [number, number] {
  const m = Math.hypot(x, y);
  if (m < DEAD) return [0, 0];
  const k = Math.min(1, (m - DEAD) / (1 - DEAD)) / m;
  return [x * k, y * k];
}

let prev: boolean[] = [];
const held: number[] = []; // seconds each button has been held (for repeat)
let repeatFire = new Set<number>();
let last = 0;

function read(dt: number): PadState | null {
  let axes: readonly number[], vals: number[], id: string;
  if (pad.fake) { axes = pad.fake.axes; vals = pad.fake.buttons; id = pad.fake.id ?? 'Test pad'; }
  else {
    const gp = firstPad();
    if (!gp) { pad.connected = false; return null; }
    pad.connected = true;
    axes = gp.axes; vals = gp.buttons.map((b) => (typeof b === 'number' ? b : b.value || (b.pressed ? 1 : 0))); id = gp.id;
  }
  const now = vals.map((v, i) => (i === BTN.LT || i === BTN.RT ? v > 0.35 : v > 0.5));
  repeatFire = new Set();
  for (let i = 0; i < now.length; i++) {
    if (now[i]) {
      const h = (held[i] ?? 0) + dt; const before = held[i] ?? 0; held[i] = h;
      // first repeat after 0.38 s, then every 0.11 s
      if (h > 0.38 && Math.floor((h - 0.38) / 0.11) !== Math.floor(Math.max(0, before - 0.38) / 0.11)) repeatFire.add(i);
    } else held[i] = 0;
  }
  const p = prev; prev = now;
  const [lx, ly] = stick(axes[0] ?? 0, axes[1] ?? 0), [rx, ry] = stick(axes[2] ?? 0, axes[3] ?? 0);
  return {
    lx, ly, rx, ry, lt: vals[BTN.LT] ?? 0, rt: vals[BTN.RT] ?? 0, id,
    down: (b) => !!now[b],
    pressed: (b, rep = false) => (!!now[b] && !p[b]) || (rep && repeatFire.has(b)),
    released: (b) => !now[b] && !!p[b],
  };
}

// ------------------------------------------------------------ menu / overlay navigation
const MODALS = ['#leave-ask', '#audio-menu', '#gfx-menu', '#touch-editor', '#bug-report', '#friends-box', '#service-record', '#combo-guide', '#ps-pause-ov:not([hidden])', '#pause-menu:not([hidden])', '#ov-screen:not([hidden])', '#gameover.show', '#menu.show'];
const FOCUSABLE = 'button, [role=button], a[href], input:not([type=hidden]), select, textarea, .card, .troop, .map-pick';

export function visible(el: Element): boolean {
  const h = el as HTMLElement;
  if (h.closest('[hidden]')) return false;
  const r = h.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const cs = getComputedStyle(h);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05;
}
/** The overlay that currently owns the screen, if any (topmost first). */
export function activeModal(): HTMLElement | null {
  for (const sel of MODALS) { const el = document.querySelector<HTMLElement>(sel); if (el && visible(el)) return el; }
  return null;
}
function focusables(root: Element): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((e) => !(e as HTMLButtonElement).disabled && visible(e) && !e.closest('#game, #pad-cursor'));
}
let focused: HTMLElement | null = null;
function setFocus(el: HTMLElement | null) {
  focused?.classList.remove('pad-focus');
  focused = el;
  if (!el) return;
  el.classList.add('pad-focus');
  try { el.focus({ preventScroll: true }); } catch { /* */ }
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
/** Move the focus ring to the best button in a direction (screen-space spatial nav). */
function moveFocus(root: Element, dx: number, dy: number) {
  const list = focusables(root);
  if (!list.length) { setFocus(null); return; }
  if (!focused || !list.includes(focused)) { setFocus(list[0]); return; }
  const a = focused.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best: HTMLElement | null = null, bs = Infinity;
  for (const e of list) {
    if (e === focused) continue;
    const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const vx = cx - ax, vy = cy - ay;
    const along = vx * dx + vy * dy; // distance in the pushed direction
    if (along <= 4) continue;
    const across = Math.abs(vx * dy - vy * dx);
    const s = along + across * 2.2;
    if (s < bs) { bs = s; best = e; }
  }
  if (best) setFocus(best);
}
function press(el: HTMLElement) {
  if (el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'number')) { el.focus(); return; }
  el.click();
}
function escape() {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }));
}

let navT = 0;
/** Menu / overlay navigation. Returns true when the input was consumed. */
function navigate(root: Element, s: PadState, dt: number, modal: HTMLElement | null): void {
  // stick as a D-pad with its own repeat
  let dx = (s.pressed(BTN.RIGHT, true) ? 1 : 0) - (s.pressed(BTN.LEFT, true) ? 1 : 0);
  let dy = (s.pressed(BTN.DOWN, true) ? 1 : 0) - (s.pressed(BTN.UP, true) ? 1 : 0);
  navT -= dt;
  const m = Math.hypot(s.lx, s.ly);
  if (!dx && !dy && m > 0.55) {
    if (navT <= 0) { if (Math.abs(s.lx) > Math.abs(s.ly)) dx = Math.sign(s.lx); else dy = Math.sign(s.ly); navT = navT < -0.2 ? 0.32 : 0.16; }
  } else if (m <= 0.55) navT = -1;
  if (!focused || !root.contains(focused) || !visible(focused)) { // an upgrade was bought and the panel redrew: stay on that path (or the next open one)
    const p = focused?.dataset.path, again = p == null ? null : root.querySelector<HTMLElement>(`#sel-panel [data-path="${p}"]`) ?? root.querySelector<HTMLElement>('#sel-panel [data-path]');
    setFocus(again ?? focusables(root)[0] ?? null);
  }
  if (dx || dy) moveFocus(root, dx, dy);
  if (s.pressed(BTN.A) && focused) { press(focused); pad.rumble(0, 0.25, 40); }
  if (s.pressed(BTN.B)) {
    if (!modal) { pad.hud = false; setFocus(null); return; } // leave HUD focus mode
    const close = modal.querySelector<HTMLElement>('#leave-no, #gm-close, #cg-close, #sr-close, .br-close, #ps-resume, #pm-resume, [data-close]');
    if (close && visible(close)) close.click(); else if (!goBack()) escape();
  }
  if (s.pressed(BTN.START)) {
    const resume = modal?.querySelector<HTMLElement>('#pm-resume, #ps-resume');
    if (resume && visible(resume)) resume.click();
  }
  if (s.pressed(BTN.BACK) && !modal) { pad.hud = false; setFocus(null); }
}

/** Jump into HUD focus mode on a specific button (e.g. the first open upgrade path). */
export function padFocus(el: HTMLElement | null) { if (!el) return; pad.hud = true; setFocus(el); }
/** Current HUD focus target (tests). */
export function padFocused() { return focused; }

// ------------------------------------------------------------ on-screen hint chip
let chip: HTMLElement | null = null;
function hint(text: string) {
  if (!chip) { chip = document.createElement('div'); chip.id = 'pad-hint'; document.body.appendChild(chip); }
  if (chip.textContent !== text) chip.textContent = text;
  chip.hidden = !text;
}

// ------------------------------------------------------------ main loop
let started = false;
export function startGamepad() {
  if (started) return; started = true;
  (window as unknown as { __pad?: unknown }).__pad = { pad, tick, activeModal, focused: () => focused && (focused.id || focused.textContent?.trim().slice(0, 40)), hint: () => (chip && !chip.hidden ? chip.textContent : '') };
  addEventListener('gamepadconnected', (e) => { pad.connected = true; toastPad(`🎮 Controller connected — ${(e as GamepadEvent).gamepad.id.replace(/\(.*$/, '').trim() || 'gamepad'}`); });
  addEventListener('gamepaddisconnected', () => { pad.connected = !!firstPad(); if (!pad.connected) { pad.active = false; pad.hud = false; setFocus(null); hint(''); } });
  // any mouse / touch / key use hands control back to that device
  const off = () => { if (pad.active) { pad.active = false; setFocus(null); hint(''); document.body.classList.remove('pad-on'); } };
  addEventListener('mousemove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) off(); }, true);
  addEventListener('pointerdown', (e) => { if (e.isTrusted) off(); }, true);
  const loop = (t: number) => {
    const dt = Math.min(0.1, last ? (t - last) / 1000 : 0.016); last = t;
    try { tick(dt); } catch (e) { console.error('[pad]', e); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
function toastPad(text: string) {
  const t = document.getElementById('toasts');
  if (t && document.getElementById('game')?.offsetParent) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = text; t.appendChild(d); setTimeout(() => d.remove(), 3000); }
}

function anyInput(s: PadState) {
  if (s.lx || s.ly || s.rx || s.ry || s.lt > 0.35 || s.rt > 0.35) return true;
  for (let i = 0; i <= 16; i++) if (s.down(i)) return true;
  return false;
}

/** One frame of controller input (exported for the e2e test). */
export function tick(dt: number) {
  const s = read(dt);
  if (!s) return;
  if (!pad.active) {
    if (!anyInput(s)) return;
    pad.active = true; document.body.classList.add('pad-on');
    dispatchEvent(new CustomEvent('bof-pad-input', { detail: s.id }));
  } else if (anyInput(s)) {
    const edge = s.lx !== 0 || s.ly !== 0 || s.rx !== 0 || s.ry !== 0 || s.lt > 0.35 || s.rt > 0.35;
    let pressed = edge;
    if (!pressed) for (let i = 0; i <= 16; i++) if (s.pressed(i)) { pressed = true; break; }
    if (pressed) dispatchEvent(new CustomEvent('bof-pad-input', { detail: s.id }));
  }
  const modal = activeModal();
  if (pad.fp && document.body.classList.contains('possess-on') && !document.querySelector('#ps-pause-ov:not([hidden])') && !document.getElementById('bug-report')) {
    setFocus(null);
    hint(pad.fp(s, dt) || fpHint); return;
  }
  if (modal) { hint(modalHint); navigate(modal, s, dt, modal); return; }
  if (pad.hud) { hint(hudHint); navigate(document.getElementById('app') ?? document.body, s, dt, null); return; }
  if (focused) setFocus(null);
  if (pad.game) hint(pad.game(s, dt) || gameHint);
}
const modalHint = 'Ⓐ Select · Ⓑ Back · ✚/Ⓛ Move';
const hudHint = 'HUD · Ⓐ Press · Ⓑ / ⧉ Back to map';
const fpHint = 'RT Fire · LT Scope · Ⓐ Ability · Ⓨ Vehicle · Ⓑ Tactical map · ☰ Pause';
const gameHint = 'Ⓐ Select/Place · Ⓧ Order/Upgrade · Ⓑ Cancel · Ⓨ Wave · LB/RB Towers · LT/RT Zoom · ⧉ HUD · ☰ Pause';

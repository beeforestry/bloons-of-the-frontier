// A clear way back into first person after opening the tactical map, for controller, keyboard and touch.
import './returnFp.css';
import { pad, activeModal } from './Gamepad';

type Device = 'pad' | 'key' | 'touch';
let device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key';
let padId = '';
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  addEventListener('pointerdown', (e) => { if (e.isTrusted) device = e.pointerType === 'touch' ? 'touch' : 'key'; }, true);
  addEventListener('touchstart', () => { device = 'touch'; }, { capture: true, passive: true });
  addEventListener('mousemove', (e) => { if (e.isTrusted && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) device = 'key'; }, true);
  addEventListener('keydown', (e) => { if (e.isTrusted) device = 'key'; }, true);
  addEventListener('gamepadconnected', (e) => { padId = (e as GamepadEvent).gamepad.id; }, true);
  addEventListener('bof-pad-input', (e) => { device = 'pad'; padId = (e as CustomEvent<string>).detail || padId; });
  addEventListener('gamepaddisconnected', () => {
    let connected = false;
    try { connected = Array.from(navigator.getGamepads?.() ?? []).some((p) => !!p?.connected); } catch { /* */ }
    if (!connected && !pad.fake && device === 'pad') device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key';
  });
}
listen();

export function inputDevice(): Device {
  if (device === 'pad' && !pad.active && !pad.connected && !pad.fake) {
    // The controller went away.
    return matchMedia('(pointer: coarse)').matches ? 'touch' : 'key';
  }
  return device;
}

export function backGlyph(): string {
  let id = pad.fake ? (pad.fake.id ?? '') : padId;
  if (!pad.fake) { try { id = Array.from(navigator.getGamepads?.() ?? []).find((p) => !!p?.connected)?.id ?? id; } catch { /* */ } }
  if (/xbox|xinput|045e|nintendo|057e/i.test(id)) return 'B';
  if (/054c|dualshock|dualsense|playstation|sony|wireless controller/i.test(id)) return '○';
  return 'B / ○';
}

export interface ReturnState {
  /** there is a placement, aiming mode or selection that B cancels first */
  cancelFirst: boolean;
  /** E controls another selected tower / squad in Tower Defense */
  otherSelected?: boolean;
}

function setLabel(el: HTMLElement, key: string, before: string, text: string) {
  const sig = JSON.stringify([key, before, text]);
  if (el.dataset.returnLabel === sig) return;
  el.dataset.returnLabel = sig;
  el.replaceChildren();
  if (before) el.append(document.createTextNode(before + ' '));
  if (key) {
    const k = document.createElement('kbd');
    k.className = 'return-fp-key';
    k.textContent = key;
    el.append(k);
  }
  const t = document.createElement('span');
  t.textContent = text;
  el.append(t);
}

export function returnLabel(label: string, survival: boolean, st: ReturnState) {
  const d = inputDevice();
  if (d === 'pad') {
    if (pad.hud) return { key: backGlyph(), before: '', text: `Leave HUD · ${label}` };
    if (st.cancelFirst) return { key: backGlyph(), before: 'Hold', text: label };
    return { key: backGlyph(), before: '', text: label };
  }
  if (d === 'touch') return { key: '', before: '', text: `👁 ${label}` };
  return { key: survival ? 'E / Tab' : 'E', before: '', text: label };
}

export class ReturnFP {
  readonly button: HTMLButtonElement;
  private last = 0;
  private pressing = false;
  private lastTrigger = 0;
  private timer: number;

  private trigger() {
    const now = performance.now();
    if (now - this.lastTrigger < 350) return;
    if (!this.h.available()) return;
    this.lastTrigger = now;
    this.pressing = false;
    this.button.blur();
    this.h.back();
  }

  constructor(private h: {
    survival: boolean;
    available(): boolean;
    state(): ReturnState;
    back(): void;
  }) {
    const existing = h.survival ? document.getElementById('ov-fp') : null;
    if (existing instanceof HTMLButtonElement) {
      this.button = existing;
      this.button.onclick = null;
    } else {
      this.button = document.createElement('button');
      this.button.type = 'button';
      this.button.id = 'return-fp';
      this.button.hidden = true;
      (document.getElementById('stage') ?? document.body).appendChild(this.button);
    }
    this.button.dataset.returnBound = '1';
    this.button.classList.add('return-fp');
    this.timer = window.setInterval(() => this.update(), 150);
    // Freeze DOM mutations & repositioning while a finger/pointer is down so iOS Safari never cancels the tap.
    this.button.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.pressing = true;
    });
    this.button.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      const wasPressing = this.pressing;
      this.pressing = false;
      if (wasPressing && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
        const r = this.button.getBoundingClientRect();
        if (e.clientX >= r.left - 8 && e.clientX <= r.right + 8 && e.clientY >= r.top - 8 && e.clientY <= r.bottom + 8) {
          e.preventDefault();
          this.trigger();
        }
      }
    });
    this.button.addEventListener('pointercancel', (e) => { e.stopPropagation(); this.pressing = false; });
    this.button.addEventListener('pointerleave', () => { this.pressing = false; });
    this.button.addEventListener('click', (e) => { e.stopPropagation(); this.trigger(); });
    for (const t of ['touchstart', 'touchend']) this.button.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    // Space is "start wave" in Tower Defense; don't also treat a focused prompt as a second action.
    this.button.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); this.trigger(); }
    });
  }

  dispose() { clearInterval(this.timer); }

  update(force = false) {
    if (this.pressing) return;
    const now = performance.now();
    if (!force && now - this.last < 100) return;
    this.last = now;
    const fpExit = document.getElementById('ps-exit');
    if (fpExit) {
      if (fpExit.dataset.returnOriginal === undefined) fpExit.dataset.returnOriginal = fpExit.textContent ?? '';
      const touch = document.body.classList.contains('ps-touch-on');
      const text = inputDevice() === 'pad' ? (touch ? '🗺 Map · ' : '🗺 Tactical map · ') + backGlyph() : fpExit.dataset.returnOriginal;
      if (fpExit.textContent !== text) fpExit.textContent = text;
    }
    if (this.h.survival) {
      if (this.button.hidden) return;
      const down = this.button.dataset.down === '1';
      const l = returnLabel(down ? 'Watch the team' : 'Back to first person', true, this.h.state());
      setLabel(this.button, l.key, l.before, l.text);
      this.positionSurvival();
      return;
    }
    const show = this.h.available() && !activeModal();
    if (this.button.hidden === show) this.button.hidden = !show;
    if (!show) return;
    const st = this.h.state();
    const l = returnLabel('Back to first person', false, { ...st, otherSelected: false });
    if (inputDevice() === 'key' && st.otherSelected) {
      setLabel(this.button, '', '', '👁 Back to first person');
      this.button.title = 'Click to return to the previous unit. E controls the selected unit.';
    } else {
      setLabel(this.button, l.key, l.before, l.text);
      this.button.title = 'Back to first person';
    }
    this.positionMap();
  }

  private positionSurvival() {
    // Sit below every survival HUD strip at the top (pills, objective banner, supply drop / nest chips, feed...),
    // and above the tower shop, so the way back never covers a readout.
    const root = document.getElementById('ov-ui');
    if (!root) return;
    const rb = root.getBoundingClientRect();
    const b = this.button.getBoundingClientRect();
    const h = b.height || 44, w = b.width || 200;
    let top = 52;
    const sels = ['#ov-hud', '#ov-safe', '#ov-round', '#ov-banner', '#ov-event', '#ov-down', '#ov-boss', '#ov-feed', '#ov-scent', '#ov-perks', '#ov-leave'];
    const boxes: DOMRect[] = [];
    for (const sel of sels) for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.top - rb.top > rb.height * 0.45) continue; // only things in the top part of the screen
      boxes.push(r);
    }
    const shop = document.getElementById('ov-shop');
    const shopTop = shop && shown(shop) ? shop.getBoundingClientRect().top - rb.top : rb.height;
    const hits = (x: number, y: number) => boxes.some((r) => x < r.right + 4 && x + w + 4 > r.left && y < r.bottom + 4 && y + h + 4 > r.top);
    const cx = rb.left + (rb.width - w) / 2;
    // push down past anything the centred button would touch
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (const r of boxes) {
        const y = rb.top + top;
        if (cx < r.right + 4 && cx + w + 4 > r.left && y < r.bottom + 4 && y + h + 4 > r.top) { top = Math.max(top, r.bottom - rb.top + 8); moved = true; }
      }
      if (!moved) break;
    }
    let left = '';
    // Landscape phones: the strip of map above the shop is short and the unit sits in its middle, right under a centred
    // button, so a tap next to your unit landed on the button and went back to first person. Put it at the right edge.
    if (rb.width > rb.height && rb.height < 520) {
      const x = rb.right - w - 8;
      let y = top;
      for (let pass = 0; pass < 6; pass++) {
        let moved = false;
        for (const r of boxes) if (x < r.right + 4 && x + w + 4 > r.left && rb.top + y < r.bottom + 4 && rb.top + y + h + 4 > r.top) { y = Math.max(y, r.bottom - rb.top + 6); moved = true; }
        if (!moved) break;
      }
      if (y + h + 4 <= shopTop) { top = y; left = `right:${Math.round(rb.right - (x + w))}px`; }
    }
    if (!left && top + h + 6 > shopTop) {
      // No room in the middle: try the sides, level with the lowest free band above the shop.
      const cands = [rb.left + 8, rb.right - w - 8];
      let placed = false;
      for (let y = Math.max(8, shopTop - h - 8); y >= 8 && !placed; y -= 8) {
        for (const x of cands) if (!hits(x, rb.top + y) && y + h <= shopTop - 4) { top = y; left = `right:${Math.round(rb.right - (x + w))}px`; placed = true; break; }
      }
      if (!placed) top = Math.max(8, shopTop - h - 6);
    }
    const v = `${Math.round(top)}px`;
    if (this.button.style.top !== v) this.button.style.top = v;
    // anchored by its right edge on the side, so the label keeps its natural width instead of wrapping
    const side = left.startsWith('right:'), lv = side ? 'auto' : left || '50%', rv = side ? left.slice(6) : '';
    if (this.button.style.left !== lv) this.button.style.left = lv;
    if (this.button.style.right !== rv) this.button.style.right = rv;
    const tf = side ? 'none' : '';
    if (this.button.style.transform !== tf) this.button.style.transform = tf;
  }

  private positionMap() {
    const stage = this.button.parentElement;
    if (!stage) return;
    const sb = stage.getBoundingClientRect();
    const w = this.button.offsetWidth, h = this.button.offsetHeight;
    const obstacles: DOMRect[] = [];
    const sels = '#mode-hint, #wave-preview, #threat-brief, #boss-bar, #powers, #abilities, #stage-btns, #minimap, #btn-possess, #toasts > *, #tutorial, #tele-banner, #vs-panel, #back-btn, #pad-hint, #net-box, #side, #topbar, #bottombar, #mode-toggle, #dock-tray, #dock-chrome, #fps, #hud-more';
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sels))) {
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right <= sb.left || r.left >= sb.right || r.bottom <= sb.top || r.top >= sb.bottom) continue;
      obstacles.push(r);
    }
    const cx = sb.left + (sb.width - w) / 2;
    const lefts = [cx, sb.left + 8, sb.right - w - 8];
    const tops: number[] = [];
    for (let y = 8; y <= sb.height - h - 8; y += 12) tops.push(sb.top + y);
    if (!tops.length) tops.push(sb.top + 8);
    let best = { x: cx, y: tops[0], score: Infinity };
    outer:
    for (let i = 0; i < tops.length; i++) {
      for (let j = 0; j < lefts.length; j++) {
        const x = lefts[j], y = tops[i];
        let area = 0;
        for (const r of obstacles) {
          const ow = Math.min(x + w + 4, r.right) - Math.max(x - 4, r.left);
          const oh = Math.min(y + h + 4, r.bottom) - Math.max(y - 4, r.top);
          if (ow > 0 && oh > 0) area += ow * oh;
        }
        if (area === 0 && j === 0) { best = { x, y, score: 0 }; break outer; }
        const score = area * 10 + i * 12 + j * 35;
        if (score < best.score) best = { x, y, score };
        // A free spot at the side is fine if the centre needs to go much lower.
        if (area === 0 && i >= 3 && j > 0) break outer;
      }
      if (best.score < 1) break;
    }
    // Prefer a higher free side position over a much lower centred one.
    const sideFree = (() => {
      for (let i = 0; i < tops.length; i++) {
        if (tops[i] >= best.y - 60) break;
        for (let j = 1; j < lefts.length; j++) {
          const x = lefts[j], y = tops[i];
          if (!obstacles.some((r) => x < r.right + 4 && x + w + 4 > r.left && y < r.bottom + 4 && y + h + 4 > r.top)) return { x, y };
        }
      }
      return null;
    })();
    if (sideFree) best = { ...sideFree, score: 0 };
    const left = `${Math.round(best.x - sb.left + w / 2)}px`, top = `${Math.round(best.y - sb.top)}px`;
    if (this.button.style.left !== left) this.button.style.left = left;
    if (this.button.style.top !== top) this.button.style.top = top;
  }
}

function shown(el: HTMLElement): boolean {
  if (el.closest('[hidden]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const cs = getComputedStyle(el);
  return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05;
}

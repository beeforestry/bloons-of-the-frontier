// t246: one way back for everyone. iPhones, tablets and computers have no Back button of their own, so the game brings one:
// `goBack()` closes whatever is on top, and is what the "‹ Back" button, Android's back gesture and the gamepad's Ⓑ all do.
import './back.css';
import { visible } from './Gamepad';

interface Layer { /** what closes it */ go: () => void; /** text for the floating button; none = the layer already shows a clear way out */ label?: string; /** over the battlefield, not over a whole screen */ field?: boolean }
const q = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel)).find(visible) ?? null;
const esc = () => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key: 'Escape', bubbles: true })); };

/** Topmost first: the window, its own close button, and whether the floating button goes with it (their own can scroll out of sight). */
const PANELS: [win: string, close: string, float: boolean][] = [
  ['#leave-ask', '#leave-no', false], ['#touch-editor', '', false], ['#audio-menu', '#audio-close', false], ['#gfx-menu', '#gm-close', false],
  ['#bug-report', '#br-cancel', true], ['#friends-box', '#fr-close', true], ['#service-record', '#sr-close', true], ['#combo-guide', '#cg-close', true],
  ['#ps-pause-ov:not([hidden])', '#ps-resume', false], ['#pause-menu:not([hidden])', '#pm-resume', false],
  ['#ov-screen:not([hidden])', '[data-back]', true],
];
/** Windows over the match, each with its own "‹ Back": first person's shops and tower menu, then the top-down panels. */
const INLINE = ['.pk-close', '[data-a="close"]', '#threat-brief .tb-x', '#sel-panel .sp-x'];

let armed: () => boolean = () => false;
/** The match says whether something is being placed or aimed on the map. */
export function backArmed(f: () => boolean) { armed = f; }

function layer(): Layer | null {
  for (const [win, close, float] of PANELS) {
    const w = q(win); if (!w) continue;
    if (w.id === 'ov-screen') { const b = w.querySelector<HTMLElement>(close); return b ? { go: () => b.click(), ...(b.getBoundingClientRect().bottom < 8 ? { label: b.dataset.back } : {}) } : null; }
    const c = close ? w.querySelector<HTMLElement>(close) : null; return { go: () => (c ? c.click() : esc()), ...(float ? { label: 'Back' } : {}) };
  }
  if (document.querySelector('#menu.show')) {
    const b = q('#menu-back') as HTMLButtonElement | null; if (!b || b.disabled) return null;
    const r = b.getBoundingClientRect(); return { go: () => { b.click(); document.getElementById('menu')!.scrollTop = 0; }, ...(r.bottom < 8 ? { label: 'Back' } : {}) };
  }
  if (document.querySelector('#gameover.show')) return null;
  if (!document.body.classList.contains('possess-on') && armed()) return { go: esc, label: 'Cancel', field: true };
  for (const s of INLINE) { const c = q(s); if (c) return { go: () => c.click() }; }
  const more = q('#hud-more'), btn = q('#btn-more'); if (more && btn) return { go: () => btn.click() };
  const fp = q('#ov-fp, #return-fp'); return fp ? { go: () => fp.click() } : null;
}
/** Close the topmost thing. False when nothing is open. */
export function goBack(): boolean { const l = layer(); if (!l) return false; l.go(); tick(); return true; }

let btn: HTMLButtonElement | null = null;
function tick() {
  if (!btn) return; const l = layer(), text = l?.label ? `‹ ${l.label}` : ''; btn.hidden = !text; document.body.classList.toggle('has-back', !!text && !l!.field);
  if (!text) return; if (btn.textContent !== text) btn.textContent = text; btn.classList.toggle('field', !!l!.field);
  if (l!.field) { const r = document.getElementById('stage')?.getBoundingClientRect(); if (r) { btn.style.left = `${Math.round(r.left + 10)}px`; btn.style.top = `${Math.round(r.bottom - 56)}px`; } } else btn.style.left = btn.style.top = '';
}
/** Once, at boot. */
export function startBack() {
  if (btn) return; btn = document.createElement('button'); btn.id = 'back-btn'; btn.type = 'button'; btn.className = 'btn'; btn.hidden = true;
  btn.addEventListener('pointerdown', (e) => e.stopPropagation()); btn.onclick = (e) => { e.stopPropagation(); goBack(); };
  document.body.appendChild(btn); setInterval(tick, 150);
  (window as unknown as { __back?: unknown }).__back = { goBack, layer };
}

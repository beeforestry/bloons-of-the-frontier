// t224: phones: nothing you do with your thumbs in a match may zoom the page, drag it, or take you out of it.
//  · iPhone browsers ignore "user-scalable=no", so pinches and double taps are stopped here and in phone.css
//  · a swipe in from the edge of the screen (Safari's "back") is held; if a back gesture still gets through, the match asks first
//  · leaving the app pauses a solo match · on the Home Screen the game runs full screen, with no browser around it
// What no web page can stop is the swipe up from the bottom of the phone (Guided Access can).
import './phone.css';
import { goBack } from './back';

const EDGE = 30, TIP = 'bof.homeTip';
const touchUi = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const field = (t: EventTarget | null) => t instanceof Element && !!t.closest('input, textarea, select');
/** The list, strip or window under the finger that has something to scroll, if any. */
function scroller(t: EventTarget | null): Element | null {
  for (let e = t instanceof Element ? t : null; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
    const x = e.scrollWidth > e.clientWidth + 1, y = e.scrollHeight > e.clientHeight + 1; if (!x && !y) continue;
    const s = getComputedStyle(e); if ((y && /auto|scroll/.test(s.overflowY)) || (x && /auto|scroll/.test(s.overflowX))) return e;
  }
  return null;
}

let playing: () => boolean = () => false;

/** Once, at boot: no page zoom, no dragging the page about, no swiping it away. */
export function steadyPage() {
  const stop = (e: Event) => { if (e.cancelable) e.preventDefault(); }, opt = { passive: false, capture: true } as const;
  for (const n of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(n, stop, opt); // Safari's page pinch; the map's own pinch uses pointer events
  let free = false, tap: { el: HTMLElement; x: number; y: number } | null = null;
  document.addEventListener('touchstart', (e) => {
    free = field(e.target) || !!scroller(e.target); tap = null; const t = e.changedTouches[0];
    if (!playing() || free || (t.clientX > EDGE && t.clientX < innerWidth - EDGE)) return;
    stop(e); const b = (e.target as Element).closest?.<HTMLElement>('button, a, [role="button"]'); if (b) tap = { el: b, x: t.clientX, y: t.clientY }; // holding the swipe also holds the click: give it back below
  }, opt);
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || (playing() && !free)) stop(e); }, opt);
  document.addEventListener('touchend', (e) => { const t = e.changedTouches[0], b = tap; tap = null; if (b && Math.hypot(t.clientX - b.x, t.clientY - b.y) < 12) b.el.click(); }, opt);
  document.addEventListener('touchcancel', () => { tap = null; }, opt);
  document.addEventListener('contextmenu', (e) => { if (touchUi() && !field(e.target)) stop(e); });
  homeTip();
}

/** When a match starts. `active`: still being played; `pause`: hold a solo match (online ones go on without you). */
export function guardMatch(active: () => boolean, pause: (() => void) | null) {
  playing = active; const state = () => history.pushState({ bof: 'match' }, '');
  state();
  addEventListener('popstate', () => { if (!active()) return; state(); if (goBack()) return; /* t246: like in any app: it closes what is open first */ askLeave('That was the back gesture. The match is still running.'); });
  if (pause) document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && touchUi() && active()) pause(); });
}

/** "Leave the match?" (t236: also behind survival's ✕ Exit). `keep` runs when the player stays. */
export function askLeave(why: string, keep?: () => void) {
  if (document.getElementById('leave-ask')) return;
  const d = document.createElement('div'); d.id = 'leave-ask'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'leave-q');
  d.innerHTML = '<div><b id="leave-q">Leave the match?</b><p></p><span><button class="btn go" id="leave-no">Keep playing</button><button class="btn" id="leave-yes">Leave</button></span></div>';
  d.addEventListener('pointerdown', (e) => e.stopPropagation());
  d.querySelector('p')!.textContent = why; document.body.appendChild(d); document.exitPointerLock?.();
  const no = d.querySelector<HTMLElement>('#leave-no')!; no.onclick = () => { d.remove(); keep?.(); }; no.focus();
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape') no.click(); e.stopPropagation(); });
  d.querySelector<HTMLElement>('#leave-yes')!.onclick = () => { location.href = location.pathname; };
}

/** iPhone and iPad have no full screen for web pages, except from the Home Screen: one line in the main menu says how, until you close it. */
function homeTip() {
  const nav = navigator as Navigator & { standalone?: boolean }, ios = /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
  let off = false; try { off = !!localStorage.getItem(TIP); } catch { /* private mode: show it */ }
  if (!ios || off || nav.standalone || matchMedia('(display-mode: standalone)').matches) return;
  const at = document.getElementById('continue-slot'); if (!at) return;
  const d = document.createElement('div'); d.id = 'home-tip';
  d.innerHTML = '<span>📱 <b>Play full screen:</b> in Safari tap Share, then <b>Add to Home Screen</b>, and open the game from its icon.</span><button aria-label="Hide this tip">✕</button>';
  d.querySelector('button')!.onclick = () => { d.remove(); try { localStorage.setItem(TIP, '1'); } catch { /* */ } };
  at.before(d);
}

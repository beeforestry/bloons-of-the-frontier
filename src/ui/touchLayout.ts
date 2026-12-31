// t228 your own controls: where each on-screen button sits, how big it is, how see-through, and how fast looking around is.
// Positions are kept as the distance of the button's centre from its nearest corner, so they fit another phone too.
export interface Spot { h: 'l' | 'r'; x: number; v: 't' | 'b'; y: number; s: number }
export interface Controls { spots: Partial<Record<KeyId, Spot>>; look: number; fade: number; padLook: number; swap: boolean }
/** set: shown with a gun, with a blade, or always */
export const KEYS = [
  ['joy', '.ps-joy', 'Move stick', ''], ['fire', '.ps-fire', 'Fire', ''], ['aim', '.ps-tads', 'Aim / shield', ''], ['run', '.ps-tsprint', 'Sprint', ''],
  ['build', '.ps-tbuild', 'Build', ''], ['use', '.ps-tuse', 'Use', ''], ['lamp', '.ps-tlamp', 'Flashlight', ''], ['sword', '.ps-tsword', 'Sword / gun', ''],
  ['swap', '.ps-tswap', 'Rockets / AK-47', 'gun'], ['reload', '.pk-treload', 'Reload', 'gun'], ['perks', '.pk-tshop', 'Perks', ''], ['over', '.ps-tover', 'Overhead', 'blade'], ['stab', '.ps-tstab', 'Stab', 'blade'], ['streak', '.sk', 'Streak rewards', ''],
] as const;
export type KeyId = typeof KEYS[number][0];
const KEY = 'bof.controls', lim = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const fresh = (): Controls => ({ spots: {}, look: 1, fade: 1, padLook: 1, swap: false });
function read(): Controls {
  const c = fresh(); let o: Partial<Controls> = {}; try { o = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<Controls>; } catch { return c; }
  c.look = lim(o.look, 0.3, 3, 1); c.fade = lim(o.fade, 0.25, 1, 1); c.padLook = lim(o.padLook, 0.3, 3, 1); c.swap = o.swap === true;
  for (const [id] of KEYS) { const s = o.spots?.[id]; if (s) c.spots[id] = { h: s.h === 'r' ? 'r' : 'l', x: lim(s.x, 0, 2000, 60), v: s.v === 't' ? 't' : 'b', y: lim(s.y, 0, 2000, 60), s: lim(s.s, 0.5, 2, 1) }; }
  return c;
}
export const controls: Controls = read();
export function saveControls() { try { localStorage.setItem(KEY, JSON.stringify(controls)); } catch { /* private mode: until the page closes */ } }
export function resetTouch() { controls.spots = {}; controls.look = 1; controls.fade = 1; saveControls(); }

/** Put one control where you want it (or back where it was made). */
export function place(el: HTMLElement | null, id: KeyId) {
  if (!el) return; const s = controls.spots[id], st = el.style;
  for (const p of ['left', 'right', 'top', 'bottom', 'translate', 'scale', 'transform', 'animation', 'opacity']) st.removeProperty(p);
  if (controls.fade < 1) st.opacity = String(controls.fade); if (!s) return;
  st.left = st.right = st.top = st.bottom = 'auto'; st.transform = 'none'; st.animation = 'none';
  st[s.h === 'l' ? 'left' : 'right'] = s.x + 'px'; st[s.v === 't' ? 'top' : 'bottom'] = s.y + 'px';
  st.translate = `${s.h === 'l' ? -50 : 50}% ${s.v === 't' ? -50 : 50}%`; st.scale = String(s.s);
}
export function applyControls(root: ParentNode) { for (const [id, sel] of KEYS) place(root.querySelector<HTMLElement>(sel), id); }
/** the half of the screen where a thumb moves you */
export const moveZone = (x: number, w: number) => (controls.spots.joy?.h === 'r' ? x > w * 0.6 : x < w * 0.4);

/** set by first person: turn the view by this many px of thumb */
export const thumb = { look: (_dx: number, _dy: number) => {} };
const SLACK = 10;
/** A button you tap. A thumb that lands on it and slides is looking around, so nothing is pressed.
 *  `now` = this one has to act the moment it is touched (blows, holding a shield up); sliding still turns the view. */
export function tapButton(b: HTMLElement, fn: () => void, now?: () => boolean) {
  let id = -1, sx = 0, sy = 0, x = 0, y = 0, slid = false, done = false;
  b.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); e.preventDefault(); if (id >= 0) return;
    id = e.pointerId; sx = x = e.clientX; sy = y = e.clientY; slid = false; try { b.setPointerCapture(id); } catch { /* synthetic pointers */ }
    done = !!now?.(); if (done) fn();
  });
  b.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return; e.stopPropagation();
    if (!slid) { if (Math.hypot(e.clientX - sx, e.clientY - sy) < SLACK) return; slid = true; } else thumb.look(e.clientX - x, e.clientY - y);
    x = e.clientX; y = e.clientY;
  });
  b.addEventListener('pointerup', (e) => { if (e.pointerId !== id) return; e.stopPropagation(); id = -1; if (!slid && !done) fn(); });
  for (const ev of ['pointercancel', 'lostpointercapture'] as const) b.addEventListener(ev, (e) => { if (e.pointerId === id) id = -1; });
  b.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // no click on whatever the button just opened under the thumb
}

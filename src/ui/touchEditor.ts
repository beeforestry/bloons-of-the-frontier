// t228 the control editor: every button as it is in first person; drag to move, slider to resize.
import '../fps/possess.css';
import '../fps/perks.css';
import '../fps/hud.css';
import '../fps/streak.css';
import './touchEditor.css';
import { KEYS, applyControls, controls, place, resetTouch, saveControls, type KeyId } from './touchLayout';
import { onEscape } from './modalKeys';

const tb = (c: string, i: string, t: string) => `<button class="ps-tb ${c}" tabindex="-1">${i}<small>${t}</small></button>`;
export function openTouchEditor(done?: () => void) {
  if (document.getElementById('touch-editor')) return;
  const had = document.body.classList.contains('ps-touch-on'); document.body.classList.add('ps-touch-on');
  const el = document.createElement('div'); el.id = 'touch-editor'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Button layout');
  el.innerHTML = `<div class="ps-touch te-stage"><div class="ps-joy home"><i></i></div><button class="ps-fire" tabindex="-1">FIRE</button>${tb('ps-tsprint', '🏃', 'SPRINT')}${tb('ps-tads', '🎯', 'AIM')}${tb('ps-tover', '⤵', 'OVERHEAD')}${tb('ps-tstab', '➹', 'STAB')}${tb('ps-tsword', '🗡', 'SWORD')}${tb('ps-tswap', '🚀', 'ROCKETS')}${tb('ps-tbuild', '🛠', 'BUILD')}<button class="ps-tb ps-tlamp" tabindex="-1">🔦</button><button class="ps-tuse" tabindex="-1">🛒 Use</button><button class="pk-tb pk-treload" tabindex="-1">↻<small>RELOAD</small></button><button class="pk-tb pk-tshop" tabindex="-1">🧪<small>PERKS</small></button><div class="sk"><div class="sk-n"><b>4</b><small>streak</small></div><button class="sk-r" tabindex="-1"><span>📡</span></button><button class="sk-r" tabindex="-1"><span>💣</span></button><button class="sk-r" tabindex="-1"><span>🚁</span></button></div></div>
    <div class="te-bar"><div class="te-row"><b id="te-what"></b><button class="btn small" id="te-set"></button><button class="btn small" id="te-flip">⇄ Mirror</button><button class="btn small" id="te-reset">Reset</button><button class="btn small go" id="te-done">Done</button></div>
      <label>Size <input type="range" id="te-size" min="60" max="170" step="5"><output></output></label><label>Look speed <input type="range" id="te-look" min="40" max="250" step="10"><output></output></label><label>Visibility <input type="range" id="te-fade" min="25" max="100" step="5"><output></output></label></div>
    <div class="te-turn"><span>📱</span><b>Turn your phone sideways</b><small>The buttons are laid out as you play</small><button class="btn" id="te-back">Close</button></div>`;
  document.body.appendChild(el);
  const stage = el.querySelector<HTMLElement>('.te-stage')!, $ = <T extends HTMLElement>(id: string) => el.querySelector<T>('#te-' + id)!;
  const node = (id: KeyId) => stage.querySelector<HTMLElement>(KEYS.find((k) => k[0] === id)![1])!;
  let sel: KeyId | null = null, blade = false, grab: { id: number; dx: number; dy: number } | null = null;
  /** remember where a button's centre is */
  const pin = (id: KeyId, cx: number, cy: number, s = controls.spots[id]?.s ?? 1) => {
    const r = node(id).getBoundingClientRect(), W = innerWidth, H = innerHeight, mx = Math.min(W / 2, r.width / 2 + 2), my = Math.min(H / 2, r.height / 2 + 2);
    cx = Math.min(W - mx, Math.max(mx, cx)); cy = Math.min(H - my, Math.max(my, cy)); const l = cx < W / 2, t = cy < H / 2;
    controls.spots[id] = { h: l ? 'l' : 'r', x: Math.round(l ? cx : W - cx), v: t ? 't' : 'b', y: Math.round(t ? cy : H - cy), s }; place(node(id), id);
  };
  const mid = (id: KeyId) => { const r = node(id).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] as const; };
  const paint = () => {
    for (const [id, , , set] of KEYS) { const n = node(id); n.hidden = !!set && (set === 'blade') !== blade; n.classList.toggle('te-sel', id === sel); }
    $('what').textContent = sel ? KEYS.find((k) => k[0] === sel)![2] : 'Drag a button to move it'; $('set').textContent = blade ? '🗡 Sword' : '🔫 Gun';
    const put = (id: string, v: number, off = false) => { const i = $<HTMLInputElement>(id); i.value = String(Math.round(v * 100)); i.disabled = off; i.nextElementSibling!.textContent = off ? '' : i.value + '%'; };
    put('size', sel ? controls.spots[sel]?.s ?? 1 : 1, !sel); put('look', controls.look); put('fade', controls.fade);
  };
  stage.addEventListener('pointerdown', (e) => {
    e.preventDefault(); if (grab) return; const hit = KEYS.filter(([id]) => !node(id).hidden).find(([id]) => { const r = node(id).getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
    sel = hit?.[0] ?? null; if (sel) { const [x, y] = mid(sel); grab = { id: e.pointerId, dx: x - e.clientX, dy: y - e.clientY }; el.classList.add('te-grab'); try { stage.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ } } paint();
  });
  stage.addEventListener('pointermove', (e) => { if (grab?.id === e.pointerId && sel) pin(sel, e.clientX + grab.dx, e.clientY + grab.dy); });
  for (const ev of ['pointerup', 'pointercancel'] as const) stage.addEventListener(ev, (e) => { if (grab?.id === e.pointerId) { grab = null; el.classList.remove('te-grab'); saveControls(); } });
  $('size').oninput = (e) => { if (!sel) return; const [x, y] = mid(sel), s = +(e.target as HTMLInputElement).value / 100; pin(sel, x, y, s); pin(sel, x, y, s); saveControls(); paint(); }; // twice: the second time with its new size, to keep it on the screen
  $('look').oninput = (e) => { controls.look = +(e.target as HTMLInputElement).value / 100; saveControls(); paint(); };
  $('fade').oninput = (e) => { controls.fade = +(e.target as HTMLInputElement).value / 100; saveControls(); applyControls(stage); paint(); };
  $('set').onclick = () => { blade = !blade; if (sel && KEYS.find((k) => k[0] === sel)![3]) sel = null; paint(); };
  $('flip').onclick = () => { // also the buttons of the other set: show all of them to measure
    for (const [id] of KEYS) node(id).hidden = false; const at = KEYS.map(([id]) => [id, ...mid(id)] as const); for (const [id, x, y] of at) pin(id, innerWidth - x, y); saveControls(); paint();
  };
  $('reset').onclick = () => { resetTouch(); sel = null; applyControls(stage); paint(); };
  const close = () => { el.remove(); stop(); if (!had) document.body.classList.remove('ps-touch-on'); done?.(); }, stop = onEscape(close);
  $('done').onclick = $('back').onclick = close; applyControls(stage); paint();
}

// t248 the Graphics menu: a preset row, then one switch per technique. Opened from the main menu and both pause menus.
import './graphics.css';
import { autoPreset, presetOf, readGfx, resolveGfx, saveGfx, texOf, TEX_SIZES, FILM_LOOKS, type FilmLook, type GfxKey, type TexSize, type GfxStore, type Preset } from './gfx';
import { onEscape } from './modalKeys';

const phone = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
/** [switch, name, what you see, how heavy: 1 light .. 3 heavy] */
const ROWS: [group: string, rows: [GfxKey, string, string, 1 | 2 | 3][]][] = [
  ['Land', [
    ['parallax', 'Terrain detail', 'Depth in the ground, rock and walls near you', 2],
    ['displace', 'Displaced terrain', 'Broken cliffs and wind-blown dunes instead of flat slopes', 1],
    ['rocks', 'Rocks and debris', 'Thousands of boulders along cliffs and shore', 2],
  ]],
  ['Surfaces', [
    ['normals', 'Normal maps', 'Planks, stone joints and scales catch the light', 2],
    ['rough', 'Roughness and metal maps', 'Wet and polished surfaces shine, cloth and rubber stay dull', 1],
    ['relief', 'Ground relief', 'Stones and earth stand out, textures never repeat', 2],
    ['props', '3D grass and plants', 'Blades and leaves close to you', 2],
  ]],
  ['Light', [
    ['env', 'HDRI sky light', 'Everything is lit by the real sky around it', 1],
    ['shadows', 'Soft sun shadows', 'Sharp near you, long ones from walls and palms', 3],
    ['ao', 'Ambient occlusion', 'Dark corners under towers, trees and in cracks', 3],
    ['bloom', 'Bloom', 'Fire, sun and plasma glow', 2],
  ]],
  ['Water and effects', [
    ['water', 'Sea waves and reflections', 'Swell, foam and the sky in the water', 2],
    ['mirror', 'Sea reflections', 'Walls, palms, boats and dragons mirrored in the water', 3],
    ['glow', 'Night lights', 'Lamps and lanterns light the stone and sand around them', 1],
    ['thin', 'Light through leaves and wings', 'Leaves, balloons and wings glow against the sun', 1],
    ['puddles', 'Puddles and damp stone', 'After the rain: standing water that mirrors the sky', 1],
    ['ssr', 'Puddle reflections', 'Walls, towers and fighters in the puddles. Needs puddles and ambient occlusion', 2],
    ['steps', 'Dust and splashes', 'Under feet, wheels, treads and the wings of dragons', 1],
    ['particles', 'Full particles', 'Smoke, sparks, sea spray and debris', 2],
  ]],
  ['Camera', [
    ['grade', 'Cinematic colour', 'ACES tones, warm sun, cool haze in the distance', 1],
    ['rays', 'God rays', 'Sunlight in the air, cut into shafts by towers, palms and walls', 2],
    ['mist', 'Mist and lantern light', 'Low mist at dawn and after dark, lit by the lamps. Needs ambient occlusion', 2],
    ['dof', 'Depth of field', 'Soft edges while you aim down the sights', 2],
    ['motion', 'Motion blur', 'When you turn fast. Off unless you switch it on', 2],
    ['lens', 'Lens', 'Vignette and a little film grain', 1],
    ['dynres', 'Adaptive resolution', 'Fewer pixels when the frame rate drops', 1],
  ]],
];
const SIZES: Record<TexSize, string> = { 256: 'Low', 512: 'Medium', 1024: 'High' };
const LOOK_NAMES: Record<FilmLook, string> = { natural: 'Natural', teal: 'Blockbuster', island: 'Postcard', vintage: 'Old film', silver: 'War film' };
const NAMES: [Preset | 'auto', string][] = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']];

/** `apply` runs on closing, only when something changed. */
export function openGraphics(apply?: () => void) {
  if (document.getElementById('gfx-menu')) return;
  const touch = phone(), before = JSON.stringify(readGfx()), s: GfxStore = readGfx(), el = document.createElement('div');
  el.id = 'gfx-menu'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Graphics');
  el.innerHTML = `<div class="gm-card"><header><h2>Graphics</h2><button class="btn" id="gm-close">Done</button></header>
    <div class="gm-presets" role="radiogroup" aria-label="Preset">${NAMES.map(([id, n]) => `<button class="btn" role="radio" data-preset="${id}">${n}</button>`).join('')}</div>
    <p class="gm-note" id="gm-note" aria-live="polite"></p>
    <div class="gm-rows">${ROWS.map(([g, r]) => `<section><h3>${g}</h3>${g === 'Land' ? `<div class="gm-row gm-pick"><span><b>Texture quality</b><small>Sharpness of ground, rock and walls</small></span><div role="radiogroup" aria-label="Texture quality">${TEX_SIZES.map((t) => `<button class="btn" role="radio" data-tex="${t}">${SIZES[t]}</button>`).join('')}</div></div>` : g === 'Camera' ? `<div class="gm-row gm-pick"><span><b>Film look</b><small>Colour style of the whole picture, on High and Ultra</small></span><div role="radiogroup" aria-label="Film look">${FILM_LOOKS.map((t) => `<button class="btn" role="radio" data-look="${t}">${LOOK_NAMES[t]}</button>`).join('')}</div></div>` : ''}${r.map(([k, n, d, w]) => `<label class="gm-row"><span><b>${n}</b><small>${d}</small></span><i class="gm-cost" title="${['Light', 'Medium', 'Heavy'][w - 1]} on the graphics chip" aria-label="${['Light', 'Medium', 'Heavy'][w - 1]}">${[1, 2, 3].map((i) => `<u class="${i <= w ? 'on' : ''}"></u>`).join('')}</i><input type="checkbox" role="switch" data-gfx="${k}"></label>`).join('')}</section>`).join('')}
    <section><h3>Measure</h3><label class="gm-row"><span><b>Show performance</b><small>Average FPS, 1% low and graphics time while you play</small></span><input type="checkbox" role="switch" id="gm-perf"></label></section></div></div>`;
  document.body.appendChild(el);
  const $ = <T extends HTMLElement>(q: string) => el.querySelector<T>(q)!, boxes = [...el.querySelectorAll<HTMLInputElement>('[data-gfx]')];
  const paint = () => {
    const r = resolveGfx(touch, s, ''), base = presetOf(r.preset, touch), n = boxes.filter((b) => r.on[b.dataset.gfx as GfxKey] !== base[b.dataset.gfx as GfxKey]).length + (r.tex !== texOf(r.preset) ? 1 : 0);
    for (const b of el.querySelectorAll<HTMLElement>('[data-tex]')) { const on = +b.dataset.tex! === r.tex; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    for (const b of el.querySelectorAll<HTMLElement>('[data-look]')) { const on = b.dataset.look === r.look; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    for (const b of el.querySelectorAll<HTMLElement>('[data-preset]')) { const on = b.dataset.preset === s.preset; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    for (const b of boxes) b.checked = r.on[b.dataset.gfx as GfxKey];
    $<HTMLInputElement>('#gm-perf').checked = !!s.perf;
    $('#gm-note').textContent = (s.preset === 'auto' ? `Picks ${NAMES.find((x) => x[0] === autoPreset(touch))![1]} for this device and steps down if it struggles.` : s.preset === 'ultra' ? 'Sharper shadows, finer corners and full resolution, for strong graphics cards.' : s.preset === 'low' ? 'For old phones: plain light, no effects.' : 'Stays as you set it. Only the resolution adapts.') + (n ? ` ${n} change${n > 1 ? 's' : ''} of your own.` : '');
  };
  for (const b of el.querySelectorAll<HTMLElement>('[data-preset]')) b.onclick = () => { s.preset = b.dataset.preset as Preset; s.set = {}; delete s.tex; paint(); };
  for (const b of el.querySelectorAll<HTMLElement>('[data-tex]')) b.onclick = () => { const t = +b.dataset.tex! as TexSize; if (t === texOf(resolveGfx(touch, s, '').preset)) delete s.tex; else s.tex = t; paint(); };
  for (const b of el.querySelectorAll<HTMLElement>('[data-look]')) b.onclick = () => { const l = b.dataset.look as FilmLook; if (l === 'natural') delete s.look; else s.look = l; paint(); };
  for (const b of boxes) b.onchange = () => { const k = b.dataset.gfx as GfxKey, base = presetOf(resolveGfx(touch, s, '').preset, touch); if (b.checked === base[k]) delete s.set[k]; else s.set[k] = b.checked; paint(); };
  $<HTMLInputElement>('#gm-perf').onchange = (e) => { s.perf = (e.target as HTMLInputElement).checked; };
  const close = () => { saveGfx(s); el.remove(); stop(); if (JSON.stringify(readGfx()) !== before) apply?.(); }, stop = onEscape(close);
  $('#gm-close').onclick = close; el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === el) close(); }); paint(); $('#gm-close').focus({ preventScroll: true });
}

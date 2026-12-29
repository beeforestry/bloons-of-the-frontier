// =============================================================================
// SPRITES (art v3): one unified realistic painterly 3/4-view set, generated from
// the user's concept art and processed by art_src/tools (cutout -> split -> WebP).
// Keys: `<id>_<tier>` for towers/units, `<id>_head_<tier>` for rotating turret
// heads (+ `turret_base_<tier>`), `bug_*`, `bloon_*`, `fx_*`. Every tier is a
// distinct, visibly more advanced painting (upgrade rule).
// =============================================================================
import { assetUrl } from '../assetUrl';
import MANIFEST from './art.manifest.json';
import MIL_META from '../data/military.sprites.json';
export type Img = HTMLImageElement | HTMLCanvasElement;
export const IMG: Record<string, Img> = {};
export const ART_KEYS = Object.keys(MANIFEST as Record<string, number[]>);

const FILES: Record<string, string> = {};
for (const k of ART_KEYS) FILES[k] = `assets/v3/${k}.webp`;
for (const k of ['sun', 'heart', 'frame']) FILES['ui_' + k] = `assets/ui/${k}.png`;
/** t42 military art: 16-yaw sprite sheets (tank/heli per tier) + prop clusters, rendered from the CC0 GLBs. The tank and heli sheets are no longer fetched: both are drawn from above (topArt.ts), with the paintings to stand in. */
export interface MilMeta { fw: number; fh: number; ay: number; ppm: number; n?: number; elev?: number; muzzle?: number[]; rotor?: number[]; nose?: number[] }
export const MIL = MIL_META as Record<string, MilMeta>;
for (const k of Object.keys(MIL)) if (k.startsWith('prop_')) FILES['mil:' + k] = `assets/military/${k}.webp`;

function load(key: string, src: string, ready = false) {
  return new Promise<void>((res) => {
    const im = new Image();
    im.onload = () => { const done = () => { IMG[key] = im; res(); }; if (ready && im.decode) im.decode().then(done, done); else done(); }; // ready = unpacked before it is first drawn, so the picture doesn't stop for it
    im.onerror = () => { console.warn('missing asset', src); res(); };
    im.src = assetUrl(src);
  });
}

/** Big sheets that only show once somebody owns the thing (the destroyer's headings): asked for when first drawn. undefined = on its way, null = there is none. */
const lazy = new Map<string, boolean>();
export function lazyImg(key: string, ext = 'webp'): Img | undefined | null {
  if (IMG[key]) return IMG[key]; const done = lazy.get(key); if (done) return null;
  if (done === undefined) { lazy.set(key, false); void load(key, `assets/v3/${key}.${ext}`, true).then(() => lazy.set(key, true)); } return undefined;
}
/** Let a big sheet go; it is asked for again when next drawn. */
export function dropImg(key: string) { delete IMG[key]; lazy.delete(key); }
/** Full-size map art loads on its own (not awaited by the menu): the renderer and minimap draw a plain field until it lands. */
const mapLoads = new Map<string, Promise<void>>();
export function loadMapImage(src: string): Promise<void> {
  let p = mapLoads.get(src);
  if (!p) { p = load('map:' + src, src); mapLoads.set(src, p); }
  return p;
}
/** Menu card thumbnail for a map image (assets/maps/x.webp -> assets/maps/x_thumb.webp); falls back to the full image. */
export const mapThumb = (src: string) => (/\.webp$/.test(src) ? src.replace(/\.webp$/, '_thumb.webp') : src);
export async function loadSprites(mapImages: string[], awaitMaps = true) {
  const maps = mapImages.map(loadMapImage);
  await Promise.all([...Object.entries(FILES).map(([k, v]) => load(k, v)), ...(awaitMaps ? maps : [])]);
  for (const k of ['unsc_autoturret', 'unsc_rail', 'unsc_flak']) for (let t = 0; t < 3; t++) IMG[`${k}_icon_${t}`] = turretIcon(k, t);
  // t64: painted v3 vehicle/naval sprites for HUD; mil yaw / procedural icons are fallbacks only.
  for (const k of ['tank', 'heli']) for (let t = 0; t < 3; t++) {
    const painted = IMG[`unsc_${k}_${t}`];
    if (painted) IMG[`unsc_${k}_icon_${t}`] = painted;
    else { const f = milFrame(`${k}_${t}`, 14); if (f) IMG[`unsc_${k}_icon_${t}`] = f; }
  }
  for (let i = 0; i < 10; i++) { const im = IMG[`bulwark_${i}`]; if (im) IMG[`unsc_tank_icon_${i}`] = trimmed(im); } // the tank tower's own looks (its map pictures have room around them)
  for (let i = 0; i < 10; i++) { const im = IMG[`tidebreaker_${i}`]; IMG[`unsc_destroyer_icon_${i}`] = im ? trimmed(im) : navalIcon('destroyer', i ? Math.min(2, (i + 2) % 3) : 0); } // the destroyer's
  for (let t = 0; t < 3; t++) {
    IMG[`unsc_beacon_icon_${t}`] = IMG[`unsc_beacon_${t}`] ?? navalIcon('beacon', t);
  }
  tint('fx_pea', 'fx_pea_cherry', [255, 70, 60]);
  IMG['worm_swarm'] = wormSwarmIcon();
  tint('fx_boom', 'fx_boom_fire', [255, 150, 60]);
}

function canvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}
/** Procedural HUD thumbnails for t57 naval towers. */
function navalIcon(kind: 'destroyer' | 'beacon', t: number) {
  const [c, g] = canvas(256);
  g.translate(128, 140);
  if (kind === 'beacon') {
    g.fillStyle = '#5a6570'; g.beginPath(); g.ellipse(0, 40, 50, 22, 0, 0, 7); g.fill();
    for (let i = 0; i < 3 + t; i++) { g.fillStyle = i % 2 ? '#c62828' : '#f5f0e6'; g.fillRect(-28, -90 + i * 28, 56, 22); }
    g.fillStyle = '#2a3038'; g.fillRect(-36, -110, 72, 22);
    g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(0, -118, 14 + t * 2, 0, 7); g.fill();
  } else {
    g.rotate(-0.4);
    g.fillStyle = '#4a5560'; g.beginPath(); g.moveTo(90, 0); g.quadraticCurveTo(40, -40, -70, -28); g.lineTo(-90, 0); g.lineTo(-70, 28); g.quadraticCurveTo(40, 40, 90, 0); g.fill();
    g.fillStyle = '#d8dce0'; g.fillRect(-10, -22, 40, 44);
    for (let i = 0; i < 1 + t; i++) { g.fillStyle = '#1e242c'; g.fillRect(20 - i * 35, -8, 36, 10); }
  }
  return c;
}
function tint(src: string, dst: string, rgb: number[]) {
  const im = IMG[src]; if (!im) return;
  const [c, g] = canvas(im.width, im.height); g.drawImage(im, 0, 0);
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.55; g.fillStyle = `rgb(${rgb.join(',')})`; g.fillRect(0, 0, c.width, c.height);
  IMG[dst] = c;
}
/** Composite base + head (aimed 3/4 right) used for HUD thumbnails. */
function turretIcon(k: string, t: number) {
  const b = IMG[`turret_base_${t}`], h = IMG[`${k}_head_${t}`];
  const [c, g] = canvas(256);
  if (b) g.drawImage(b, (256 - b.width) / 2, 256 - b.height);
  if (h) { const s = 230 / h.width; g.save(); g.translate(128, 256 - (b?.height ?? 120) * 0.62); g.rotate(-0.35); g.drawImage(h, -h.width * s * HEAD_PIVOT, -h.height * s / 2, h.width * s, h.height * s); g.restore(); }
  return c;
}
/** A picture without the empty room around it, for the menus. */
function trimmed(im: Img): Img {
  const [c, g] = canvas(im.width, im.height); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 90) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 <= x0) return im; const [o, q] = canvas(x1 - x0 + 1, y1 - y0 + 1); q.drawImage(c, -x0, -y0); return o;
}
/** One yaw frame of a military sheet cut out to its own canvas (HUD icons). */
function milFrame(k: string, i: number) {
  const im = IMG['mil:' + k], m = MIL[k]; if (!im || !m) return null;
  const [c, g] = canvas(m.fw, m.fh); g.drawImage(im, (i % 4) * m.fw, ((i / 4) | 0) * m.fh, m.fw, m.fh, 0, 0, m.fw, m.fh); return c;
}
/** Turret heads are painted with the rotating housing at ~28% of their width. */
export const HEAD_PIVOT = 0.28;

/** Colour-tinted copy (hypnotized allies): multiply-ish wash that keeps the painted detail. */
const tintCache = new Map<string, HTMLCanvasElement>();
export function tintOf(im: Img, col: string, k = 0.55): HTMLCanvasElement {
  const key = (im as HTMLImageElement).src ?? String(im.width) + col;
  let c = tintCache.get(key + col);
  if (!c) {
    const [cc, g] = canvas(im.width, im.height);
    g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = k; g.fillStyle = col; g.fillRect(0, 0, cc.width, cc.height);
    tintCache.set(key + col, (c = cc));
  }
  return c;
}
/** White silhouette for hit flashes. */
const flashCache = new Map<Img, HTMLCanvasElement>();
/** After a GPU reset the cached offscreen canvases come back blank: rebuild them lazily. */
export function clearSpriteCaches() { tintCache.clear(); flashCache.clear(); }
export function flashOf(im: Img): HTMLCanvasElement {
  let c = flashCache.get(im);
  if (!c) {
    const [cc, g] = canvas(im.width, im.height);
    g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#fff'; g.fillRect(0, 0, cc.width, cc.height);
    flashCache.set(im, (c = cc));
  }
  return c;
}

/** Procedural dark-red writhing worm cluster icon for HUD wave preview chips. */
function wormSwarmIcon(): HTMLImageElement {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.lineCap = 'round';
    const cols = ['#630910', '#841018', '#a31924', '#750c14', '#b8202b'];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.3;
      const r = 6 + (i % 3) * 6;
      const x0 = 32 + Math.cos(a) * r, y0 = 34 + Math.sin(a) * (r * 0.72);
      const x1 = x0 + Math.cos(a + 1.2) * 14, y1 = y0 + Math.sin(a + 1.2) * 11;
      const cx = (x0 + x1) * 0.5 + Math.cos(a - 0.6) * 8, cy = (y0 + y1) * 0.5 - 6;
      ctx.strokeStyle = '#310408'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke();
      ctx.strokeStyle = cols[i % cols.length]; ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,155,160,0.42)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x0, y0 - 1); ctx.quadraticCurveTo(cx, cy - 1, x1, y1 - 1); ctx.stroke();
    }
  }
  const im = new Image(); im.src = c.toDataURL('image/png');
  return im;
}

const norm = (key: string) => key.replace(/^proc:/, '');
/** Resolve a data sprite key (+tier) to an image (HUD-friendly: turrets return a base+head composite). */
export function sprite(key: string, tier = 0): Img | undefined {
  const k = norm(key);
  for (let t = tier; t >= 0; t--) { const im = IMG[`${k}_icon_${t}`] ?? IMG[`${k}_${t}`]; if (im) return im; }
  return IMG[k];
}
/** World body sprite: for turrets this is the static base; the head is drawn separately. */
export function body(key: string, tier = 0): Img | undefined {
  const k = norm(key);
  if (IMG[`${k}_head_${tier}`]) return IMG[`turret_base_${tier}`];
  for (let t = tier; t >= 0; t--) { const im = IMG[`${k}_${t}`]; if (im) return im; }
  return IMG[k];
}
export function head(key: string, tier: number): Img | undefined {
  return IMG[`${norm(key)}_head_${tier}`];
}

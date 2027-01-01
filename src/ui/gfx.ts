// t248 graphics settings: a preset (Auto, Low, Medium, High, Ultra) plus the switches a player changed by hand. First person reads the
// resolved set when it builds its world. `?fpq=low|medium|high|ultra` pins a preset and ignores what is stored (tests, comparisons).
export type Preset = 'low' | 'medium' | 'high' | 'ultra';
export interface Gfx {
  /** puddles and damp stone after the rain, mirroring the sky */ puddles: boolean;
  /** puddles mirror walls, towers and whoever stands by them (screen-space reflections) */ ssr: boolean;
  /** cliffs broken up and dunes raised by layered noise */ displace: boolean;
  /** thousands of instanced boulders and stones, two levels of detail */ rocks: boolean;
  /** ground relief from the texture, and textures that never visibly repeat */ relief: boolean;
  /** 3D grass and close-up plants */ props: boolean;
  /** normal maps */ normals: boolean;
  /** roughness / metalness maps */ rough: boolean;
  /** screen-space ambient occlusion (N8AO, a GTAO relative) */ ao: boolean;
  /** HDRI sky light (image-based lighting) */ env: boolean;
  /** cascaded soft sun shadows: a sharp box near you, a wide one for the fort and palms */ shadows: boolean;
  /** waves, foam lace and sky reflection on the sea */ water: boolean;
  /** the sea mirrors walls, palms, boats and dragons (planar reflections) */ mirror: boolean;
  /** full particle counts */ particles: boolean;
  /** dust, grass and water under feet, wheels and low wings */ steps: boolean;
  /** ground mist at dawn and after dark, and lamp light in the air (volumetric) */ mist: boolean;
  /** shafts of sunlight between towers, palms and walls */ rays: boolean;
  /** thin things glow against the light (subsurface scattering) */ thin: boolean;
  /** lamps and lanterns that light what is around them after dark */ glow: boolean;
  /** depth of field while aiming down the sights */ dof: boolean;
  /** blur when the camera turns fast: a matter of taste, so no preset has it */ motion: boolean;
  /** near ground, rock and masonry shift with the view as real depth would (parallax) */ parallax: boolean;
  bloom: boolean;
  /** ACES tone mapping + split-tone grade + aerial perspective */ grade: boolean;
  /** vignette, film grain, edge aberration */ lens: boolean;
  /** resolution follows the frame rate */ dynres: boolean;
}
/** pixels across one ground texture */
export type TexSize = 256 | 512 | 1024;
export const TEX_SIZES: readonly TexSize[] = [256, 512, 1024];
export const texOf = (p: Preset): TexSize => (p === 'low' ? 256 : p === 'medium' ? 512 : 1024);
/** the film look laid over the picture (colour lookup table), on High and Ultra */
export type FilmLook = 'natural' | 'teal' | 'island' | 'vintage' | 'silver';
export const FILM_LOOKS: readonly FilmLook[] = ['natural', 'teal', 'island', 'vintage', 'silver'];
export type GfxKey = keyof Gfx;
export interface GfxStore { preset: Preset | 'auto'; set: Partial<Gfx>; perf?: boolean; /** ground texture size chosen by hand */ tex?: TexSize; /** film look */ look?: FilmLook }

const KEY = 'bof.gfx', PRESETS: readonly Preset[] = ['low', 'medium', 'high', 'ultra'];
const ALL: Gfx = { glow: true, thin: true, rays: true, mist: true, dof: true, motion: false, ssr: true, parallax: true, puddles: true, displace: true, rocks: true, relief: true, props: true, normals: true, rough: true, ao: true, env: true, shadows: true, water: true, mirror: true, steps: true, particles: true, bloom: true, grade: true, lens: true, dynres: true };
const NONE = Object.fromEntries(Object.keys(ALL).map((k) => [k, false])) as unknown as Gfx;

/** What a preset switches on. Phones keep sun shadows off on Medium: the wide shadow pass is the first thing they can't afford. */
export function presetOf(p: Preset, touch: boolean): Gfx {
  if (p === 'low') return { ...NONE, rough: true, dynres: true };
  if (p === 'medium') return { ...ALL, rays: false, mist: false, ssr: false, dof: false, parallax: false, puddles: !touch, relief: false, normals: false, mirror: false, ao: false, bloom: false, lens: false, shadows: !touch };
  return { ...ALL };
}
export const autoPreset = (touch: boolean): Preset => (touch ? 'medium' : 'high');

export function readGfx(): GfxStore {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<GfxStore>, set: Partial<Gfx> = {};
    for (const k of Object.keys(ALL) as GfxKey[]) if (typeof o.set?.[k] === 'boolean') set[k] = o.set[k];
    return { preset: PRESETS.includes(o.preset as Preset) ? o.preset! : 'auto', set, perf: o.perf === true, ...(TEX_SIZES.includes(o.tex as TexSize) ? { tex: o.tex } : {}), ...(FILM_LOOKS.includes(o.look as FilmLook) && o.look !== 'natural' ? { look: o.look } : {}) };
  } catch { return { preset: 'auto', set: {} }; }
}
export function saveGfx(s: GfxStore) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private browsing */ } }

export interface Resolved { preset: Preset; /** the three render tiers the 3D code knows */ tier: 'low' | 'medium' | 'high'; on: Gfx; /** ground texture size */ tex: TexSize; look: FilmLook; /** chosen by hand (or by URL): the game must not lower it by itself */ pinned: boolean }
export function resolveGfx(touch: boolean, s = readGfx(), url = typeof location === 'undefined' ? '' : location.search): Resolved {
  const q = new URLSearchParams(url).get('fpq') as Preset | null;
  if (q && PRESETS.includes(q)) return { preset: q, tier: q === 'ultra' ? 'high' : q, on: presetOf(q, touch), tex: texOf(q), look: 'natural', pinned: true };
  const preset = s.preset === 'auto' ? autoPreset(touch) : s.preset;
  return { preset, tier: preset === 'ultra' ? 'high' : preset, on: { ...presetOf(preset, touch), ...s.set }, tex: s.tex ?? texOf(preset), look: s.look ?? 'natural', pinned: s.preset !== 'auto' };
}

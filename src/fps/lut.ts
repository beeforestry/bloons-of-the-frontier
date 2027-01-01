// t280 film looks: a colour lookup table (LUT) for the last pass, as film and TV graders use. The table is the usual 256 x 16 strip: 16 tiles for
// blue, each 16 x 16 for red and green, worked out here from a few lines per look instead of being downloaded. It comes after ACES and the
// hour's own grade, on display colours, so day, sunset and night keep their differences under every look.
import * as THREE from 'three';
import type { FilmLook } from '../ui/gfx';

type C3 = [number, number, number];
const N = 16, cl = (x: number) => Math.min(1, Math.max(0, x)), luma = (c: C3) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, mix = (a: number, b: number, t: number) => a + (b - a) * t, sm = (a: number, b: number, x: number) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const sat = (c: C3, s: number): C3 => { const l = luma(c); return [mix(l, c[0], s), mix(l, c[1], s), mix(l, c[2], s)]; };
const curve = (c: C3, k: number): C3 => c.map((x) => mix(x, x * x * (3 - 2 * x), k)) as C3;
/** tint of the shadows and of the highlights */
const split = (c: C3, lo: C3, hi: C3): C3 => { const l = luma(c), a = 1 - sm(0, 0.55, l), b = sm(0.45, 1, l); return [c[0] + lo[0] * a + hi[0] * b, c[1] + lo[1] * a + hi[1] * b, c[2] + lo[2] * a + hi[2] * b]; };
/** blacks lifted to `lo`, whites held at `hi` */
const range = (c: C3, lo: number, hi: number): C3 => c.map((x) => lo + x * (hi - lo)) as C3;

const LOOKS: Record<Exclude<FilmLook, 'natural'>, (c: C3) => C3> = {
  // blockbuster: shadows to teal, skin, stone and fire to orange
  teal: (c) => curve(split(sat(c, 1.06), [-0.035, 0.012, 0.045], [0.045, 0.012, -0.045]), 0.28),
  // postcard: turquoise water, green palms, warm stone
  island: (c) => { const g = cl(Math.min(c[1], c[2]) - c[0]), leaf = cl(c[1] - Math.max(c[0], c[2])); return curve(split(sat([c[0] - g * 0.12 + 0.01, c[1] + g * 0.07 + leaf * 0.05, c[2] + g * 0.05 - leaf * 0.06], 1.18), [0, 0.004, 0.012], [0.025, 0.012, -0.02]), 0.14); },
  // old newsreel stock: faded blacks, yellowed whites, little colour
  vintage: (c) => range(split(sat(c, 0.62), [0.03, 0.012, -0.012], [0.03, 0.014, -0.055]), 0.055, 0.95),
  // bleach bypass, as war films use it: silver over the colour, hard contrast
  silver: (c) => { const s = sat(c, 0.42), l = luma(c); return curve(s.map((x) => mix(x, l < 0.5 ? 2 * x * l : 1 - 2 * (1 - x) * (1 - l), 0.3)) as C3, 0.16); },
};

export function lutTexture(look: FilmLook): THREE.DataTexture | null {
  if (look === 'natural') return null; const d = new Uint8Array(N * N * N * 4), f = LOOKS[look];
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { const c = f([r / (N - 1), g / (N - 1), b / (N - 1)]), i = (g * N * N + b * N + r) * 4; for (let k = 0; k < 3; k++) d[i + k] = Math.round(cl(c[k]) * 255); d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N * N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
}
/** Reads the strip: linear inside a tile by the card, between two tiles here. */
export const LUT_GLSL = /* glsl */`
vec3 lutAt( sampler2D t, vec3 c ) { c = clamp( c, 0.0, 1.0 ) * 15.0; float b = floor( min( c.b, 14.0 ) ); vec2 p = vec2( ( c.r + 0.5 ) / 256.0, ( c.g + 0.5 ) / 16.0 );
  return mix( texture2D( t, p + vec2( b / 16.0, 0.0 ) ).rgb, texture2D( t, p + vec2( ( b + 1.0 ) / 16.0, 0.0 ) ).rgb, c.b - b ); }`;

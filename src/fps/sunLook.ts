// t250 MORNING, NOON, SUNSET: everything a low sun changes in first person, in one table, so the sun, the photo sky, the clouds, the sea,
// the wet shore, the sky light and the haze always tell the same time. Noon ('day') is the look the game is built on; night is night.ts.
import * as THREE from 'three';
import type { Light } from '../data/daytime';

export interface SunLook {
  /** towards the sun (x east, z south) */ dir: [number, number, number]; sun: number; power: number;
  hemi: number; ground: number; fill: number; /** strength of the HDRI sky light */ env: number;
  hor: number; zen: number; warm: number; low: number;
  /** the photographed sky: tint and how much of it covers the gradient */ photo: number; cover: number;
  cloud: number; shade: number; /** sun path on the water and on wet rock */ glint: number; /** windows and lamps in the city across the bay */ city: number;
  /** spray and foam: lit side, shaded side */ foam: number; mist: number; /** the noon HDRI recoloured: at the horizon, overhead */ envLow: [number, number, number]; envHigh: [number, number, number];
}
const LOOKS: Partial<Record<Light, SunLook>> = {
  // Breakwater's own evening (unchanged)
  dusk: { dir: [-0.72, 0.25, -0.55], sun: 0xffbb7b, power: 3, hemi: 0xc0d8e7, ground: 0x596659, fill: 1, env: 0.6, hor: 0xe0bfa1, zen: 0x365b77, warm: 0xffb466, low: 0x819795, photo: 0xffc49e, cover: 0.84, cloud: 0xffdbac, shade: 0x647c91, glint: 0xffc88e, city: 0, foam: 0xf4f8f8, mist: 0xb9c8cc, envLow: [1, 1, 1], envHigh: [1, 1, 1] },
  // an hour after sunrise: sun over the harbour side, pale gold on cool blue, haze low on the water
  morning: { dir: [0.8, 0.36, -0.42], sun: 0xffdcae, power: 2.9, hemi: 0xcfe2f4, ground: 0x5b6650, fill: 0.95, env: 0.55, hor: 0xf0dcc4, zen: 0x4f8cc6, warm: 0xffd9a0, low: 0xa3b4b6, photo: 0xffe6cf, cover: 0.86, cloud: 0xfff0d8, shade: 0x93a9c0, glint: 0xffe2b4, city: 0, foam: 0xfff2de, mist: 0xb4c4d2, envLow: [1.12, 0.98, 0.82], envHigh: [0.86, 0.94, 1.04] },
  // the last quarter hour: sun on the sea, orange light, long shadows, violet overhead, first lights in the city
  sunset: { dir: [-0.86, 0.17, -0.44], sun: 0xff9550, power: 3.1, hemi: 0xa9b4dc, ground: 0x5a4f4c, fill: 1.35, env: 0.5, hor: 0xf2a56c, zen: 0x37406f, warm: 0xff7a32, low: 0x74708a, photo: 0xffa06e, cover: 0.7, cloud: 0xffa266, shade: 0x5e5376, glint: 0xffa25a, city: 0.55, foam: 0xf6c6a2, mist: 0x8c7f96, envLow: [1.22, 0.78, 0.52], envHigh: [0.6, 0.55, 0.82] },
};
export const sunLook = (l: Light): SunLook | null => LOOKS[l] ?? null;

/** Recolour the sky HDRI before it becomes the image-based light, so leaves, metal and shade tell the same hour as the sun. */
export function tintEnv(t: THREE.DataTexture, l: SunLook | null) {
  if (!l) return; const { data, width: w, height: h } = t.image as unknown as { data: Uint16Array | Float32Array; width: number; height: number }, half = data instanceof Uint16Array, { toHalfFloat, fromHalfFloat } = THREE.DataUtils;
  for (let y = 0; y < h; y++) {
    const up = Math.abs((y + 0.5) / h - 0.5) * 2, k = Math.min(1, up * 1.6); // both ways from the horizon
    for (let c = 0; c < 3; c++) { const m = l.envLow[c] + (l.envHigh[c] - l.envLow[c]) * k; for (let x = 0; x < w; x++) { const i = (y * w + x) * 4 + c; data[i] = half ? toHalfFloat(Math.min(65504, fromHalfFloat(data[i]) * m)) : data[i] * m; } }
  }
}

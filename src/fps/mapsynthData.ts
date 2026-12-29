// Written by scripts/mapsynth/generate.py from materials.txt. [metres the texture covers, metres from its lowest to its highest point, mean colour (linear), mean roughness]
export const MAPSYNTH: Record<string, [tile: number, relief: number, mean: [number, number, number], rough: number]> = {
  lawn: [2.2, 0.035, [0.1991, 0.2263, 0.0652], 0.66],
  sand: [2.4, 0.03, [0.5158, 0.3938, 0.2517], 0.88],
  litter: [2.3, 0.05, [0.1589, 0.0974, 0.0512], 0.75],
  cobble: [1.9, 0.035, [0.3892, 0.3152, 0.2257], 0.76],
  rock: [2.6, 0.14, [0.3644, 0.2882, 0.1971], 0.78],
  mud: [2.0, 0.03, [0.1531, 0.0947, 0.0539], 0.41],
  wetsand: [2.4, 0.014, [0.2965, 0.2131, 0.1298], 0.33],
  wall: [3.4, 0.07, [0.3403, 0.2828, 0.2102], 0.82],
  bark: [1.2, 0.03, [0.2569, 0.1803, 0.1183], 0.79],
};

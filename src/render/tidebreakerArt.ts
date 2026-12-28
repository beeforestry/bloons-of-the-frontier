// The Tidebreaker Destroyer's map pictures: ten looks, one per upgrade step (public/assets/v3/tidebreaker_0..9.webp, made by art_src/glb_tidebreaker), and the
// foam round its hull (tidebreaker_foam.webp). All share one canvas and one scale, so the ship keeps its size and place while launchers, guns and masts grow on it.
/** Fraction of the picture: the middle of the ship on the waterline, where its missiles rise from per look, and the end of its guns. */
export const TIDE_FOOT: [number, number] = [0.47, 0.728];
export const TIDE_CELLS: [number, number][] = [[0.225, 0.438], [0.225, 0.438], [0.225, 0.438], [0.255, 0.388], [0.225, 0.438], [0.225, 0.438], [0.206, 0.317], [0.225, 0.438], [0.225, 0.438], [0.225, 0.438]];
export const TIDE_GUN: [number, number] = [0.842, 0.733];
/** Width of the picture on the map. */
export const TIDE_W = 128;

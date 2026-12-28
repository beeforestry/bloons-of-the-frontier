// The Bulwark Battle Tank's map pictures: ten looks, one per upgrade step (public/assets/v3/bulwark_0..9.webp, made by art_src/glb_bulwark).
// All ten share one canvas and one scale, so the hull keeps its size and place while guns, plates and towers grow on it.
// The Scorpion troop keeps the older unsc_tank_* pictures.
/** Fraction of the picture: where the middle of the tank meets the ground, and the end of the gun per look. */
export const BULWARK_FOOT: [number, number] = [0.489, 0.751];
export const BULWARK_MUZZLE: [number, number][] = [[0.806, 0.582], [0.869, 0.608], [0.865, 0.607], [0.834, 0.587], [0.86, 0.604], [0.897, 0.62], [0.906, 0.624], [0.806, 0.582], [0.818, 0.587], [0.818, 0.587]];
/** Width of the picture on the map (the tank fills about nine tenths of it: 108 px long as before). */
export const BULWARK_W = 120;

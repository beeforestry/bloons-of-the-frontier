// The Tidebreaker Destroyer on the map, seen almost from above as the map photos are: ten looks, one per upgrade step, each a sheet of 16 headings with the ship's
// shadow on the water (public/assets/v3/tidetop_0..9.webp, made by art_src/glb_tidebreaker/top.py; loaded when a ship first wears that look). tidebreaker_foam.webp is
// the water round the hull. The 3/4 pictures (tidebreaker_0..9.webp) are the buttons and cards.
/** How the camera of these pictures stands: something h px high is drawn h * LIFT further up the screen, and its shadow falls h * SUN to the right and down, like the
 *  shadows of the palms in the map photos. The missiles, the nuke and their clouds go by the same light. */
export const LIFT = 0.342, SUN = { x: 0.308, y: 0.795 } as const;
/** Rockets and smoke high up throw their shadow only this much of the way, or it would fall off the screen and nobody would know whose it is. */
export const FLY = 0.42;
/** px of map per metre of ship (before the map's own sprite scale), metres across a frame, headings, columns, and where the point the ship turns about stands in a frame. */
export const TIDE = { ppm: 8, m: 20.4, n: 16, cols: 4, pivot: [0.5, 0.473] as [number, number], squash: 0.94 } as const;
/** Where its missiles leave the deck, per look: metres ahead of the turning point, metres up. */
export const TIDE_CELLS: [number, number][] = [[-5.05, 2.22], [-5.05, 2.22], [-5.05, 2.22], [-4.5, 3.0], [-5.05, 2.22], [-5.05, 2.22], [-5.4, 3.6], [-5.05, 2.22], [-5.05, 2.22], [-5.05, 2.22]];
/** The end of its guns: metres ahead, metres up. */
export const TIDE_GUN: [number, number] = [6.2, 2];
/** px from the ship's spot on the map (+4 px, the turning point) to a point of the ship, for a heading. */
export const tideAt = (heading: number, ahead: number, up: number): [number, number] => [Math.cos(heading) * ahead * TIDE.ppm, Math.sin(heading) * ahead * TIDE.squash * TIDE.ppm - up * LIFT * TIDE.ppm + 4];
/** The two headings of the sheet next to `heading`, how far it is turned from the first (rad) and how much of the second shows. */
export function tideFrames(heading: number): { a: number; b: number; ra: number; rb: number; k: number } {
  const st = (Math.PI * 2) / TIDE.n, q = heading / st, i = Math.round(q), d = q - i, w = (j: number) => ((j % TIDE.n) + TIDE.n) % TIDE.n, j = d < 0 ? i - 1 : i + 1; return { a: w(i), b: w(j), ra: d * st, rb: (q - j) * st, k: Math.abs(d) };
}

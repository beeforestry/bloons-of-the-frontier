/** Co-op player colours: P1 blue, P2 orange, P3 green, P4 purple, then P5-P8 for Survival (rings, health bars, HUD accents). */
export const PCOLORS = ['#3a8bff', '#ff8a2a', '#3ad06a', '#a95cff', '#ff5f8f', '#2fd6d6', '#ffd23a', '#c9d2dc'];
export const PNAMES = ['Blue', 'Orange', 'Green', 'Purple', 'Pink', 'Teal', 'Yellow', 'Silver'];
/** Most people in one room. Survival seats up to 8 between players and AI squadmates. */
export const MAX_TEAM = 8;
export const maxSeats = (mode: string) => (mode === 'versus' ? 2 : mode === 'overrun' ? MAX_TEAM : 4);

// t234: what everybody in the room calls each other. The name comes from the friends list and travels with the seat.
export const cleanName = (s: unknown, max = 16) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
/** What a player tells the room about themself: a name, and the friend code others can send a request to. */
export interface Card { nick: string; code: string }
export const readCard = (v: unknown): Card => { const c = (v ?? {}) as Partial<Card>; return { nick: cleanName(c.nick), code: String(c.code ?? '').slice(0, 8) }; };
/** set by net/friends */
export const self = { card: (): Card => ({ nick: '', code: '' }) };
const nicks = new Map<number, string>();
/** Someone who left keeps their name (their towers stay); whoever takes the seat replaces it. */
export function setNicks(list: { pid: number; nick?: string }[]) {
  for (const p of list) { const n = cleanName(p.nick); if (n) nicks.set(p.pid, n); else nicks.delete(p.pid); }
}
/** "Ana", or "P2" without a name, or "Ana (P2)" when two share it */
export function callOf(pid: number): string {
  const n = nicks.get(pid), seat = `P${pid + 1}`; if (!n) return seat;
  for (const [p, m] of nicks) if (p !== pid && m === n) return `${n} (${seat})`;
  return n;
}

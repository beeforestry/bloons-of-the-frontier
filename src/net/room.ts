// t226: an online match used to live only in the host's open page: when a phone reloaded it (a call, low memory, a swipe), the
// match was gone for everybody. Now the host keeps a checkpoint and opens the same room again, and every guest holds a copy, so
// one of them can carry on when the host is not coming back.
import type { MpSettings, PlayerInfo, Wallet } from './Sync';
import type { SaveData } from '../game/Save';
import type { OvSave } from '../overrun/Overrun';

export interface RoomSave {
  code: string; at: number; settings: MpSettings; players: PlayerInfo[]; wallets: [number, Wallet][];
  /** tower defence / survival state */
  td?: SaveData; ov?: OvSave;
  /** the seat of the player who holds this copy */
  me: number;
  /** host only: the key to the room code, and who sits where */
  tok?: string; seats?: [string, number][];
  /** the seat the first host moves to when a guest has taken over */
  oldHost?: number;
}
type Role = 'host' | 'guest';
const KEY = (r: Role) => 'bof.room.' + r, MAX_MS = 3 * 3600000, TAB = 'bof.tabRoom', TAKE = 'bof.takeRoom';
const attempt = <T>(f: () => T, or: T): T => { try { return f(); } catch { return or; } };

export function keepRoom(r: Role, s: RoomSave) { attempt(() => localStorage.setItem(KEY(r), JSON.stringify(s)), undefined); }
export function dropRoom(r: Role, code?: string) { if (!code || savedRoom(r)?.code === code) attempt(() => localStorage.removeItem(KEY(r)), undefined); }
export function savedRoom(r: Role, code?: string): RoomSave | null {
  return attempt(() => {
    const s = JSON.parse(localStorage.getItem(KEY(r)) ?? 'null') as RoomSave | null;
    return s && /^\d{4}$/.test(s.code) && Array.isArray(s.players) && Array.isArray(s.wallets) && (s.td || s.ov) && Date.now() - s.at < MAX_MS && (!code || s.code === code) ? s : null;
  }, null);
}
/** "wave 5", "round 5", "7 min": how far the match had come. */
export function howFar(s: RoomSave): string {
  if (s.td) return `wave ${s.td.wave + 1}`;
  return s.settings.matchMin === 0 ? `round ${(s.ov?.round ?? 0) + 1}` : `${Math.max(1, Math.round((s.ov?.el ?? 0) / 60))} min in`;
}
/** This tab is the host of a room (kept through a reload, unlike a second tab of the same browser). */
export interface TabRoom { code: string; tok: string; settings: MpSettings }
export function tabRoom(): TabRoom | null { return attempt(() => JSON.parse(sessionStorage.getItem(TAB) ?? 'null') as TabRoom | null, null); }
export function setTabRoom(t: TabRoom | null) { attempt(() => (t ? sessionStorage.setItem(TAB, JSON.stringify(t)) : sessionStorage.removeItem(TAB)), undefined); }
/** A guest asked, from inside the match, to carry on without the host: done after the page has loaded again. */
export function askTake(code: string) { attempt(() => sessionStorage.setItem(TAKE, code), undefined); location.href = `${location.pathname}?room=${code}`; }
export function takeAsked(): string | null { return attempt(() => { const c = sessionStorage.getItem(TAKE); sessionStorage.removeItem(TAKE); return c; }, null); }

/** The same match with `me` as the host: the host is always seat 0, so the two seats change places. */
export function asHost(s: RoomSave): RoomSave {
  const me = s.me; if (!me) return s;
  const c = JSON.parse(JSON.stringify(s)) as RoomSave, sw = (p: number) => (p === me ? 0 : p === 0 ? me : p);
  c.players = c.players.map((p) => ({ ...p, pid: sw(p.pid), name: sw(p.pid) ? `P${sw(p.pid) + 1}` : 'P1 (host)' })).sort((a, b) => a.pid - b.pid);
  c.wallets = c.wallets.map(([p, w]) => [sw(p), w]);
  if (c.td) for (const l of [c.td.towers, c.td.buildings, c.td.squads] as { o?: number }[][]) for (const x of l) x.o = sw(x.o ?? 0);
  if (c.ov) { for (const p of c.ov.pl) p.pid = sw(p.pid ?? 0); for (const t of c.ov.tw) t[5] = sw(t[5]); }
  c.me = 0; c.oldHost = me; delete c.tok; delete c.seats;
  return c;
}

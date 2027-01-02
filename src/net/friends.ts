// t227 friends: there is no account server, so everybody owns a friend code: a name on the matchmaking server that is theirs for as
// long as the browser keeps its key. While the game is open it answers there, and friends' games ask it directly what is going on.
// Only people on your list get an answer; anyone else can only leave a request.
import { Peer } from 'peerjs';
import { iceServers, broker, relayUrl, RelayEndpoint } from './Net';
import { cleanName, self, type Card } from './names';
export { cleanName };

/** What a friend is up to. `room` = the code to get in with ('' = nothing to join). */
export interface Doing { at: 'menu' | 'solo' | 'lobby' | 'match'; mode: string; map: string; far: string; room: string; n: number; max: number }
export interface Friend { code: string; name: string; /** false: asked, not accepted yet */ ok: boolean; seen: number }
/** t234: somebody you shared a match with */
export interface Met { code: string; name: string; at: number; where: string }
export interface Request { code: string; name: string }
interface Book { code: string; key: string; name: string; list: Friend[]; asks: Request[]; no: string[] }
type Link = { peer: string; send(m: unknown): void; close(): void; open: boolean; on(ev: string, f: (d?: unknown) => void): void };
const KEY = 'bof.friends', METKEY = 'bof.met', PRE = 'bof-friend-', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', MAX = 40, ASK_MS = 20000, QUIET_MS = 25000;
const rnd = (n: number, abc: string) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => abc[v % abc.length]).join('');
/** "abc 234", a whole invite link, ... -> ABC234 ('' = not a friend code) */
export function readCode(s: string): string {
  const m = /[?&]friend=([a-z0-9]+)/i.exec(s), c = (m ? m[1] : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 6 && [...c].every((x) => ABC.includes(x)) ? c : '';
}
const str = (v: unknown, n: number) => cleanName(v, n);
const num = (v: unknown) => (typeof v === 'number' && v >= 0 && v < 100 ? Math.floor(v) : 0);
function readDoing(v: unknown): Doing | null {
  const d = v as Partial<Doing> | null; if (!d || !['menu', 'solo', 'lobby', 'match'].includes(String(d.at))) return null;
  return { at: d.at!, mode: str(d.mode, 24), map: str(d.map, 24), far: str(d.far, 16), room: /^\d{4}$/.test(String(d.room)) ? String(d.room) : '', n: num(d.n), max: num(d.max) };
}

class Friends {
  private b: Book = this.read();
  /** set by the menu / the match */
  doing: () => Doing = () => ({ at: 'menu', mode: '', map: '', far: '', room: '', n: 0, max: 0 });
  /** the menu goes looking for friends; in a match the game answers, and sends on what you asked */
  looking = true;
  /** something to draw again */
  onChange: () => void = () => {};
  onInvite: (from: Friend, d: Doing) => void = () => {};
  /** reached the matchmaking server */
  up = false;
  private links = new Map<string, { c: Link; rx: number }>(); private now = new Map<string, Doing>(); private tried = new Map<string, number>();
  private peer: Peer | null = null; private relay: RelayEndpoint | null = null; private wait = 4000; private said = '';
  private read(): Book {
    let o: Partial<Book> = {}; try { o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Book>; } catch { /* start again */ }
    return { code: readCode(o.code ?? '') || rnd(6, ABC), key: o.key || rnd(16, ABC), name: cleanName(o.name), list: Array.isArray(o.list) ? o.list.slice(0, MAX) : [], asks: Array.isArray(o.asks) ? o.asks : [], no: Array.isArray(o.no) ? o.no : [] };
  }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.b)); } catch { /* private mode: until the page closes */ } this.onChange(); }
  get code() { return this.b.code; }
  get name() { return this.b.name; }
  set name(n: string) { this.b.name = cleanName(n); this.save(); this.said = ''; this.tell(); }
  get list() { return [...this.b.list].sort((a, z) => +!!this.of(z.code) - +!!this.of(a.code) || +z.ok - +a.ok || z.seen - a.seen); }
  get asks() { return this.b.asks; }
  of(code: string) { return this.now.get(code) ?? null; }
  get online() { return this.b.list.filter((f) => this.now.has(f.code)).length; }
  get link() { return `${location.origin}${location.pathname}?friend=${this.b.code}`; }

  // ---- your list
  /** '' = asked (or accepted, if they had asked you); else why not */
  add(text: string): string {
    const code = readCode(text); if (!code) return 'A friend code has 6 letters and numbers';
    if (code === this.b.code) return 'That is your own code. Send it to your friend';
    const f = this.b.list.find((x) => x.code === code); if (f) return f.ok ? `${f.name || code} is already on your list` : 'Already asked. They will see it when they open the game';
    if (this.b.list.length >= MAX) return `Your list is full (${MAX})`;
    const ask = this.b.asks.find((a) => a.code === code) ?? this.turned.find((a) => a.code === code); this.refused.delete(code);
    this.b.list.push({ code, name: ask?.name || this.lately.find((m) => m.code === code)?.name || '', ok: !!ask, seen: 0 }); this.b.asks = this.b.asks.filter((a) => a.code !== code); this.b.no = this.b.no.filter((c) => c !== code);
    this.save(); const l = this.links.get(code); if (l && ask) this.answer(l.c); else if (l?.c.open) l.c.send({ t: 'hi', name: this.b.name, ask: true }); else this.dial(code); return '';
  }
  /** You said no to them and they still ask: a thumb that missed Accept can put it right here. */
  private refused = new Map<string, string>();
  get turned(): Request[] { return [...this.refused].filter(([c]) => !this.b.list.some((f) => f.code === c)).map(([code, name]) => ({ code, name })); }
  ignore(code: string) { const a = this.b.asks.find((x) => x.code === code); if (a) this.refused.set(code, a.name); this.forget(code); this.b.asks = this.b.asks.filter((a) => a.code !== code); this.b.no = [...this.b.no, code].slice(-50); this.save(); }
  remove(code: string) { this.forget(code); this.b.list = this.b.list.filter((f) => f.code !== code); this.now.delete(code); const l = this.links.get(code); if (l) { l.c.send({ t: 'gone' }); setTimeout(() => l.c.close(), 200); this.links.delete(code); } this.save(); }
  /** Ask a friend into the room you are in. */
  invite(code: string) { const l = this.links.get(code), d = this.doing(); if (!l?.c.open || !d.room) return false; l.c.send({ t: 'come', d, name: this.b.name }); return true; }

  // ---- t234: who you played with lately, so a friend is one tap away after a match (its own key: another tab may hold the list)
  private lately: Met[] = (() => { try { const l = JSON.parse(localStorage.getItem(METKEY) ?? '[]') as Met[]; return Array.isArray(l) ? l.filter((m) => m && readCode(String(m.code)) === m.code).map((m) => ({ code: m.code, name: cleanName(m.name), at: +m.at || 0, where: str(m.where, 48) })) : []; } catch { return []; } })();
  private keepMet() { try { localStorage.setItem(METKEY, JSON.stringify(this.lately)); } catch { /* private mode */ } }
  private forget(code: string) { this.lately = this.lately.filter((m) => m.code !== code); this.keepMet(); }
  met(who: Card[], where: string) {
    let any = false;
    for (const w of who) { const code = readCode(w.code); if (!code || code === this.b.code) continue; any = true; this.lately = [{ code, name: cleanName(w.nick), at: Date.now(), where }, ...this.lately.filter((m) => m.code !== code)].slice(0, 20); }
    if (any) { this.keepMet(); this.onChange(); }
  }
  /** the ones who are not on your list yet */
  get recent() { return this.lately.filter((m) => !this.b.list.some((f) => f.code === m.code) && !this.b.asks.some((a) => a.code === m.code)); }

  // ---- the line to the others
  /** One tab at a time holds the code: the one in front. */
  start() {
    let away = 0; document.addEventListener('visibilitychange', () => { // a phone that slept: its line to the server is dead, though nothing says so
      if (document.visibilityState === 'hidden') { away = Date.now(); return; }
      if (away && Date.now() - away > 8000 && this.peer && !this.peer.disconnected && !this.peer.destroyed) { this.wait = 800; this.peer.disconnect(); }
    });
    // another tab changed the list: without this, an old tab writes its old copy back over it and a request is gone
    addEventListener('storage', (e) => { if (e.key !== KEY || !e.newValue) return; this.b = this.read(); this.onChange(); });
    setInterval(() => { if (this.mine) this.tick(); }, 2000);
    const go = () => { this.mine = true; let kept = null; try { kept = localStorage.getItem(KEY); } catch { /* private mode */ } if (kept) this.b = this.read(); else this.save(); this.open(); };
    if (!navigator.locks) { go(); return; }
    // A phone keeps old tabs of the game around. Whoever had the code first used to keep it, and in the tab in front of you no request ever showed up:
    // the one you look at takes it over now.
    let queued = false, had = false; const hold = () => { had = true; if (!this.mine) go(); return new Promise<never>(() => {}); };
    const wait = () => { if (queued) return; queued = true; navigator.locks.request('bof.friends', () => { queued = false; return hold(); }).catch(() => { if (had) lost(); else go(); /* no locks to be had here */ }); };
    const take = () => { if (!this.mine && document.visibilityState === 'visible') navigator.locks.request('bof.friends', { steal: true }, hold).catch(() => { if (had) lost(); }); };
    const lost = () => { if (this.mine) { this.mine = false; this.hangUp(); } wait(); };
    wait(); setTimeout(take, 1500); document.addEventListener('visibilitychange', take);
  }
  /** this tab holds the code */
  private mine = false;
  private hangUp() {
    const p = this.peer, r = this.relay; this.peer = this.relay = null; this.up = false; this.links.clear(); this.now.clear(); this.tried.clear(); p?.destroy(); r?.destroy(); this.onChange();
  }
  private open() {
    if (!this.mine) return; const ru = relayUrl();
    if (ru) { const ep = new RelayEndpoint(ru, PRE + this.b.code, (ok) => { this.up = ok; if (ok) { ep.onConn = (c) => this.wire(c as unknown as Link); this.lookAll(); this.onChange(); } else setTimeout(() => this.open(), 3000); }); this.relay = ep; return; }
    void iceServers().then((s) => {
      if (!this.mine || (this.peer && !this.peer.destroyed)) return; const p = this.peer = new Peer(PRE + this.b.code, { debug: 0, ...broker(), token: this.b.key, config: { iceServers: s } });
      p.on('open', () => { this.up = true; this.wait = 4000; this.lookAll(); this.onChange(); });
      p.on('connection', (c) => this.wire(c as unknown as Link));
      p.on('error', (e: { type?: string }) => { if (e.type === 'unavailable-id' && !this.up && !this.b.list.length && !this.b.asks.length) { this.b.code = rnd(6, ABC); this.save(); } }); // someone has the same code: before you gave it to anybody, take another
      const again = () => { if (this.peer !== p) return; this.up = false; this.onChange(); setTimeout(() => { if (this.peer !== p) return; if (p.destroyed) this.open(); else if (p.disconnected) p.reconnect(); }, this.wait); this.wait = Math.min(60000, this.wait * 1.7); };
      p.on('disconnected', () => { if (!p.destroyed) again(); }); p.on('close', again);
    });
  }
  private dial(code: string) {
    if (!this.up || this.links.has(code)) return; this.tried.set(code, performance.now());
    const id = PRE + code, c = (this.relay ? this.relay.connect(id) : this.peer?.connect(id, { reliable: true, serialization: 'json' })) as unknown as Link | undefined; if (!c) return;
    // what you are doing goes only to somebody who has accepted you: a mistyped code must not learn your room
    c.on('open', () => { const ok = !!this.b.list.find((f) => f.code === code)?.ok; c.send({ t: 'hi', name: this.b.name, ask: !ok, ...(ok ? { d: this.doing() } : {}) }); });
    setTimeout(() => { if (!c.open) c.close(); }, 15000); // offline: do not leave a half-open line behind
    this.wire(c);
  }
  /** In a match only the requests nobody has answered yet go on knocking, and seldom: they used to wait until you were both in the menu at the same moment. */
  private lookAll() { if (document.visibilityState === 'visible') for (const f of this.b.list) if ((this.looking || !f.ok) && !this.links.has(f.code) && performance.now() - (this.tried.get(f.code) ?? -1e9) > (this.looking ? ASK_MS : ASK_MS * 4)) this.dial(f.code); }
  private wire(c: Link) {
    const code = c.peer.startsWith(PRE) ? readCode(c.peer.slice(PRE.length)) : ''; if (!code || code === this.b.code) { c.close(); return; }
    let quota = 40; // messages per tick at most: nobody can flood you
    const gone = () => { if (this.links.get(code)?.c !== c) return; this.links.delete(code); if (this.now.delete(code)) { const f = this.b.list.find((x) => x.code === code); if (f) f.seen = Date.now(); this.save(); } };
    c.on('close', gone); c.on('error', gone);
    c.on('data', (raw) => {
      const m = raw as { t?: string; name?: unknown; ask?: unknown; d?: unknown }; if (!m || typeof m !== 'object' || quota-- < 0) return; setTimeout(() => quota++, 1000);
      const f = this.b.list.find((x) => x.code === code);
      if (m.t === 'hi' && !f) {
        if (m.ask && this.b.no.includes(code) && this.refused.get(code) !== cleanName(m.name) && this.refused.size < 20) { this.refused.set(code, cleanName(m.name)); this.onChange(); }
        if (m.ask && !this.b.no.includes(code) && !this.b.asks.some((a) => a.code === code) && this.b.asks.length < 20) { this.b.asks.push({ code, name: cleanName(m.name) }); this.save(); }
        if (!m.ask) c.send({ t: 'gone' }); if (this.links.size < MAX * 2) this.links.set(code, { c, rx: performance.now() }); else c.close(); return;
      }
      if (!f) return;
      this.links.set(code, { c, rx: performance.now() });
      if (m.t === 'gone') { this.now.delete(code); this.onChange(); return; }
      if (m.t === 'hi' || m.t === 'yes') { // both have each other: friends
        const name = cleanName(m.name) || f.name; if (!f.ok || f.name !== name) { f.ok = true; f.name = name; this.save(); }
        if (m.t === 'hi') this.answer(c);
      }
      const d = readDoing(m.d);
      if (m.t === 'come' && f.ok) { if (d?.room) this.onInvite(f, d); return; }
      if (d && f.ok) { f.seen = Date.now(); if (JSON.stringify(this.now.get(code)) !== JSON.stringify(d)) { this.now.set(code, d); this.onChange(); } }
    });
  }
  private answer(c: Link) { c.send({ t: 'yes', name: this.b.name, d: this.doing() }); }
  /** Tell everyone who is listening what changed. */
  private tell(beat = false) {
    const d = this.doing(), s = JSON.stringify(d) + this.b.name; if (s === this.said && !beat) return; this.said = s;
    for (const [code, l] of this.links) if (l.c.open && this.b.list.some((f) => f.code === code && f.ok)) l.c.send({ t: 'yes', name: this.b.name, d });
  }
  private n = 0;
  private tick() {
    this.tell(++this.n % 4 === 0); this.lookAll(); const t = performance.now();
    for (const [code, l] of [...this.links]) if (t - l.rx > QUIET_MS && this.b.list.some((f) => f.code === code && f.ok)) { this.links.delete(code); l.c.close(); if (this.now.delete(code)) this.onChange(); }
  }
}
export const friends = new Friends();
self.card = () => ({ nick: friends.name, code: friends.code });

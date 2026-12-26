// t227 the friends list on the main menu: your code, requests, who is on, and one button to get into their match.
import './friends.css';
import { friends, readCode, type Doing, type Friend } from '../net/friends';
import { onEscape } from './modalKeys';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export interface FriendsHost { join(room: string): void; canJoin(): boolean; room(): string }
const full = (d: Doing) => d.max > 0 && d.n >= d.max;
function line(f: Friend, d: Doing | null): string {
  if (!f.ok) return 'Asked. Waiting for them to accept';
  if (!d) return f.seen ? `Offline · last seen ${ago(f.seen)}` : 'Offline';
  if (d.at === 'menu') return 'Online · in the menu';
  const what = [d.mode, d.map, d.far].filter(Boolean).join(' · ');
  return d.at === 'solo' ? `Playing alone · ${what}` : `${d.at === 'lobby' ? 'In a room' : 'Playing'} · ${what} · ${d.n}/${d.max}`;
}
function ago(t: number) { const m = Math.max(1, Math.round((Date.now() - t) / 60000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; }

let host: FriendsHost, btn: HTMLButtonElement, msg = '';
export function setupFriends(h: FriendsHost, slot: HTMLElement) {
  host = h;
  btn = document.createElement('button'); btn.type = 'button'; btn.id = 'menu-friends'; btn.className = 'btn'; btn.onclick = openFriends; slot.append(btn);
  friends.onChange = () => { paintBtn(); paint(); asked(); }; friends.onInvite = invited; paintBtn(); friends.start(); asked();
  const q = new URLSearchParams(location.search).get('friend');
  if (q) { const code = readCode(q); history.replaceState(null, '', location.pathname); msg = code ? friends.add(code) || 'Request sent' : 'That friend link is not complete'; openFriends(); }
}
function paintBtn() {
  const n = friends.online, a = friends.asks.length;
  btn.innerHTML = `👥 Friends${n ? ` <i class="fr-on">${n} online</i>` : ''}${a ? ` <i class="fr-new">${a} new</i>` : ''}`;
}
export function openFriends() {
  if (document.getElementById('friends-box')) return;
  const el = document.createElement('div'); el.id = 'friends-box'; el.className = 'overlay show'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'fr-title');
  el.innerHTML = `<div class="panel fr"><header><h2 id="fr-title">Friends</h2><button class="btn small" id="fr-close" aria-label="Close">✕</button></header>
    <div class="fr-me"><label>Your name <input id="fr-name" maxlength="16" placeholder="So friends know it's you" value="${esc(friends.name)}" autocomplete="off"></label>
      <div class="fr-code"><span>Your friend code</span><b id="fr-mine">${friends.code}</b><button class="btn small go" id="fr-share">${'share' in navigator ? '📤 Send to a friend' : '🔗 Copy invite link'}</button></div></div>
    <form class="fr-add" id="fr-form"><input id="fr-in" placeholder="Friend's code" aria-label="Friend's code" autocapitalize="characters" autocomplete="off" spellcheck="false"><button class="btn go" type="submit">Add</button></form>
    <p class="fr-msg" id="fr-msg" role="status"></p><div id="fr-list"></div></div>`;
  document.body.appendChild(el); asked();
  const $ = <T extends HTMLElement>(id: string) => el.querySelector<T>('#' + id)!, stop = onEscape(close);
  function close() { friends.name = $<HTMLInputElement>('fr-name').value; for (const a of friends.asks) later.add(a.code); el.remove(); stop(); msg = ''; btn.focus({ preventScroll: true }); }
  $('fr-close').onclick = close; el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
  $<HTMLInputElement>('fr-name').onchange = (e) => { friends.name = (e.target as HTMLInputElement).value; };
  $('fr-share').onclick = () => {
    const text = `Add me in Balloons of the Frontier. My friend code is ${friends.code}`;
    if ('share' in navigator) navigator.share({ title: 'Balloons of the Frontier', text, url: friends.link }).catch(() => {});
    else void (navigator as Navigator).clipboard?.writeText(friends.link).then(() => say('Link copied. Send it to your friend'), () => say(friends.link));
  };
  $<HTMLFormElement>('fr-form').onsubmit = (e) => { e.preventDefault(); const i = $<HTMLInputElement>('fr-in'), why = friends.add(i.value); if (!why) i.value = ''; say(why || 'Request sent. You are friends as soon as they accept'); };
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (!b) return; const code = b.dataset.code!, act = b.dataset.do;
    if (act === 'yes') { friends.add(code); say(''); } else if (act === 'no') friends.ignore(code);
    else if (act === 'add') say(friends.add(code) || 'Request sent. You are friends as soon as they accept');
    else if (act === 'join') { const d = friends.of(code); if (d?.room) { close(); host.join(d.room); } }
    else if (act === 'invite') { say(friends.invite(code) ? 'Invitation sent' : 'They just went offline'); }
    else if (act === 'del') { if (b.dataset.sure) friends.remove(code); else { b.dataset.sure = '1'; b.textContent = 'Remove?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = '✕'; } }, 3000); } }
  });
  paint(); if (!friends.name) $('fr-name').focus();
}
function say(t: string) { msg = t; const m = document.getElementById('fr-msg'); if (m) m.textContent = t; }
let sig = '';
function paint() {
  const box = document.getElementById('fr-list'); if (!box) { sig = ''; return; } document.getElementById('fr-msg')!.textContent = msg;
  const here = host.room(), free = host.canJoin(), html = friends.asks.map((a) => `<div class="fr-row ask"><i></i><span><b>${esc(a.name || a.code)}</b><small>wants to be your friend</small></span><button class="btn small go" data-do="yes" data-code="${a.code}">Accept</button><button class="btn small" data-do="no" data-code="${a.code}">No</button></div>`).join('')
    + friends.list.map((f) => { const d = friends.of(f.code), nm = esc(f.name || f.code);
      return `<div class="fr-row${d ? ' on' : ''}${d?.room ? ' play' : ''}"><i></i><span><b>${nm}</b><small>${esc(line(f, d))}</small></span>${d?.room && d.room !== here && free ? (full(d) ? '<em>Full</em>' : `<button class="btn small go" data-do="join" data-code="${f.code}" aria-label="Join ${nm}">▶ Join</button>`) : d && here && d.room !== here ? `<button class="btn small go" data-do="invite" data-code="${f.code}" aria-label="Invite ${nm}">Invite</button>` : ''}<button class="btn small fr-del" data-do="del" data-code="${f.code}" aria-label="Remove ${nm}">✕</button></div>`; }).join('')
    + (friends.recent.length ? `<h3 class="fr-h">Recently played with</h3>` + friends.recent.map((m) => `<div class="fr-row"><i></i><span><b>${esc(m.name || m.code)}</b><small>${esc([ago(m.at), m.where].filter(Boolean).join(' · '))}</small></span><button class="btn small go" data-do="add" data-code="${m.code}" aria-label="Add ${esc(m.name || m.code)} as a friend">+ Add friend</button></div>`).join('') : '')
    + (friends.up ? '' : '<p class="fr-none">Connecting…</p>') + (friends.list.length || friends.asks.length || friends.recent.length ? '' : '<p class="fr-none">Nobody here yet. Send your code to a friend, or type theirs above. People you play online with show up here too.</p>');
  if (html !== sig || !box.firstChild) { sig = html; box.innerHTML = html; }
}
/** requests put off with ✕, or already seen in the list: they wait there, without popping up again */
const later = new Set<string>();
/** Somebody wants to be friends: say so on the menu itself, with the button to accept. (In a match it waits; the list has its own buttons.) */
function asked() {
  const a = friends.looking && !document.getElementById('friends-box') ? friends.asks.find((x) => !later.has(x.code)) : undefined, old = document.getElementById('fr-ask');
  if (old && old.dataset.code === a?.code) return; old?.remove(); if (!a) return;
  const nm = esc(a.name || a.code), el = document.createElement('div'); el.id = 'fr-ask'; el.className = 'fr-pop'; el.dataset.code = a.code; el.setAttribute('role', 'alert');
  el.innerHTML = `<span><b>${nm}</b> wants to be your friend</span><button class="btn small go" aria-label="Accept ${nm} as a friend">✔ Accept</button><button class="btn small" aria-label="Later">✕</button>`;
  const [y, n] = Array.from(el.querySelectorAll('button')); y.onclick = () => { const why = friends.add(a.code); if (why) { msg = why; openFriends(); } }; n.onclick = () => { later.add(a.code); asked(); };
  document.body.appendChild(el);
}
/** A friend asks you into their room. */
function invited(f: Friend, d: Doing) {
  if (!host.canJoin()) return; document.getElementById('fr-invite')?.remove();
  const el = document.createElement('div'); el.id = 'fr-invite'; el.className = 'fr-pop'; el.setAttribute('role', 'alert');
  el.innerHTML = `<span><b>${esc(f.name || f.code)}</b> invites you: ${esc([d.mode, d.map].filter(Boolean).join(' · '))}</span><button class="btn small go">▶ Join</button><button class="btn small" aria-label="Dismiss">✕</button>`;
  const [y, n] = Array.from(el.querySelectorAll('button')); y.onclick = () => { el.remove(); document.getElementById('friends-box')?.remove(); host.join(d.room); }; n.onclick = () => el.remove();
  document.body.appendChild(el); setTimeout(() => el.remove(), 45000);
}

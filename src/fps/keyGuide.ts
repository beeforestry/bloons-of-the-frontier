// t237: the keyboard and mouse controls of first person as keycaps, for whoever you play right now. It stays on screen until you press H
// (remembered), then a small "H Controls" chip stays in its place; the pause menu always lists everything.
export interface KeyCtx {
  who: 'trooper' | 'tower' | 'bug' | 'flyer'; survival: boolean; sword: boolean; knight: boolean; /** t257: a warhammer, not a sword */ hammer?: boolean; canSword: boolean; arm: 'gun' | 'bow' | 'musket' | 'dart'; scope: boolean; night: boolean; breakwater: boolean;
  /** the Anti-Tank Trooper: is the launcher up? */ rockets?: boolean;
  /** a monster's click, if not a bite */ hit?: string;
  /** names of the powers, in key order */ powers: string[];
}
type Row = [keys: string, what: string];
/** Keys are split at spaces; "/" stands between alternatives. */
export function keyRows(c: KeyCtx): [string, Row[]][] {
  const out: [string, Row[]][] = [], foot = c.who === 'trooper', bug = c.who === 'bug' || c.who === 'flyer';
  const move: Row[] = c.who === 'tower' ? [] : c.who === 'flyer' ? [['W A S D', 'Fly where you look'], ['Space', 'Up'], ['C', 'Down'], ['Shift', 'Full speed']] : [['W A S D', 'Move'], ['Shift', c.who === 'bug' ? 'Run (hold)' : 'Sprint (hold)']];
  const fight: Row[] = [];
  if (c.who === 'bug') fight.push(['Click', c.hit ?? 'Bite']);
  else if (c.who === 'flyer') fight.push(['Click', c.hit ?? 'Drop a bomb']);
  else if (c.sword) fight.push(['Click', c.hammer ? 'Swing (hold: keep swinging)' : 'Slash (hold: keep swinging)'], ['Wheel↑', c.hammer ? 'Slam the ground' : 'Overhead blow'], ['Wheel↓', 'Stab'], ['Right-click', c.knight ? 'Shield, throws shots back' : 'Parry'], ['C', c.knight ? 'Shield bash' : 'Back to your gun']);
  else {
    fight.push(c.arm === 'bow' ? ['Click', 'Hold to draw, let go to shoot'] : c.arm === 'dart' ? ['Click', 'Throw (hold: keep throwing)'] : ['Click', c.rockets ? 'Six rockets (7 s to load)' : 'Fire']);
    if (c.rockets != null) fight.push(['Q', c.rockets ? 'Back to the AK-47' : 'Rocket launcher']);
    if (c.scope) fight.push(['Right-click / Shift', 'Scope (hold)']); else if (foot) fight.push(['Right-click', 'Aim (hold)']);
    if (foot && c.arm === 'gun' && !c.rockets) fight.push(['R', c.breakwater ? 'Reload / swap at a rack' : 'Reload']); if (c.arm === 'musket') fight.push(['C', 'Bayonet']); else if (c.canSword) fight.push(['C', 'Draw your sword']);
  }
  c.powers.forEach((p, i) => fight.push([bug ? (['Q / 1', 'R / 2', 'F / 3'][i]) : i ? String(i + 1) : 'Q / 1', p]));
  if (move.length) out.push(['Move', move]); out.push([bug ? 'Attack' : 'Fight', fight]);
  if (!bug) {
    const b: Row[] = []; if (foot || !c.survival) b.push(['B', c.survival ? 'Build towers' : 'Build towers']);
    if (!c.survival) b.push(['N', 'Send troops'], ['M', 'Barrage'], ['J', 'Heal drop'], ['G', 'Start the wave']);
    if (foot || !c.survival) b.push(['U', c.who === 'tower' ? 'Upgrade this tower' : 'Upgrade the tower you look at'], ['X', 'Sell it']); if (b.length) out.push(['Towers', b]);
  }
  const more: Row[] = [];
  if (foot) more.push(['F', c.survival ? 'Use, buy, open' : 'Vehicle in / out']);
  if (foot && c.survival) more.push(['V', 'Buy perks'], ['T', 'Streak reward']);
  if (c.night && !bug) more.push(['L', c.who === 'tower' ? 'Searchlight' : 'Flashlight']);
  if (c.breakwater) more.push(['G', 'Start the round']);
  more.push(c.survival ? ['E / Tab', 'Tactical map'] : ['E / Esc', 'Tactical map'], ['P', 'Pause']); out.push(['More', more]);
  return out;
}
export const keyHtml = (c: KeyCtx, hint = true): string => keyRows(c).map(([t, rows]) => `<section><h4>${t}</h4>${rows.map(([k, w]) => `<div><span>${k.split(' ').map((p) => (p === '/' ? '<i>/</i>' : `<kbd>${p}</kbd>`)).join('')}</span><em>${w}</em></div>`).join('')}</section>`).join('') + (hint ? '<p><kbd>H</kbd> hide this</p>' : '');
const KEY = 'bof.keysHidden';
export const keysHidden = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export const hideKeys = (on: boolean) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ } };

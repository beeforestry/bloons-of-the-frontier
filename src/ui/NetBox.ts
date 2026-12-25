import { askTake } from '../net/room';
// Connection notice for guests, in every online mode and over the first-person view: dropped, getting back in, or over.
export class NetBox {
  constructor(private code = '') {}
  private el: HTMLElement | null = null;
  /** Returns true if the event was about the connection. */
  on(ev: Record<string, unknown>): boolean {
    if (ev.k === 'disconnected') {
      const why = String(ev.why ?? '');
      this.show(why === 'bye' ? '⚠ The host left. The match has ended.' : why === 'replaced' ? '⚠ This match is open in another tab.' : why === 'gaveup' ? '⚠ Could not get back to the host.' : '⚠ Lost connection to the host.', why !== 'bye', !!ev.take);
    } else if (ev.k === 'reconnecting') this.show(`<i class="spin"></i> Connection lost. Getting you back in…${(ev.n as number) > 2 ? ` (try ${ev.n})` : ''}${ev.take ? '<br>If the host is not coming back, you can go on with your copy of the match. The others can join you with the same code.' : ''}`, !ev.take, !!ev.take);
    else if (ev.k === 'taken') this.show('⚠ You were away, and your team carried on without you.', true);
    else if (ev.k === 'reconnected') { this.el?.remove(); this.el = null; }
    else return false;
    return true;
  }
  private show(html: string, rejoin: boolean, take = false) {
    if (!this.el) { this.el = document.createElement('div'); this.el.id = 'net-box'; this.el.setAttribute('role', 'status'); document.body.appendChild(this.el); document.exitPointerLock?.(); }
    if (take && this.el.querySelector('#mp-take')) { this.el.querySelector('span')!.innerHTML = html; return; } // don't swap a button under someone's finger
    this.el.innerHTML = `<span>${html}</span>${take ? '<button class="btn small go" id="mp-take">▶ Carry on without the host</button>' : ''}${rejoin ? '<button class="btn small go" id="mp-rejoin">↻ Rejoin</button>' : ''}<button class="btn small" id="mp-tomenu">Menu</button>`;
    const rj = this.el.querySelector<HTMLElement>('#mp-rejoin'); if (rj) rj.onclick = () => location.reload();
    const tk = this.el.querySelector<HTMLElement>('#mp-take'); if (tk) tk.onclick = () => askTake(this.code);
    this.el.querySelector<HTMLElement>('#mp-tomenu')!.onclick = () => { location.href = location.pathname; };
  }
}

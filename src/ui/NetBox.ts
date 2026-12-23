// Connection notice for guests, in every online mode and over the first-person view: dropped, getting back in, or over.
export class NetBox {
  private el: HTMLElement | null = null;
  /** Returns true if the event was about the connection. */
  on(ev: Record<string, unknown>): boolean {
    if (ev.k === 'disconnected') {
      const why = String(ev.why ?? '');
      this.show(why === 'bye' ? '⚠ The host left. The match has ended.' : why === 'replaced' ? '⚠ This match is open in another tab.' : why === 'gaveup' ? '⚠ Could not get back to the host.' : '⚠ Lost connection to the host.', why !== 'bye');
    } else if (ev.k === 'reconnecting') this.show(`<i class="spin"></i> Connection lost. Getting you back in…${(ev.n as number) > 2 ? ` (try ${ev.n})` : ''}`, true);
    else if (ev.k === 'reconnected') { this.el?.remove(); this.el = null; }
    else return false;
    return true;
  }
  private show(html: string, rejoin: boolean) {
    if (!this.el) { this.el = document.createElement('div'); this.el.id = 'net-box'; this.el.setAttribute('role', 'status'); document.body.appendChild(this.el); document.exitPointerLock?.(); }
    this.el.innerHTML = `<span>${html}</span>${rejoin ? '<button class="btn small go" id="mp-rejoin">↻ Rejoin</button>' : ''}<button class="btn small" id="mp-tomenu">Menu</button>`;
    const rj = this.el.querySelector<HTMLElement>('#mp-rejoin'); if (rj) rj.onclick = () => location.reload();
    this.el.querySelector<HTMLElement>('#mp-tomenu')!.onclick = () => { location.href = location.pathname; };
  }
}

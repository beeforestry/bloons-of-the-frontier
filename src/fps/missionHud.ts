import { guns, SIGNAL, type Rounds } from '../overrun/Rounds';
import type { Vec } from '../core/types';
import { dist } from '../core/math';

/** Only the objective title is announced. Range and time can change ten times a second. */
export class MissionHud {
  private element = document.createElement('section');
  private phase: HTMLElement;
  private objective: HTMLElement;
  private detail: HTMLElement;
  private arrow: HTMLElement;
  private progress: HTMLProgressElement;
  constructor(parent: Element, startButton: HTMLElement) {
    this.element.className = 'ps-mission';
    this.element.setAttribute('aria-label', 'Mission objective');
    this.element.innerHTML = '<small></small><strong aria-live="polite"></strong><span class="mission-detail"><i aria-hidden="true">↑</i><span></span></span><progress aria-label="Signal strength" max="100" hidden></progress>';
    this.phase = this.element.querySelector('small')!;
    this.objective = this.element.querySelector('strong')!;
    this.detail = this.element.querySelector('.mission-detail span')!;
    this.arrow = this.element.querySelector('i')!;
    this.progress = this.element.querySelector('progress')!;
    this.element.appendChild(startButton);
    parent.appendChild(this.element);
  }
  update(run: Rounds, at: Vec, yaw: number, scale: number) {
    const post = run.signal, arrival = run.arrival;
    let phase = 'Breakwater', title: string, detail: string, target: Vec | undefined;
    let progress: number | null = null;
    if (run.pickup !== null) {
      phase = 'Extraction'; title = 'Rescue inbound'; detail = 'Stay alive · pickup in ' + Math.ceil(SIGNAL.pickupSeconds - run.pickup) + 's';
    } else if (post && (post.kind === 'rescue' || post.inRange || !arrival || arrival.elapsed >= arrival.unloadAt)) {
      const rescue = post.kind === 'rescue';
      phase = rescue ? 'Extraction' : 'Optional · field relay';
      title = post.inRange ? 'Transmitting' : rescue ? 'Reach the rescue beacon' : 'Link up for supplies';
      detail = post.inRange ? 'Hold the ring · ' + Math.ceil(post.required - post.seconds) + 's left' : post.seconds ? 'Link paused · return to the ring' : rescue ? 'Hold the signal for pickup' : 'Health + ' + SIGNAL.supplyPoints + ' points';
      target = post;
      progress = Math.floor(100 * post.seconds / post.required);
    } else if (run.exploring) {
      phase = 'Breakwater · loadout'; title = 'Choose your weapon';
      const nearest = run.racks.reduce<typeof run.racks[number] | undefined>((best, rack) =>
        !best || dist(at, rack) < dist(at, best) ? rack : best, undefined);
      target = nearest;
      detail = nearest ? guns[nearest.gun].name + ' rack' : 'Start the first round when ready';
    } else if (run.wait > 0) {
      phase = 'Round ' + (run.round + 1) + ' / 5';
      title = run.round ? 'Regroup' : 'Hold the coast';
      detail = 'Next contact in ' + Math.ceil(run.wait) + 's';
    } else {
      phase = 'Round ' + run.round + ' / 5';
      title = arrival && arrival.elapsed < arrival.unloadAt
        ? arrival.kind === 'carrier' ? 'Carrier inbound' : 'Breach opening'
        : run.round === 5 ? 'Break the final wave' : 'Repel the hive';
      target = arrival && arrival.elapsed < arrival.unloadAt ? arrival : undefined;
      detail = target && arrival ? 'Contact in ' + Math.ceil(arrival.unloadAt - arrival.elapsed) + 's'
        : run.remaining + (run.remaining === 1 ? ' hostile remaining' : ' hostiles remaining');
    }
    if (target && !post?.inRange && dist(at, target) * scale > 1) {
      const angle = Math.atan2(target.x - at.x, at.y - target.y) + yaw;
      this.arrow.hidden = false;
      this.arrow.style.transform = 'rotate(' + angle + 'rad)';
      detail = Math.round(dist(at, target) * scale) + ' m · ' + detail;
    } else this.arrow.hidden = true;
    if (progress !== null) detail += ' · ' + progress + '%';
    if (this.phase.textContent !== phase) this.phase.textContent = phase;
    if (this.objective.textContent !== title) this.objective.textContent = title;
    if (this.detail.textContent !== detail) this.detail.textContent = detail;
    this.progress.hidden = progress === null;
    if (progress !== null) this.progress.value = progress;
    this.element.classList.toggle('signal-active', !!post);
  }
}

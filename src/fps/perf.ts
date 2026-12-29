// t248 measuring first person: every frame's length (average FPS, 1% low) and, where the browser allows it, the graphics chip's own time
// per pass (EXT_disjoint_timer_query_webgl2; Chrome has it, Safari does not). GPU queries only run while somebody is looking.
import type * as THREE from 'three';
interface Q { q: WebGLQuery; name: string }
interface Ext { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
export class Perf {
  private ms = new Float32Array(1200); private n = 0; private gl: WebGL2RenderingContext; private ext: Ext | null; private wait: Q[] = []; private free: WebGLQuery[] = []; private open = false;
  /** smoothed GPU milliseconds per pass */ readonly gpu: Record<string, number> = {}; watch = false; private el: HTMLElement | null = null; private t = 0;
  constructor(r: THREE.WebGLRenderer) { this.gl = r.getContext() as WebGL2RenderingContext; this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2') as Ext | null; }
  get timers() { return !!this.ext; }
  frame(ms: number) { if (ms > 0 && ms < 1000) this.ms[this.n++ % this.ms.length] = ms; }
  reset() { this.n = 0; for (const k of Object.keys(this.gpu)) delete this.gpu[k]; }
  /** Average FPS and the average of the slowest 1 % of frames, over the last 1200 at most. */
  stats() {
    const k = Math.min(this.n, this.ms.length); if (!k) return { frames: 0, avg: 0, low1: 0 };
    const a = Array.from(this.ms.subarray(0, k)).sort((x, y) => y - x), w = Math.max(1, Math.round(k * 0.01)), sum = (b: number[]) => b.reduce((x, y) => x + y, 0);
    return { frames: k, avg: 1000 * k / sum(a), low1: 1000 * w / sum(a.slice(0, w)) };
  }
  /** Time `f` on the graphics chip under `name`. Passes must not nest. */
  pass(name: string, f: () => void) {
    if (!this.watch || !this.ext || this.open || this.wait.length > 60) { f(); return; }
    const gl = this.gl, q = this.free.pop() ?? gl.createQuery(); if (!q) { f(); return; }
    this.open = true; gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    try { f(); } finally { gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.open = false; this.wait.push({ q, name }); }
  }
  private poll() {
    if (!this.ext) return; const gl = this.gl, bad = gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
    while (this.wait.length && gl.getQueryParameter(this.wait[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const { q, name } = this.wait.shift()!, v = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6; this.free.push(q);
      if (!bad && v < 500) this.gpu[name] = name in this.gpu ? this.gpu[name] * 0.92 + v * 0.08 : v;
    }
  }
  /** The read-out at the top of the screen. */
  show(root: HTMLElement, on: boolean, extra: () => string) {
    this.watch = on; if (!on) { this.el?.remove(); this.el = null; return; } this.poll();
    if (!this.el) { this.el = document.createElement('div'); this.el.id = 'ps-perf'; root.appendChild(this.el); }
    const now = performance.now(); if (now - this.t < 500) return; this.t = now; const s = this.stats(), g = Object.entries(this.gpu).sort((a, b) => b[1] - a[1]);
    this.el.textContent = `${s.avg.toFixed(0)} FPS   1% low ${s.low1.toFixed(0)}   ${extra()}` + (g.length ? `\nGPU ${g.reduce((a, b) => a + b[1], 0).toFixed(1)} ms: ${g.slice(0, 5).map(([k, v]) => `${k} ${v.toFixed(1)}`).join('  ')}` : '');
  }
  dispose() { this.el?.remove(); for (const { q } of this.wait) this.gl.deleteQuery(q); for (const q of this.free) this.gl.deleteQuery(q); this.wait = []; this.free = []; }
}

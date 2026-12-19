// t137: a flow field for Overrun's hunting bugs. Bugs used to steer straight at their prey and only sidestep locally, so a
// survivor behind a building, across a cove or past a closed gate left them scraping along the obstacle. Every few tenths of
// a second the host floods a coarse 2 m grid outward from every survivor (a multi-source BFS, ~50k cells on El Morro, well
// under a millisecond); a bug whose straight line is blocked follows the falling distance around the obstacle instead.
// The grid only knows static solids (water, buildings, map edge, closed gates); towers, parked vehicles and other bugs are
// still handled by the local sidestep in moveMonster.

export class FlowField {
  readonly cols: number; readonly rows: number;
  /** 1 = a bug can stand in this cell */
  pass: Uint8Array; dist: Int32Array;
  private q: Int32Array;
  constructor(readonly w: number, readonly h: number, readonly cell: number) {
    this.cols = Math.ceil(w / cell); this.rows = Math.ceil(h / cell);
    const n = this.cols * this.rows; this.pass = new Uint8Array(n); this.dist = new Int32Array(n).fill(-1); this.q = new Int32Array(n);
  }
  /** rows classified so far (the first full pass must finish before the field is used) */
  private row = 0; ready = false;
  /** (Re)classify the next `n` rows with `free(x, y)` at each cell centre, cycling forever, so towers placed or buildings
   *  razed show up within a second or so without a hitch. */
  classify(free: (x: number, y: number) => boolean, n = 4) {
    const { cols, rows, cell } = this;
    for (let r = 0; r < n; r++) {
      const j = this.row;
      for (let i = 0; i < cols; i++) this.pass[j * cols + i] = free((i + 0.5) * cell, (j + 0.5) * cell) ? 1 : 0;
      if (++this.row >= rows) { this.row = 0; this.ready = true; }
    }
  }
  /** `wall(ax, ay, bx, by)`: an extra barrier between two neighbouring cell centres (closed gates). */
  flood(sources: { x: number; y: number }[], wall?: (ax: number, ay: number, bx: number, by: number) => boolean) {
    const { cols, rows, cell, pass, dist, q } = this; dist.fill(-1);
    let head = 0, tail = 0;
    for (const s of sources) {
      const i = Math.floor(s.x / cell), j = Math.floor(s.y / cell); if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
      const k = j * cols + i; if (dist[k] === 0) continue; dist[k] = 0; q[tail++] = k; // a survivor's own cell counts even if marked solid
    }
    while (head < tail) {
      const k = q[head++], i = k % cols, j = (k / cols) | 0, d = dist[k] + 1;
      for (let n = 0; n < 4; n++) {
        const ni = i + (n === 0 ? 1 : n === 1 ? -1 : 0), nj = j + (n === 2 ? 1 : n === 3 ? -1 : 0);
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const nk = nj * cols + ni; if (dist[nk] >= 0 || !pass[nk]) continue;
        if (wall && wall((i + 0.5) * cell, (j + 0.5) * cell, (ni + 0.5) * cell, (nj + 0.5) * cell)) continue;
        dist[nk] = d; q[tail++] = nk;
      }
    }
  }
  /** Is the straight line a -> b clear of solid cells? */
  clear(ax: number, ay: number, bx: number, by: number): boolean {
    const { cols, rows, cell, pass } = this, L = Math.hypot(bx - ax, by - ay), n = Math.ceil(L / (cell * 0.5));
    for (let s = 1; s < n; s++) {
      const x = ax + ((bx - ax) * s) / n, y = ay + ((by - ay) * s) / n, i = Math.floor(x / cell), j = Math.floor(y / cell);
      if (i < 0 || j < 0 || i >= cols || j >= rows || !pass[j * cols + i]) return false;
    }
    return true;
  }
  /** Heading (radians) down the field from (x, y), or null where the field doesn't reach. Looks at all 8 neighbours and
   *  steers at the lowest; diagonals only where both side cells are open, so bugs don't cut building corners. */
  dir(x: number, y: number): number | null {
    const { cols, rows, cell, dist, pass } = this, i = Math.floor(x / cell), j = Math.floor(y / cell);
    if (i < 0 || j < 0 || i >= cols || j >= rows) return null;
    const here = dist[j * cols + i]; if (here === 0) return null;
    let best = here < 0 ? Infinity : here, bi = 0, bj = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
      const d = dist[nj * cols + ni]; if (d < 0) continue;
      if (di && dj && (!pass[j * cols + ni] || !pass[nj * cols + i])) continue;
      const c = d + (di && dj ? 0.4 : 0); // prefer straight steps on ties
      if (c < best) { best = c; bi = di; bj = dj; }
    }
    if (!bi && !bj) return null;
    return Math.atan2((j + bj + 0.5) * cell - y, (i + bi + 0.5) * cell - x);
  }
}

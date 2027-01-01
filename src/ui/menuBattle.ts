// The fight at El Morro in the menu's picture: the garrison's shots, shells on the bosses, flak round the airship, the black dragon's fire, and the Anti-Tank Trooper's rockets.
// Places are fractions of the picture bay.webp (art_src/menu/coast.py writes them next to its render). Only to look at; drawn on one small canvas.
type P = readonly [number, number];
const RIFLES: readonly P[] = [[.4556, .5628], [.4701, .5606], [.4964, .5602], [.5362, .559], [.5406, .5625], [.575, .5678], [.5045, .6575], [.5234, .6588], [.5392, .6561], [.5764, .6568], [.6187, .6564], [.6368, .6588], [.6541, .6583], [.6675, .6586], [.3762, .5571], [.4282, .5604], [.2949, .5598], [.343, .5584], [.3698, .5561], [.3592, .4477]];
const BUGS: readonly P[] = [[.504, .771], [.527, .757], [.423, .771], [.555, .771], [.648, .77], [.676, .77], [.5, .789], [.646, .774], [.74, .771], [.497, .716], [.537, .734], [.568, .712], [.44, .659], [.635, .722], [.457, .735]];
const GUNS: readonly P[] = [[.5341, .5817], [.6329, .6644]], FLAK: P = [.4023, .455], SHIP: P = [.935, .775], BOSSES: readonly P[] = [[.55, .735], [.565, .722], [.472, .725], [.745, .77]];
const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)], near = (p: P, r: number): P => [p[0] + (Math.random() - .5) * r, p[1] + (Math.random() - .5) * r * 1.4];

interface Shot { a: P; b: P; t: number; life: number; arc: number; kind: 'round' | 'shell' | 'rocket' | 'flak'; puffed: number }
interface Puff { x: number; y: number; vx: number; vy: number; t: number; life: number; r0: number; r1: number; s: HTMLCanvasElement; o: number; add: boolean }

/** A soft round picture to stamp: cheaper than a gradient for every puff. */
function stamp(stops: [number, string][], lumpy = false) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  const blob = (x: number, y: number, r: number) => { const k = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, s]) => k.addColorStop(o, s)); g.fillStyle = k; g.fillRect(0, 0, 64, 64); };
  if (lumpy) for (let i = 0; i < 7; i++) blob(32 + Math.cos(i * 2.4) * (i ? 12 : 0), 32 + Math.sin(i * 2.4) * (i ? 11 : 0), 19); else blob(32, 32, 32);
  return c;
}

/** `rocket` and `mouth` give the places of the trooper's launcher and the black dragon's mouth in the picture, or null when they can't be seen. */
export function battle(rocket: () => P | null, mouth: () => P | null) {
  const c = document.createElement('canvas'); c.className = 'ms-fight'; const g = c.getContext('2d')!;
  const FIRE = stamp([[0, '#fffbe2'], [.25, '#ffe07a'], [.55, '#ff8a2bcc'], [1, '#ff4a1000']]), GLOW = stamp([[0, '#fff3c8'], [.3, '#ffcf6a88'], [1, '#ff9a3000']]), SMOKE = stamp([[0, '#6d665ecc'], [.6, '#7f786f55'], [1, '#8a837a00']], true), WHITE = stamp([[0, '#fffffff0'], [.5, '#f4fbff88'], [1, '#f0faff00']], true), FLAKS = stamp([[0, '#3c3a3ecc'], [.6, '#4a484d66'], [1, '#55525800']], true);
  const shots: Shot[] = [], puffs: Puff[] = []; let w = 0, h = 0, at = { rifle: .5, gun: 1.6, flak: 2.2, rocket: 3, ship: 4.5, dragon: 2.5 }, blow = 0;
  const puff = (x: number, y: number, r0: number, r1: number, life: number, s: HTMLCanvasElement, o = 1, add = false, vx = 0, vy = 0) => { if (puffs.length < 110) puffs.push({ x, y, vx, vy, t: 0, life, r0, r1, s, o, add }); };
  const fire = (a: P, b: P, kind: Shot['kind'], life: number, arc = 0) => shots.push({ a, b, t: 0, life, arc, kind, puffed: 0 });
  const boom = (x: number, y: number, r: number) => {
    puff(x, y, r * 1.1, r * 2.3, .35, GLOW, .9, true); for (let i = 0; i < 5; i++) { const q = i * 1.26, e = r * .35; puff(x + Math.cos(q) * e, y + Math.sin(q) * e * 1.3, r * .35, r * .8, .34 + i * .05, FIRE, 1, true); puff(x + Math.cos(q) * e, y - r * .2 + Math.sin(q) * e, r * .5, r * 1.35, 1.5 + Math.random() * .9, SMOKE, .62, false, .003, -.018); }
    if (y > .74) for (let i = -2; i < 3; i++) puff(x + i * r * .42, y + r * .6, r * .22, r * .5, .8, WHITE, .85, false, i * .006, -.06 + Math.abs(i) * .014);
  };
  const where = (s: Shot, k: number): P => [s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k - s.arc * 4 * k * (1 - k)];
  const due = (k: keyof typeof at, dt: number, lo: number, hi: number) => { at[k] -= dt; if (at[k] > 0) return false; at[k] = lo + Math.random() * (hi - lo); return true; };
  return { c,
    size() { const q = Math.min(1600, Math.round(c.clientWidth * Math.min(2, devicePixelRatio || 1))); if (q && q !== c.width) { w = c.width = q; h = c.height = Math.round(q * 9 / 16); } },
    draw(dt: number) {
      if (!w) return; dt = Math.min(dt, .1);
      if (due('rifle', dt, .05, .42)) { const a = pick(RIFLES); fire(a, near([...BUGS].sort((p, q) => Math.hypot(p[0] - a[0], p[1] - a[1]) - Math.hypot(q[0] - a[0], q[1] - a[1]))[Math.floor(Math.random() * 4)], .012), 'round', .16); puff(a[0], a[1], .004, .009, .1, FIRE, 1, true); }
      if (due('gun', dt, 2.2, 4.2)) { const a = pick(GUNS); fire(a, near(pick(BOSSES), .02), 'shell', .42, .03); puff(a[0], a[1], .010, .019, .16, FIRE, 1, true); for (let i = 0; i < 3; i++) puff(a[0] + i * .004, a[1], .005, .016, .9, WHITE, .5, false, .012, -.004); }
      if (due('flak', dt, 1.1, 2.6)) { fire(FLAK, [.47 + Math.random() * .13, .15 + Math.random() * .17], 'flak', .5); puff(FLAK[0], FLAK[1], .006, .012, .12, FIRE, 1, true); }
      if (due('ship', dt, 5, 8)) { fire(SHIP, near([.755, .765], .01), 'shell', .7, .05); puff(SHIP[0], SHIP[1], .010, .02, .2, FIRE, 1, true); puff(SHIP[0] - .006, SHIP[1], .008, .022, 1.3, WHITE, .6); }
      if (due('rocket', dt, 6, 9)) { const a = rocket(); if (a) fire(a, near([.556, .722], .015), 'rocket', 1.15, .05); else at.rocket = 1.5; }
      if (due('dragon', dt, 6, 10)) blow = .95;
      if (blow > 0) { // its fire runs down on the nearest wall
        blow -= dt; const m = mouth(); if (m) { const far = Math.max(.06, .575 - m[1]), side = -far * .30; for (let i = 0; i < 3; i++) { const l = .42 + Math.random() * .2, j = .012; puff(m[0], m[1], .0035, .019, l, FIRE, .95, true, (side + (Math.random() - .5) * j) / l, (far * (.8 + Math.random() * .3)) / l); } if (Math.random() < .35) puff(m[0] + side, m[1] + far, .008, .03, 1.6, SMOKE, .5, false, .003, -.02); }
      }
      g.clearRect(0, 0, w, h); g.lineCap = 'round';
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i]; s.t += dt; const k0 = Math.min(1, s.t / s.life), k = s.kind === 'rocket' ? k0 * k0 * .6 + k0 * .4 : k0, p = where(s, k);
        if (s.kind === 'rocket') { for (let e = s.puffed; e < k; e += .035) { const q = where(s, e); puff(q[0], q[1], .009 * (1 - e * .6), .026 * (1 - e * .6), 1.5, WHITE, .75, false, 0, -.004); } s.puffed = k; }
        if (k0 >= 1) { shots.splice(i, 1); const b = s.b; if (s.kind === 'round') puff(b[0], b[1], .002, .007, .14, GLOW, .9, true); else if (s.kind === 'flak') { puff(b[0], b[1], .007, .012, .12, FIRE, 1, true); puff(b[0], b[1], .007, .018, 2.1, FLAKS, .7, false, .003, -.002); } else boom(b[0], b[1], s.kind === 'rocket' ? .03 : .019); continue; }
        const q = where(s, Math.max(0, k - (s.kind === 'round' ? .3 : s.kind === 'rocket' ? .035 : .1))), size = s.kind === 'rocket' ? 1 - .55 * k : 1;
        for (const [lw, col] of (s.kind === 'rocket' ? [[.0075, '#5c5638'], [.004, '#d8cfa4']] : [[.0026, '#ff9a3c88'], [.0011, '#fff3c4']]) as [number, string][]) { g.strokeStyle = col; g.lineWidth = Math.max(1, lw * w * size); g.beginPath(); g.moveTo(q[0] * w, q[1] * h); g.lineTo(p[0] * w, p[1] * h); g.stroke(); }
        if (s.kind === 'rocket') { const r = .016 * size * w; g.globalCompositeOperation = 'lighter'; g.drawImage(FIRE, q[0] * w - r, q[1] * h - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; }
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.t += dt; const k = p.t / p.life; if (k >= 1) { puffs.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; const r = (p.r0 + (p.r1 - p.r0) * Math.sqrt(k)) * w; g.globalAlpha = p.o * (1 - k) * Math.min(1, p.t * 22); g.globalCompositeOperation = p.add ? 'lighter' : 'source-over'; g.drawImage(p.s, p.x * w - r, p.y * h - r, r * 2, r * 2);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    },
    end() { c.remove(); } };
}

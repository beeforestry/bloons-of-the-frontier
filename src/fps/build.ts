// t136: place Overrun towers from first person. B (pad: View) opens a build bar; a see-through copy of the picked tower
// follows the crosshair on the ground (green = it fits, red = it doesn't, with the reason under the crosshair), its range
// ring drapes over the terrain, green markers show every buildable spot around you (a magnet snaps onto them), and click / RT / Ⓐ builds it through the same host action as the tactical map.
import * as THREE from 'three';
import { towerById } from '../data/towers';
import { OV_SHOP, OV_MAX_TOWERS, OV_PLACE_RANGE } from '../overrun/data';
import { assetUrl } from '../assetUrl';
import type { Game } from '../game/Game';
import type { Vec } from '../core/types';

/** What the build mode needs from the overrun match (kept structural so this file doesn't pull the whole mode in). */
export interface BuildItem {
  id: string; cost: number; label: string; icon: string;
  /** t219: things you call in rather than build (troops, leader powers). `verb` = the button, `price` = text instead of credits,
   *  `poor` = can't be used now, `r` = marked radius (map px), `shape` = marked outline, `self` = no aiming, it just happens. */
  call?: { name: string; verb: string; price: string; poor: boolean; r?: number; shape?: (at: Vec) => Vec[]; self?: boolean; glyph?: string; up?: { text: string; poor: boolean } | null };
}
export interface BuildOv {
  /** t218 tower defense: its own list (the current faction's), limits and currency; survival leaves these out. */
  shop?: BuildItem[]; maxTowers?: number; range?: number; cur?: string;
  tabs?: { label: string; icon: string; color: string }[]; tab?: number;
  spotOk?(id: string, x: number, y: number): boolean;
  /** changes whenever a card would read differently for a reason other than your points (cooldowns, energy…) */
  state?(): string;
  me: { points: number; towers: number; unit: { x: number; y: number; alive: boolean } | null } | null;
  placeCheck(p: NonNullable<BuildOv['me']>, id: string, at: Vec): { why: string; spot: { x?: number; y?: number; c: number; r: number } | null; cost: number };
  shopCost(it: BuildItem): number;
  actLocal?: (a: string, d: Record<string, unknown>) => string;
}
export interface BuildHost {
  scene: THREE.Scene; g: Game; S: number; root: HTMLElement;
  /** ground height (m) under map px */
  h: (x: number, y: number) => number;
  /** a fresh model of tower `id` at tier 0 (root stands on y=0, already scaled like the placed tower) */
  model: (id: string) => THREE.Object3D;
  /** t142: phone controls (the tip names the on-screen BUILD / 🛠 buttons instead of mouse / pad) */
  touch?: boolean;
}

const CALL_M = 70;         // you can call things down farther than you can build
const REACH_M = 28;        // the crosshair ray looks this far for ground (m); placement range still applies on top
const MIN_M = 4.5;         // never closer than this (horizontal m): a tower dropped at your feet would wall you in and fill the view
const RING_N = 72;
const SPOT_M = 2.0;        // build-marker spacing (m)
const SPOT_R = 34;         // markers are shown this far around you (m)
const SPOT_MAX = 900;
const MAGNET_M = 2.6;      // a crosshair this close to a marker snaps the ghost onto it

export class FpBuild {
  active = false; sel = 0; at: Vec | null = null; ok = false; why = '';
  placed = 0; refused = 0;
  private ghost = new THREE.Group(); private model: THREE.Object3D | null = null; private modelId = '';
  private ring: THREE.LineLoop; private ringPos: Float32Array; private foot: THREE.Mesh;
  private okMat = new THREE.MeshStandardMaterial({ color: 0x7dff9a, emissive: 0x1f7a34, transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.6 });
  private badMat = new THREE.MeshStandardMaterial({ color: 0xff6a5a, emissive: 0x7a1f1a, transparent: true, opacity: 0.45, depthWrite: false, roughness: 0.6 });
  private ringMat = new THREE.LineBasicMaterial({ color: 0x9dffb2, transparent: true, opacity: 0.95, depthWrite: false });
  private bar: HTMLDivElement; private tip: HTMLDivElement; private sig = '';
  /** buildable spots around you for the picked tower (map px), drawn as green ground markers */
  spots: Vec[] = []; private spotKey = ''; private spotT = 0; private spotMesh: THREE.InstancedMesh; spotMs = 0;
  private spotMat = new THREE.MeshBasicMaterial({ color: 0x7dff9a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  private m4 = new THREE.Matrix4();
  private v = new THREE.Vector3();

  constructor(private host: BuildHost, private ov: BuildOv) {
    const mk = (n: number) => new Float32Array(n * 3);
    this.ringPos = mk(RING_N);
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(this.ringPos, 3));
    this.ring = new THREE.LineLoop(rg, this.ringMat); this.ring.frustumCulled = false; this.ring.renderOrder = 5;
    this.foot = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7dff9a, transparent: true, opacity: 0.28, depthWrite: false }));
    this.foot.renderOrder = 4;
    this.spotMesh = new THREE.InstancedMesh(new THREE.RingGeometry(0.2, 0.38, 4, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), this.spotMat, SPOT_MAX);
    this.spotMesh.count = 0; this.spotMesh.frustumCulled = false; this.spotMesh.renderOrder = 4; this.spotMesh.name = 'fp_build_spots';
    this.ghost.add(this.foot); this.ghost.visible = false; this.ghost.name = 'fp_build_ghost';
    for (const o of [this.ghost, this.ring, this.spotMesh]) { o.userData.arcade = true; o.visible = false; host.scene.add(o); }
    this.bar = document.createElement('div'); this.bar.className = 'ps-build'; this.bar.hidden = true;
    this.tip = document.createElement('div'); this.tip.className = 'ps-build-tip'; this.tip.hidden = true;
    host.root.append(this.bar, this.tip);
    // pick on pointerdown: the bar re-renders when your points change, and a re-render between press and release would eat a click
    // t190: a finger picks on release instead, so you can swipe the row to the later towers (a swipe ends in pointercancel)
    let tapI = -1, tapX = 0;
    this.bar.addEventListener('pointerdown', (e) => { e.stopPropagation(); const tb = (e.target as HTMLElement).closest<HTMLElement>('[data-t]'); if (tb) { this.setTab(+tb.dataset.t!); return; } if ((e.target as HTMLElement).closest('[data-up]')) { this.research(); return; } const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]'); tapI = -1; if (!b) return; if (e.pointerType === 'touch') { tapI = +b.dataset.i!; tapX = e.clientX; } else this.select(+b.dataset.i!); });
    this.bar.addEventListener('pointerup', (e) => { if (tapI >= 0 && Math.abs(e.clientX - tapX) < 12) this.select(tapI); tapI = -1; });
    this.bar.addEventListener('pointercancel', () => { tapI = -1; });
  }
  private shown = -1;
  private get list(): BuildItem[] { return this.ov.shop ?? OV_SHOP; }
  private name(it: BuildItem) { return it.call?.name ?? towerById(it.id).name; }
  private priceOf(it: BuildItem, c = this.ov.shopCost(it)) { return it.call?.price ?? this.money(c); }
  /** What the fire button does right now (t219). */
  get verb() { return this.list[this.sel]?.call?.verb ?? 'BUILD'; }
  /** Open the bar right on an entry, whatever tab it is in (M / J / N keys). `find` returns its [tab, index]. */
  open(tab: number, i: number): boolean {
    if (!this.toggle(true) || !this.setTab(tab)) return false;
    this.select(i); return true;
  }
  /** Research the picked troop's next tier. True when the pick can be upgraded at all. */
  research(): boolean {
    const it = this.active ? this.list[this.sel] : null; if (!it?.call?.up) return false;
    const why = this.ov.actLocal?.('research', { id: it.id }) ?? 'no match'; this.sig = '';
    if (why) { this.host.g.toast(why, '#ff8a7a'); this.host.g.sfx('error'); } return true;
  }
  private get range() { return this.ov.range ?? OV_PLACE_RANGE; }
  /** A price in this mode's currency: "120 ★" in survival, "¢120" in tower defense. */
  private money(n: number) { return this.ov.cur ? this.ov.cur + n.toLocaleString() : `${n} ★`; }
  /** t218: show another faction's towers (tower defense only). True when there are tabs to turn. */
  setTab(i: number): boolean {
    const n = this.ov.tabs?.length ?? 0; if (!n || !this.active) return false;
    this.ov.tab = ((i % n) + n) % n; this.bar.innerHTML = ''; this.sig = ''; this.spotKey = ''; this.shown = -1;
    this.sel = Math.max(0, this.firstAffordable()); return true;
  }
  turnTab(d: number) { return this.setTab((this.ov.tab ?? 0) + d); }
  get id() { return this.list[this.sel].id; }
  /** Survivor on foot in a live match: the only time the build bar opens. */
  can() { const p = this.ov.me; return !!p?.unit?.alive; }
  toggle(on = !this.active) {
    if (on && !this.can()) return false;
    this.active = on; this.sig = '';
    if (on) { const i = this.firstAffordable(); if (i >= 0 && !this.affordable(this.sel)) this.sel = i; }
    else { this.ghost.visible = this.ring.visible = this.spotMesh.visible = false; this.tip.hidden = true; }
    this.bar.hidden = !on; this.host.root.classList.toggle('building', on);
    return true;
  }
  select(i: number) { if (i < 0 || i >= this.list.length) return; this.sel = i; this.sig = ''; this.spotKey = ''; if (!this.active) this.toggle(true); }
  cycle(d: number) { this.select((this.sel + d + this.list.length) % this.list.length); }
  private affordable(i: number) { const p = this.ov.me; const it = this.list[i]; return !!p && (it.call ? !it.call.poor : p.points >= this.ov.shopCost(it)); }
  private firstAffordable() { for (let i = 0; i < this.list.length; i++) if (this.affordable(i)) return i; return -1; }

  /** Per frame: crosshair ray -> ground point, snapped spot, ghost + rings + HUD. */
  update(ray: THREE.Ray, dt: number, wallDist?: number) {
    if (!this.active) return;
    if (!this.can()) { this.toggle(false); return; }
    const { S, h } = this.host, p = this.ov.me!;
    this.ensureModel();
    // march the crosshair ray against the walkable ground (heightfield: the same surface towers stand on)
    let hit: THREE.Vector3 | null = null; const o = ray.origin, d = ray.direction;
    const far = this.list[this.sel].call ? CALL_M : REACH_M, lim = Math.min(far, wallDist ?? Infinity);
    for (let t = 0.6, prev = 0.6; t <= lim; prev = t, t += t < 8 ? 0.25 : 0.5) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y <= h(x / S, z / S)) { // bisect the crossing for a steady point on slopes
        let a = prev, b = t; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (o.y + d.y * m <= h((o.x + d.x * m) / S, (o.z + d.z * m) / S)) b = m; else a = m; }
        hit = this.v.set(o.x + d.x * b, 0, o.z + d.z * b); break;
      }
    }
    // looking at a wall before any ground: the ghost goes to the wall's foot on your side
    if (!hit && wallDist != null && wallDist <= far) { const b = Math.max(0.6, wallDist - 0.6); hit = this.v.set(o.x + d.x * b, 0, o.z + d.z * b); }
    // looking at the sky / too far: hold the ghost at the reach limit along your view so it stays in sight
    if (!hit) { const L = Math.hypot(d.x, d.z) || 1, r = Math.min(REACH_M, this.range * S) * 0.6; hit = this.v.set(o.x + (d.x / L) * r, 0, o.z + (d.z / L) * r); }
    { const ex = hit.x - o.x, ez = hit.z - o.z, L = Math.hypot(ex, ez), hx = Math.hypot(d.x, d.z) || 1;
      if (L < MIN_M) { const ux = L > 0.3 ? ex / L : d.x / hx, uz = L > 0.3 ? ez / L : d.z / hx; hit.set(o.x + ux * MIN_M, 0, o.z + uz * MIN_M); } }
    this.refreshSpots(p, dt);
    let want = { x: hit.x / S, y: hit.z / S }, chk = this.ov.placeCheck(p, this.id, want);
    if (chk.why && this.spots.length) { // magnet: just off a buildable patch -> snap onto its nearest marker
      let best: Vec | null = null, bd = (MAGNET_M / S) ** 2;
      for (const q of this.spots) { const dd = (q.x - want.x) ** 2 + (q.y - want.y) ** 2; if (dd < bd) { bd = dd; best = q; } }
      if (best) { const c2 = this.ov.placeCheck(p, this.id, best); if (!c2.why) { want = best; chk = c2; } }
    }
    const at = chk.spot && chk.spot.x !== undefined ? { x: chk.spot.x, y: chk.spot.y! } : chk.spot ? this.host.g.grid.cellCenter(chk.spot.c, chk.spot.r) : want;
    this.at = at; this.ok = !chk.why; this.why = chk.why;
    // ghost: model + footprint, tinted; a slow bob so it reads as a preview, not a built tower
    const gy = h(at.x, at.y);
    const call = this.list[this.sel].call;
    this.ghost.visible = !call?.self; this.ghost.position.set(at.x * S, gy + 0.03 + (this.ok ? Math.sin(performance.now() / 260) * 0.04 : 0), at.y * S);
    this.ghost.rotation.y += dt * 0.35;
    const mat = this.ok ? this.okMat : this.badMat;
    this.model?.traverse((m) => { if ((m as THREE.Mesh).isMesh && (m as THREE.Mesh).material !== mat) (m as THREE.Mesh).material = mat; });
    this.foot.visible = !call?.shape; const fr = (call ? call.r ?? 0 : this.host.g.towerRadius(this.id)) * S; this.foot.scale.setScalar(Math.max(0.6, fr)); (this.foot.material as THREE.MeshBasicMaterial).color.set(this.ok ? 0x7dff9a : 0xff6a5a);
    // range ring, draped over the ground
    const rng = call ? (call.r ?? (call.shape ? 99 : 0)) * S : (towerById(this.id).tiers[0].combat?.range ?? 0) * S;
    this.ring.visible = rng > 0.5; if (this.ring.visible) { if (call?.shape) this.outline(call.shape(at)); else this.drape(this.ringPos, RING_N, at, rng / S, 0.12); this.ringMat.color.set(this.ok ? 0x9dffb2 : 0xffa090); this.ring.geometry.attributes.position.needsUpdate = true; }
    // HUD
    this.tip.hidden = false; this.tip.className = 'ps-build-tip ' + (this.ok ? 'ok' : 'no');
    const it = this.list[this.sel], tip = this.ok ? `<b>${esc(this.name(it))}</b> · ${this.priceOf(it, chk.cost)} — ${this.host.touch ? `tap <b>${this.verb}</b> · 🛠 to close` : '<kbd>Click</kbd><kbd class="pad">RT</kbd> ' + this.verb.toLowerCase() + ' · <kbd>Right-click</kbd><kbd class="pad">Ⓑ</kbd> cancel'}` : `⛔ ${esc(chk.why)}${it.call ? '' : this.spots.length && /ground|water|path|wall|structure|building|HQ/.test(chk.why) ? ' — build on the <b>green markers</b>' : !this.spots.length && /ground|water|path/.test(chk.why) ? ' — no buildable ground near you, move on' : ''}`;
    if (this.tip.innerHTML !== tip) this.tip.innerHTML = tip;
    const sig = `${this.sel}|${p.points}|${p.towers}|${this.ov.state?.() ?? ''}`;
    if (sig !== this.sig) {
      this.sig = sig;
      // t196: the cards are built once and updated in place, so earning points mid-swipe does not cut the swipe off
      if (!this.bar.querySelector('.row')) this.bar.innerHTML = `<div class="hd"></div><div class="row">${this.list.map((s, i) =>
        `<button data-i="${i}"><i>${keyLabel(i)}</i>${s.call?.glyph ? `<span class="gl">${s.call.glyph}</span>` : `<img src="${assetUrl(s.icon)}" alt="">`}<b>${esc(this.name(s))}</b><small>${esc(s.label)}</small><em></em></button>`).join('')}</div>`;
      const hd = this.bar.querySelector<HTMLElement>('.hd')!, money = `${(this.ov.maxTowers ?? OV_MAX_TOWERS) < Infinity ? `${p.towers}/${this.ov.maxTowers ?? OV_MAX_TOWERS} towers · ` : ''}${this.ov.cur ? this.money(p.points) : `${p.points.toLocaleString()} ★`}`, head = `🛠 Build <small><span class="mo"></span> · ${this.host.touch ? (this.ov.tabs ? '' : 'swipe for more, tap to pick') : `<kbd>1-9 0</kbd>${this.list.length > 10 ? `<kbd>⇧${this.list.length >= 20 ? '1-9 0' : `1-${this.list.length - 10}`}</kbd>` : ''}/<kbd>wheel</kbd><kbd class="pad">LB RB</kbd> ${this.list.length > 20 ? 'all' : 'pick'}${this.ov.tabs ? ' · <kbd>Tab</kbd><kbd class="pad">◀ ▶</kbd> tab' : ''}`}</small>${(this.ov.tabs ?? []).map((t, i) => `<span class="ps-ft${i === this.ov.tab ? ' on' : ''}" data-t="${i}" style="--fc:${t.color}">${t.icon}<s> ${esc(t.label)}</s></span>`).join('')}${it.call?.up ? `<span class="ps-ft up${it.call.up.poor ? ' poor' : ''}" data-up="1">${this.host.touch ? '' : '<kbd>U</kbd><kbd class="pad">Ⓨ</kbd> '}⬆ ${esc(it.call.up.text)}</span>` : ''}`;
      if (hd.dataset.h !== head) { hd.innerHTML = head; hd.dataset.h = head; } hd.querySelector('.mo')!.textContent = money; // the tabs stay put while credits and cooldowns tick
      this.bar.querySelectorAll<HTMLElement>('.row button').forEach((b, i) => {
        const c = this.ov.shopCost(this.list[i]); b.classList.toggle('on', i === this.sel); b.classList.toggle('poor', !this.affordable(i)); b.querySelector('em')!.textContent = this.priceOf(this.list[i], c); if (this.list[i].call) b.querySelector('small')!.textContent = this.list[i].label;
      });
      // bring a newly picked tower into view
      const row = this.bar.querySelector<HTMLElement>('.row')!, on = row.querySelector<HTMLElement>('button.on');
      if (on && this.shown !== this.sel) { const l = on.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft, w = on.offsetWidth; if (l < row.scrollLeft) row.scrollLeft = l - 4; else if (l + w > row.scrollLeft + row.clientWidth) row.scrollLeft = l + w - row.clientWidth + 4; }
      this.shown = this.sel;
    }
  }
  /** Re-sample the buildable spots around you when you move, pick another tower or a tower goes up (and every 2 s). */
  private refreshSpots(p: NonNullable<BuildOv['me']>, dt: number) {
    const { S, h, g } = this.host, u = p.unit!, step = SPOT_M / S, id = this.id;
    if (this.list[this.sel].call) { this.spots = []; this.spotMesh.visible = false; this.spotKey = ''; return; }
    const key = `${id}|${Math.round(u.x / (3 / S))}|${Math.round(u.y / (3 / S))}|${g.towers.length}|${p.points >= this.ov.shopCost(this.list[this.sel]) ? 1 : 0}`;
    this.spotT -= dt; if (key === this.spotKey && this.spotT > 0) return;
    this.spotKey = key; this.spotT = 2; const t0 = performance.now();
    const R = Math.min(SPOT_R / S, this.range), grid = g.gridKind(id), out: Vec[] = [];
    const ox = Math.round(u.x / step) * step, oy = Math.round(u.y / step) * step; // world-anchored lattice: markers don't swim as you walk
    for (let y = oy - R; y <= oy + R && out.length < SPOT_MAX; y += step) for (let x = ox - R; x <= ox + R && out.length < SPOT_MAX; x += step) {
      const dx = x - u.x, dy = y - u.y; if (dx * dx + dy * dy > R * R || dx * dx + dy * dy < (MIN_M / S) ** 2) continue;
      if (this.ov.spotOk ? this.ov.spotOk(id, x, y) : grid ? g.placementSpot(id, { x, y }) : !g.spotWhy(id, Math.round(x), Math.round(y))) out.push({ x, y });
    }
    this.spots = out; this.spotMesh.count = out.length;
    out.forEach((q, i) => { this.m4.makeTranslation(q.x * S, h(q.x, q.y) + 0.05, q.y * S); this.spotMesh.setMatrixAt(i, this.m4); });
    this.spotMesh.instanceMatrix.needsUpdate = true; this.spotMesh.visible = out.length > 0;
    this.spotMs = performance.now() - t0;
  }
  /** Build at the ghost. Returns the refusal ('' = sent). Stays in build mode with Shift held (or after a refusal). */
  confirm(keep = false): string {
    if (!this.active || !this.at) return 'not building';
    const p = this.ov.me; if (!p) return 'no player';
    const chk = this.ov.placeCheck(p, this.id, this.at);
    const why = chk.why || (this.ov.actLocal?.('place', { id: this.id, x: Math.round(this.at.x), y: Math.round(this.at.y) }) ?? 'no match');
    const g = this.host.g;
    if (why) { this.refused++; g.toast(why, '#ff8a7a'); g.sfx('error'); this.flash('no'); return why; }
    this.placed++; if (!this.list[this.sel].call) g.toast(`${towerById(this.id).name} built`, '#9ff7b0'); this.flash('ok'); this.sig = '';
    if (!keep) this.toggle(false);
    return '';
  }
  private flash(k: string) { this.bar.classList.remove('flash-ok', 'flash-no'); void this.bar.offsetWidth; this.bar.classList.add('flash-' + k); }
  private ensureModel() {
    if (this.modelId === this.id) return;
    if (this.model) this.ghost.remove(this.model);
    this.modelId = this.id; this.model = this.list[this.sel].call ? arrow() : this.host.model(this.id);
    this.model.traverse((m) => { m.castShadow = false; m.receiveShadow = false; m.renderOrder = 3; });
    this.ghost.add(this.model); this.ghost.rotation.y = 0;
  }
  /** a closed polygon (map px) spread over the ring's vertices, laid on the ground */
  private outline(P: Vec[]) {
    const { S, h } = this.host, per = RING_N / P.length;
    for (let i = 0; i < RING_N; i++) { const k = Math.floor(i / per), t = (i - k * per) / per, a = P[k], b = P[(k + 1) % P.length], x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; this.ringPos[i * 3] = x * S; this.ringPos[i * 3 + 1] = h(x, y) + 0.14; this.ringPos[i * 3 + 2] = y * S; }
  }
  /** ring of radius r map px around c, lifted `lift` m over the ground at each vertex */
  private drape(buf: Float32Array, n: number, c: Vec, r: number, lift: number) {
    const { S, h } = this.host;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r; buf[i * 3] = x * S; buf[i * 3 + 1] = h(x, y) + lift; buf[i * 3 + 2] = y * S; }
  }
  dispose() {
    for (const o of [this.ghost, this.ring, this.spotMesh]) this.host.scene.remove(o);
    this.spotMesh.geometry.dispose(); this.spotMat.dispose();
    this.ring.geometry.dispose(); this.foot.geometry.dispose();
    for (const m of [this.okMat, this.badMat, this.ringMat, this.foot.material as THREE.Material]) m.dispose();
    this.bar.remove(); this.tip.remove();
  }
}
/** The marker over a spot you call something down on: a big arrow pointing at the ground. */
function arrow() {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial();
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 4).rotateX(Math.PI).translate(0, 1.5, 0), m), new THREE.Mesh(new THREE.BoxGeometry(0.28, 1, 0.28).translate(0, 2.4, 0), m)); return g;
}
/** Number key of the i-th card: 1-9, 0, ⇧1-⇧9, ⇧0; later cards have none (wheel / LB RB / a tap reach them). */
const keyLabel = (i: number) => i >= 20 ? '' : `${i >= 10 ? '⇧' : ''}${(i + 1) % 10}`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

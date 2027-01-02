// =============================================================================
// t271 NIGHT LIGHTS: lamp posts by the base, the promenade's lanterns, lanterns in El Morro's arcade and lamps under the park shelters.
// None of them is a real light (each one of those costs every pixel of every material, by day too). What a lamp lights is drawn a second
// time over itself with a shader that MULTIPLIES the picture already there: stone stays stone, only brighter and warmer. On top: a cone
// of lit haze under the lamp (volumetric look), a glare that faces you (bloom picks it up) and glowing glass.
// Everything follows the match clock: nothing is drawn by day, and it comes on when it gets dark, whichever hour the match began at.
// =============================================================================
import * as THREE from 'three';

export const GLOW = {
  color: 0xffb060, /** how many times brighter right under the lamp */ gain: 15, /** same, without HDR buffers (plain additive) */ plain: 0.3,
  reach: 7.5, post: 2.6, cone: 0.11, halo: 1.5, on: [0.3, 0.62] as const,
};
export interface GlowLamp {
  /** the flame, metres */ p: THREE.Vector3;
  /** post = a wooden lamp post is built under it; hang = a lantern on a chain; stand = one on a short foot, 0.36 m over what it stands on; none = something else already carries it */ body: 'post' | 'hang' | 'stand' | 'none';
  /** surfaces it lights, in world space (the ground around it is added by itself when left out) */ surf?: THREE.BufferGeometry[];
  /* `fade` attribute: 0..1 per vertex; userData.pull: also light what stands up to that many metres in front of it */
  /** candles and oil flicker, electric lamps don't */ flame?: boolean; /** a cone of lit haze below it */ cone?: boolean; yaw?: number; power?: number;
  /** false = what it hung from is gone */ alive?: () => boolean;
}
/** How strongly a lamp lights a place `d2` m² away whose face is turned `c` (0..1) to it: what the shader works out. */
const fall = (d2: number, c: number) => { const d = Math.sqrt(d2), t = Math.min(1, Math.max(0, (d - GLOW.reach * 0.35) / (GLOW.reach * 0.65))); return (0.18 + 0.82 * c) * (1 - t * t * (3 - 2 * t)) / (1 + 0.22 * d2) * 2; };
/** t292: a layer of lamplight multiplies the picture, so where the layers of several lamps (or two of one lamp) lie over each other they multiplied each other too: 18 deep at the gate
 *  of El Morro, a white hole with a red glare over half the picture. Each layer now knows how much light lies under it already and adds its own share to that: together they are the sum. */
class Under {
  private cells = new Map<number, number[]>();
  private key(x: number, y: number, z: number, nx: number, ny: number, nz: number) { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), s = ay >= ax && ay >= az ? 0 : ax >= az ? 1 : 2; return (((Math.floor(x / 0.6) & 0x3fff) * 0x4000 + (Math.floor(z / 0.6) & 0x3fff)) * 0x100 + (Math.floor(y / 0.6 + 0.25) & 0xff)) * 4 + s; }
  /** the light of the layers put down before, at a place */
  at(x: number, y: number, z: number, nx: number, ny: number, nz: number, L: readonly GlowLamp[]) {
    let sum = 0; for (const i of this.cells.get(this.key(x, y, z, nx, ny, nz)) ?? []) { const l = L[i], dx = x - l.p.x, dy = y - l.p.y, dz = z - l.p.z, d2 = dx * dx + dy * dy + dz * dz; sum += fall(d2, Math.abs(nx * dx + ny * dy + nz * dz) / Math.max(0.01, Math.sqrt(d2))) * (l.power ?? 1) * (l.flame ? 0.86 : 1); } return sum;
  }
  /** lamp `i` has put a layer on these triangles */
  put(i: number, pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, nor: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, index: THREE.BufferAttribute | null) {
    const seen = new Set<number>(), n = index ? index.count : pos.count, v = (k: number) => (index ? index.getX(k) : k);
    for (let t = 0; t + 2 < n; t += 3) { const a = v(t), b = v(t + 1), c = v(t + 2), ax = pos.getX(a), ay = pos.getY(a), az = pos.getZ(a), ux = pos.getX(b) - ax, uy = pos.getY(b) - ay, uz = pos.getZ(b) - az, wx = pos.getX(c) - ax, wy = pos.getY(c) - ay, wz = pos.getZ(c) - az, nx = nor.getX(a), ny = nor.getY(a), nz = nor.getZ(a), m = Math.min(40, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(wx, wy, wz), 0.01) / 0.45));
      for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) seen.add(this.key(ax + (ux * p + wx * q) / m, ay + (uy * p + wy * q) / m, az + (uz * p + wz * q) / m, nx, ny, nz)); }
    for (const k of seen) { const c = this.cells.get(k); if (c) c.push(i); else this.cells.set(k, [i]); }
  }
}
const FLICKER = 'float gFl( float ph ) { return ph < 0. ? 1. : .86 + .09 * sin( uT * 9. + ph ) + .06 * sin( uT * 23. + ph * 2.7 ); }';

export class NightGlow {
  readonly group = new THREE.Group(); readonly lamps: GlowLamp[] = [];
  private u = { uK: { value: 0 }, uT: { value: 0 }, uCol: { value: new THREE.Color(GLOW.color) }, uGain: { value: 1 } };
  private glass = new THREE.MeshStandardMaterial({ color: 0xf3dfb4, emissive: 0xffa94f, emissiveIntensity: 0, roughness: 0.3 });
  private wood = new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 0.9 }); private iron = new THREE.MeshStandardMaterial({ color: 0x191a1c, roughness: 0.5, metalness: 0.6 });
  private light: THREE.Group | null = null; private dirty = false; private look = 0; private gone = new Set<GlowLamp>(); private others: { m: THREE.MeshStandardMaterial; o: number }[] = []; private follow: { o: THREE.Object3D; f: (dt: number, k: number) => void }[] = [];
  private mats: THREE.ShaderMaterial[];
  constructor(private h: (x: number, z: number) => number, private hdr: boolean, private soft = 1) {
    this.group.name = 'night-glow'; this.u.uGain.value = hdr ? GLOW.gain : GLOW.plain;
    const base = { transparent: true, depthWrite: false, uniforms: this.u, side: THREE.DoubleSide };
    const lit = new THREE.ShaderMaterial({
      ...base, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: hdr ? THREE.DstColorFactor : THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 aRel; attribute vec3 aPow; uniform float uT; varying vec4 vR; varying vec3 vN; varying float vF, vU; ${FLICKER}
        void main() { vR = aRel; vN = normal; vec4 p = viewMatrix * vec4( position, 1. ); float d = length( p.xyz ), far = 1. - smoothstep( 90., 170., d ); vF = gFl( aRel.w ) * aPow.x * far; vU = aPow.z * far; p.xyz *= 1. - min( aPow.y, d * .02 * max( 1., aPow.y * 5. ) ) / d; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float uK, uGain; uniform vec3 uCol; varying vec4 vR; varying vec3 vN; varying float vF, vU;
        void main() { float d2 = dot( vR.xyz, vR.xyz ), d = sqrt( d2 ), w = 1. - smoothstep( ${(GLOW.reach * 0.35).toFixed(2)}, ${GLOW.reach.toFixed(2)}, d ); float a = ( .18 + .82 * abs( dot( normalize( vN ), vR.xyz / max( d, .01 ) ) ) ) * w / ( 1. + .22 * d2 );
          vec3 c = uCol * uK * uGain; gl_FragColor = vec4( c * a * 2. * vF${hdr ? ' / ( 1. + c * max( vU, 0. ) )' : ''}, 1. ); }`,
    });
    const cone = new THREE.ShaderMaterial({
      ...base, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aPh; uniform float uT; varying float vL, vF; varying vec3 vN, vV; ${FLICKER}
        void main() { vL = -position.y; vec4 p = viewMatrix * instanceMatrix * vec4( position, 1. ); vN = mat3( viewMatrix ) * normalize( mat3( instanceMatrix ) * normal ); vV = -p.xyz; float d = length( p.xyz ); vF = gFl( aPh ) * smoothstep( .8, 3.5, d ) * ( 1. - smoothstep( 70., 130., d ) ); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float uK; uniform vec3 uCol; varying float vL, vF; varying vec3 vN, vV;
        void main() { float rim = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 2. ); gl_FragColor = vec4( uCol * ${GLOW.cone} * rim * pow( 1. - vL, 1.4 ) * vF * uK, 1. );
#include <colorspace_fragment>
}`,
    });
    const halo = new THREE.ShaderMaterial({
      ...base, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aPh; uniform float uT; varying vec2 vP; varying float vF; ${FLICKER}
        void main() { vP = position.xy * 2.; vec4 p = viewMatrix * instanceMatrix * vec4( 0., 0., 0., 1. ); float d = length( p.xyz ); vF = gFl( aPh ) * ( 1. - .75 * smoothstep( 150., 600., d ) ); p.xyz *= 1. - .22 / max( d, .5 ); p.xy += position.xy * ( 1. + clamp( d / 70., 0., 2.2 ) ) * ${GLOW.halo}; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float uK; uniform vec3 uCol; varying vec2 vP; varying float vF;
        void main() { float r = length( vP ); if ( r > 1. ) discard; float g = pow( 1. - r, 3. ) * .42 + smoothstep( .15, .03, r ) * 1.7; gl_FragColor = vec4( mix( uCol, vec3( 1., .86, .62 ), smoothstep( .2, .0, r ) ) * g * vF * uK, 1. );
#include <colorspace_fragment>
}`,
    });
    this.mats = [lit, cone, halo];
  }
  add(...l: GlowLamp[]) { this.lamps.push(...l); this.dirty = true; }
  /** Glass of lamps somebody else built: lit with the rest. */
  glassOf(m: THREE.MeshStandardMaterial) { m.emissive.set(0xffb45c); m.emissiveIntensity = 0; this.others.push({ m, o: m.opacity }); }
  /** Something of its own that comes out at night (the lighthouse's beam). */
  also(o: THREE.Object3D, f: (dt: number, k: number) => void) { o.visible = false; this.group.add(o); this.follow.push({ o, f }); }

  /** The ground round a lamp: a small grid that follows it. Where it steps up or down (a wall, a ledge) the light stops. */
  private ground(p: THREE.Vector3): THREE.BufferGeometry {
    const R = GLOW.reach * 0.92, n = 15, g = new THREE.PlaneGeometry(R * 2, R * 2, n, n).rotateX(-Math.PI / 2), a = g.attributes.position as THREE.BufferAttribute, y0 = this.h(p.x, p.z), ok: boolean[] = [];
    for (let i = 0; i < a.count; i++) { const x = p.x + a.getX(i), z = p.z + a.getZ(i), y = this.h(x, z); ok.push(Math.abs(y - y0) < 0.35 + 0.35 * Math.hypot(x - p.x, z - p.z)); a.setXYZ(i, x, y + 0.03, z); }
    const ix = [...(g.index!.array as Uint16Array)], keep: number[] = []; for (let i = 0; i < ix.length; i += 3) if (ok[ix[i]] && ok[ix[i + 1]] && ok[ix[i + 2]]) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    g.setIndex(keep); g.computeVertexNormals(); return g;
  }
  private build() {
    this.dirty = false; this.drop(); const L = this.lamps.filter((l) => !this.gone.has(l)), G = (this.light = new THREE.Group()); this.group.add(G); if (!L.length) return;
    const ph = (l: GlowLamp, i: number) => (l.flame ? i * 2.39 : -1);
    { // everything they light, in one draw
      const P: number[] = [], N: number[] = [], R: number[] = [], W: number[] = [], I: number[] = [];
      const under = new Under(); L.forEach((l, i) => { for (const g of l.surf ?? [this.ground(l.p)]) {
        const a = g.attributes.position, n = g.attributes.normal, F = g.attributes.fade, pull = (g.userData.pull as number) ?? 0.2, o = P.length / 3;
        for (let k = 0; k < a.count; k++) { const x = a.getX(k), y = a.getY(k), z = a.getZ(k); P.push(x, y, z); N.push(n.getX(k), n.getY(k), n.getZ(k)); R.push(x - l.p.x, y - l.p.y, z - l.p.z, ph(l, i)); W.push((l.power ?? 1) * (F ? F.getX(k) : 1), pull, this.hdr ? under.at(x, y, z, n.getX(k), n.getY(k), n.getZ(k), L) : 0); }
        if (this.hdr) under.put(i, a, n, g.index);
        if (g.index) for (let k = 0; k < g.index.count; k++) I.push(o + g.index.getX(k)); else for (let k = 0; k < a.count; k++) I.push(o + k);
        if (!l.surf) g.dispose();
      } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aRel', new THREE.Float32BufferAttribute(R, 4)); g.setAttribute('aPow', new THREE.Float32BufferAttribute(W, 3)); g.setIndex(I);
      const m = new THREE.Mesh(g, this.mats[0]); m.name = 'glow-lit'; m.renderOrder = 5; m.frustumCulled = false; G.add(m);
    }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, of: GlowLamp[], at: (l: GlowLamp) => THREE.Matrix4, name: string) => {
      if (!of.length) return null; const o = new THREE.InstancedMesh(g, m, of.length); of.forEach((l, i) => o.setMatrixAt(i, at(l))); o.name = name; o.computeBoundingSphere(); G.add(o); return o;
    };
    const fx = (g: THREE.BufferGeometry, m: THREE.Material, of: GlowLamp[], at: (l: GlowLamp) => THREE.Matrix4, name: string) => { g.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(of.map((l) => ph(l, L.indexOf(l)))), 1)); const o = inst(g, m, of, at, name); if (o) { o.renderOrder = 6; o.frustumCulled = false; } };
    fx(new THREE.PlaneGeometry(1, 1), this.mats[2], L, (l) => M.makeTranslation(l.p), 'glow-halo');
    fx(new THREE.CylinderGeometry(0.05, 1, 1, 18, 1, true).translate(0, -0.5, 0), this.mats[1], L.filter((l) => l.cone), (l) => { const y = Math.max(0.5, l.p.y - this.h(l.p.x, l.p.z)); return M.compose(l.p, q.identity(), one.clone().set(y * 0.8, y, y * 0.8)); }, 'glow-cone');
    // the lamps themselves: seen by day too
    const at = (l: GlowLamp) => M.compose(l.p, q.setFromAxisAngle(up, l.yaw ?? 0), one), post = L.filter((l) => l.body === 'post'), hang = L.filter((l) => l.body === 'hang'), stand = L.filter((l) => l.body === 'stand'), T = GLOW.post;
    const solid = (g: THREE.BufferGeometry, m: THREE.Material, of: GlowLamp[], name = 'lamp-posts') => { const o = inst(g, m, of, at, name); if (o) o.castShadow = o.receiveShadow = true; };
    // (the flame is at 0,0,0; the post stands 0.4 m behind it)
    solid(new THREE.CylinderGeometry(0.045, 0.065, T + 0.25, 8).translate(0, -T / 2 + 0.12, -0.4), this.wood, post); solid(new THREE.BoxGeometry(0.05, 0.05, 0.52).translate(0, 0.2, -0.2), this.wood, post);
    for (const of of [post, hang, stand]) { solid(new THREE.ConeGeometry(0.17, 0.12, 6).translate(0, 0.17, 0), this.iron, of); solid(new THREE.CylinderGeometry(0.12, 0.09, 0.03, 6).translate(0, -0.14, 0), this.iron, of); inst(new THREE.CylinderGeometry(0.105, 0.085, 0.24, 6), this.glass, of, at, 'lamps'); }
    solid(new THREE.CylinderGeometry(0.009, 0.009, 0.4, 4).translate(0, 0.42, 0), this.iron, hang);
    solid(new THREE.CylinderGeometry(0.03, 0.09, 0.24, 8).translate(0, -0.26, 0), this.iron, stand);
  }
  private drop() { if (!this.light) return; for (const o of this.light.children as THREE.Mesh[]) { o.geometry.dispose(); (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose(); } this.light.removeFromParent(); this.light = null; }
  /** `n`: 0 = day, 1 = night. */
  update(dt: number, n: number) {
    this.look -= dt; if (this.look <= 0) { this.look = 0.5; for (const l of this.lamps) if (l.alive && !this.gone.has(l) && !l.alive()) { this.gone.add(l); this.dirty = true; } }
    if (this.dirty) this.build();
    const k = THREE.MathUtils.smoothstep(n, GLOW.on[0], GLOW.on[1]) * this.soft; this.u.uK.value = k; this.u.uT.value = (this.u.uT.value + dt) % 1000;
    this.glass.emissiveIntensity = k * 2.6; for (const g of this.others) { g.m.emissiveIntensity = k * 2.4; g.m.opacity = g.o + (1 - g.o) * k; }
    if (this.light) for (const o of this.light.children) if (o.name.startsWith('glow-')) o.visible = k > 0.005;
    for (const f of this.follow) { f.o.visible = k > 0.005; if (f.o.visible) f.f(dt, k); }
  }
  private near: GlowLamp[] = [];
  /** The `n` lamps nearest to the eye that hang within 120 m, and how brightly they burn. */
  around(eye: THREE.Vector3, n: number): { k: number; l: { p: THREE.Vector3; power: number }[] } {
    const k = this.u.uK.value; if (k < 0.01) return { k: 0, l: [] }; const d = (l: GlowLamp) => l.p.distanceToSquared(eye);
    this.near = this.lamps.filter((l) => !this.gone.has(l) && d(l) < 14400).sort((a, b) => d(a) - d(b)).slice(0, n); const last = this.near.length === n ? Math.sqrt(d(this.near[n - 1])) : 120;
    return { k, l: this.near.map((l) => ({ p: l.p, power: (l.power ?? 1) * THREE.MathUtils.clamp((last - Math.sqrt(d(l))) / (last * 0.2), 0, 1) })) }; // (the furthest fades, so none pops in)
  }
  get stats() { return { lamps: this.lamps.length - this.gone.size, k: +this.u.uK.value.toFixed(2), draws: this.light?.children.filter((o) => o.visible).length ?? 0 }; }
  dispose() { this.drop(); for (const m of this.mats) m.dispose(); for (const m of [this.glass, this.wood, this.iron]) m.dispose(); this.group.removeFromParent(); }
}

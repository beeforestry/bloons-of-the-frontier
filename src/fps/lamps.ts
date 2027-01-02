// =============================================================================
// t216 FLASHLIGHTS AT NIGHT: every player (and every AI squadmate) carries one on the gun.
// Yours is a real spot light that lags a little behind the gun and eases off on a wall in your face. The others' show as a soft
// cone of light with a glowing lens (all in two draws), and the nearest ones really light the ground too.
// Everything is code: no assets. Only made when it is night, before the first shader compile, and dimmed to 0 when off
// (switching a light's `visible` would recompile every material in the middle of a fight).
// =============================================================================
import * as THREE from 'three';
import { gather } from './gather';

export const LAMP = {
  color: 0xf1f5ff, /** candela */ power: 40, reach: 75, half: 0.46, soft: 1, decay: 0.5,
  /** Hive Rounds' fog is darker: less is enough */ fogK: 0.75,
  mate: { power: 30, reach: 38 }, /** a tower's searchlight */ tower: 0.4, cone: { len: 12, r: 2.8, a: 0.05 }, max: 12,
};
/** One lamp carried by somebody else: metres, `yaw` as in the 2D map (0 = +x). */
export interface MateLamp { /** whose */ id: number; x: number; y: number; z: number; yaw: number; big: boolean }

export class Lamps {
  /** Remembered while the page is open: whoever plays in the dark on purpose keeps it off in the next fight too. */
  static on = true;
  private spot = new THREE.SpotLight(LAMP.color, 0, LAMP.reach, LAMP.half, LAMP.soft, LAMP.decay);
  private aim = new THREE.Vector3(0, 0, -1); private k = 0; private near = 1; private glass: THREE.MeshBasicMaterial;
  private mates: THREE.SpotLight[] = []; /** t296: who carries each real light, and how far it is up */ private held: { id: number; k: number }[] = []; private cone: THREE.InstancedMesh; private lens: THREE.InstancedMesh; private D = new THREE.Object3D(); private v = new THREE.Vector3(); private q = new THREE.Quaternion();
  /** test hook */ stats = { on: false, power: 0, mates: 0, lit: 0 };
  constructor(private scene: THREE.Scene, private camera: THREE.Camera, lights: number, private fog: boolean) {
    this.spot.name = 'flashlight'; this.spot.position.set(0.14, -0.12, -0.15); this.spot.target.position.set(0, 0, -10); camera.add(this.spot, this.spot.target);
    for (let i = 0; i < lights; i++) { const s = new THREE.SpotLight(LAMP.color, 0, LAMP.mate.reach, LAMP.half * 1.05, LAMP.soft, LAMP.decay); s.name = 'mate-lamp'; this.mates.push(s); scene.add(s, s.target); }
    this.glass = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    // the cone: brightest at the lens, gone at the far end and along its rim (additive: black = nothing)
    const C = LAMP.cone, g = new THREE.CylinderGeometry(C.r, 0.05, C.len, 20, 6, true).translate(0, C.len / 2, 0).rotateZ(-Math.PI / 2);
    const cm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color(LAMP.color) }, uA: { value: C.a } },
      vertexShader: `varying float vL, vH; varying vec3 vN, vV; void main() { vH = ( instanceMatrix * vec4( position, 0. ) ).y + 1.3; vL = clamp( position.x / ${C.len.toFixed(1)}, 0., 1. ); vec4 p = viewMatrix * modelMatrix * instanceMatrix * vec4( position, 1. ); vN = normalize( mat3( viewMatrix ) * mat3( instanceMatrix ) * normal ); vV = -p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform vec3 uCol; uniform float uA; varying float vL, vH; varying vec3 vN, vV; void main() { float rim = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.8 ); gl_FragColor = vec4( uCol * uA * rim * pow( 1. - vL, 1.4 ) * smoothstep( 1., 7., length( vV ) ) * smoothstep( 0., 1.5, vH ) * smoothstep( 0., .02, vL ), 1. );
#include <colorspace_fragment>
}`,
    });
    this.cone = new THREE.InstancedMesh(g, cm, LAMP.max);
    // the lens: a disc of glare that always faces you, strong when the lamp points at you and faint from behind
    const lm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uCol: { value: new THREE.Color(LAMP.color) } },
      vertexShader: `varying vec2 vP; varying float vK; void main() { vP = position.xy * 2.; vec3 f = normalize( mat3( instanceMatrix ) * vec3( 1., 0., 0. ) ); vec4 w = modelMatrix * instanceMatrix * vec4( 0., 0., 0., 1. ); vec3 to = cameraPosition - w.xyz; float d = length( to ), c = dot( f, to / d );
        vK = .1 + .9 * pow( max( 0., c ), 3. ); vec4 p = viewMatrix * w; p.xyz += normalize( -p.xyz ) * .12; p.xy += position.xy * ( .28 + 1.5 * vK * clamp( d / 14., .4, 2.4 ) ) * step( -.35, c ); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform vec3 uCol; varying vec2 vP; varying float vK; void main() { float r = length( vP ); if ( r > 1. ) discard; float g = pow( 1. - r, 3. ) * 1.4 + smoothstep( .16, .05, r ) * 1.6; gl_FragColor = vec4( uCol * g * vK, 1. );
#include <colorspace_fragment>
}`,
    });
    this.lens = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), lm, LAMP.max);
    for (const m of [this.cone, this.lens]) { m.count = 0; m.frustumCulled = false; m.renderOrder = 6; m.name = 'mate-lamps'; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
  }
  /** Clamp the torch itself beside the barrel of the gun in your hands (`muzzle` in the model's own space), or exactly `at` a point of it. */
  mount(gun: THREE.Object3D, muzzle: THREE.Vector3, at?: readonly [number, number, number]) {
    const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.55, metalness: 0.4 }), rim = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.4, metalness: 0.6 });
    const cyl = (a: number, b: number, l: number, z: number, m: THREE.Material) => { const x = new THREE.Mesh(new THREE.CylinderGeometry(a, b, l, 14).rotateX(-Math.PI / 2), m); x.position.z = z; g.add(x); return x; };
    cyl(0.0125, 0.0125, 0.075, 0, dark); cyl(0.019, 0.014, 0.03, -0.05, rim); cyl(0.0135, 0.0125, 0.012, 0.042, rim);
    cyl(0.0196, 0.0196, 0.0035, -0.058, this.glass);
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.0165, 16).rotateY(Math.PI), this.glass); eye.position.z = -0.0655; g.add(eye);
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, 0.022), dark); clamp.position.set(0.014, -0.012, 0); g.add(clamp);
    g.name = 'gun-torch'; gather(g); if (at) g.position.set(...at); else g.position.set(muzzle.x - 0.03, muzzle.y + 0.026, muzzle.z + 0.17); gun.add(g);
  }
  toggle() { return (Lamps.on = !Lamps.on); }
  /** `mine`: how strong your lamp is (1 = on your gun or your vehicle, less on a tower, 0 for a monster or somebody watching); `ahead`: metres to what the crosshair is on. */
  update(dt: number, mine: number, ahead: number, mates: MateLamp[]) {
    const on = mine > 0 && Lamps.on; this.k += ((on ? mine : 0) - this.k) * Math.min(1, dt * 22); if (this.k < 0.004) this.k = 0;
    this.near += (Math.min(1, 0.22 + 0.78 * Math.max(0, Math.min(1, (ahead - 0.6) / 7))) - this.near) * Math.min(1, dt * 7);
    this.spot.intensity = LAMP.power * (this.fog ? LAMP.fogK : 1) * this.k * this.near; this.glass.color.setScalar(on ? 1 : 0.12);
    // the beam trails the view a little, like something held in the hands
    const f = this.v.set(0, 0, -1).applyQuaternion(this.camera.quaternion); if (this.aim.dot(f) < 0.7) this.aim.copy(f); else this.aim.lerp(f, Math.min(1, dt * 16)).normalize();
    this.spot.target.position.copy(this.aim).applyQuaternion(this.q.copy(this.camera.quaternion).invert()).multiplyScalar(10);
    // everybody else's
    const c = this.camera.position, L = mates.map((m) => ({ m, d: (m.x - c.x) ** 2 + (m.y - c.y) ** 2 + (m.z - c.z) ** 2 })).filter((e) => e.d < 160 * 160).sort((a, b) => a.d - b.d).slice(0, LAMP.max), D = this.D;
    L.forEach(({ m }, i) => { D.position.set(m.x, m.y, m.z); D.rotation.set(0, -m.yaw, -0.05); D.scale.setScalar(m.big ? 1.5 : 1); D.updateMatrix(); this.cone.setMatrixAt(i, D.matrix); this.lens.setMatrixAt(i, D.matrix); });
    this.cone.count = this.lens.count = L.length; this.cone.instanceMatrix.needsUpdate = this.lens.instanceMatrix.needsUpdate = true;
    // There are fewer real lights than friends: the nearest have them. Whoever has one keeps it until somebody is clearly nearer, and a light goes out before it comes on
    // elsewhere (they used to go by rank, so two friends at the same distance made the light jump from one to the other and back)
    const N = this.mates.length, holds = (id: number) => this.held.some((h) => h.id === id), due = L.filter((e) => e.d < 55 * 55).map((e) => ({ e, w: e.d * (holds(e.m.id) ? 0.7 : 1) })).sort((a, b) => a.w - b.w).slice(0, N).map((q) => q.e), step = Math.min(1, dt * 9);
    let lit = 0; this.mates.forEach((s, i) => {
      const h = (this.held[i] ??= { id: -1, k: 0 }); let e = L.find((q) => q.m.id === h.id); const stay = !!e && due.includes(e); h.k += ((stay ? 1 : 0) - h.k) * step;
      if (!stay && (!e || h.k < 0.03)) { h.k = 0; e = due.find((q) => !holds(q.m.id)); h.id = e ? e.m.id : -1; }
      if (!e) { s.intensity = 0; return; }
      lit++; const m = e.m, cx = Math.cos(m.yaw), sz = Math.sin(m.yaw); s.position.set(m.x + cx * 0.3, m.y, m.z + sz * 0.3); s.target.position.set(m.x + cx * 10, m.y - 0.9, m.z + sz * 10); s.target.updateMatrixWorld();
      s.intensity = LAMP.mate.power * (this.fog ? LAMP.fogK : 1) * Math.max(0, 1 - Math.sqrt(e.d) / 60) * h.k;
    });
    this.stats.on = on; this.stats.power = this.spot.intensity; this.stats.mates = L.length; this.stats.lit = lit;
  }
  dispose() { for (const m of [this.cone, this.lens]) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } for (const s of [this.spot, ...this.mates]) { s.removeFromParent(); s.target.removeFromParent(); s.dispose(); } }
}

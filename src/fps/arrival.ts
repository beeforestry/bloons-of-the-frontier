import * as THREE from 'three';
import type { Effect } from '../game/Game';
import type { Arrival } from '../overrun/Rounds';

/** What an arrival in Last Signal looks like on the ground: the breach's ring and steam, the dust where a carrier's troops hit, and the
 *  wardens' bolts. The carrier itself flies in rift3d.ts, as in every other mode. */
export class ArrivalVisual {
  readonly root = new THREE.Group();
  private readonly halo: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly columns = new THREE.Group();
  private readonly marker = new THREE.Object3D();
  private readonly impacts = new THREE.InstancedMesh(new THREE.RingGeometry(.82, 1, 28).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({ color: 0xc79aff, transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide }), 3);
  private readonly pulsePositions = new THREE.BufferAttribute(new Float32Array(8 * 6), 3);
  private readonly pulses = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x66e2ff }));
  constructor() {
    this.root.name = 'breakwater-arrival';
    this.impacts.frustumCulled = false;
    this.root.add(this.impacts);
    const floor = new THREE.RingGeometry(2.55, 2.7, 48).rotateX(-Math.PI / 2);
    this.halo = new THREE.Mesh(floor, new THREE.MeshBasicMaterial({
      transparent: true, opacity: .72, color: 0xfcb664, depthWrite: false, side: THREE.DoubleSide,
    }));
    for (let i = 0; i < 5; i++) {
      const steam = new THREE.Mesh(new THREE.ConeGeometry(.23, 2, 6), new THREE.MeshBasicMaterial({
        color: 0xc5e27f, transparent: true, opacity: .19, depthWrite: false,
      }));
      steam.position.set(Math.cos(i * 2.4) * 1.3, 1, Math.sin(i * 2.4) * 1.3);
      this.columns.add(steam);
    }
    this.pulses.name = 'circuit-pulses';
    this.pulses.geometry.setAttribute('position', this.pulsePositions);
    this.pulses.frustumCulled = false;
    this.root.add(this.pulses, this.halo, this.columns);
  }

  sync(arrival: Arrival | null, effects: Effect[], scale: number, height: (x: number, y: number) => number) {
    const pulses = effects.filter(fx => fx.kind === 'beam' && fx.color === '#66e2ff' && fx.x2 !== undefined && fx.y2 !== undefined).slice(-8);
    this.root.visible = !!arrival || pulses.length > 0;
    this.halo.visible = this.columns.visible = false;
    this.impacts.visible = false;
    this.root.position.set(0, 0, 0);
    if (arrival) this.root.position.set(arrival.x * scale, height(arrival.x, arrival.y), arrival.y * scale);
    const { x: ox, y: oy, z: oz } = this.root.position;
    pulses.forEach((fx, i) => {
      this.pulsePositions.setXYZ(i * 2, fx.x * scale - ox, height(fx.x, fx.y) + 1.05 - oy, fx.y * scale - oz);
      this.pulsePositions.setXYZ(i * 2 + 1, fx.x2! * scale - ox, height(fx.x2!, fx.y2!) + 1.2 - oy, fx.y2! * scale - oz);
    });
    this.pulsePositions.needsUpdate = pulses.length > 0;
    this.pulses.geometry.setDrawRange(0, pulses.length * 2);
    if (!arrival) return;
    const { elapsed, unloadAt, size } = arrival;
    const isCarrier = arrival.kind === 'carrier';
    this.halo.visible = !isCarrier;
    this.halo.position.y = .14;
    this.halo.scale.setScalar(1 + .12 * Math.sin(elapsed * 7));
    this.halo.material.color.setHex(0xb2e086);
    this.halo.material.opacity = elapsed > unloadAt ? .28 : .66;
    this.columns.visible = !isCarrier;
    if (!isCarrier) {
      this.columns.scale.y = .38 + Math.min(1, elapsed / unloadAt) * .8;
      return;
    }
    const age = elapsed - unloadAt;
    if (age < 0 || age >= .66 || arrival.aborted) return;
    const sites = arrival.landingSites;
    const count = Math.min(3, sites?.length ?? size);
    this.impacts.count = count;
    this.impacts.visible = true;
    const impact = age / .66;
    this.impacts.material.opacity = .56 * (1 - impact) ** 2;
    for (let i = 0; i < count; i++) {
      const site = sites?.[i] ?? arrival;
      const x = (site.x - arrival.x) * scale, z = (site.y - arrival.y) * scale;
      const floor = height(site.x, site.y) - oy;
      this.marker.position.set(x, floor + .12, z);
      this.marker.scale.setScalar(.42 + 2.15 * impact);
      this.marker.updateMatrix();
      this.impacts.setMatrixAt(i, this.marker.matrix);
    }
    this.impacts.instanceMatrix.needsUpdate = true;
  }
}

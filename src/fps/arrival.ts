import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Effect } from '../game/Game';
import type { Arrival } from '../overrun/Rounds';

type Panel = [w: number, h: number, l: number, x: number, y: number, z: number, pitch?: number];

function panels(parts: Panel[], material: THREE.Material) {
  const pieces = parts.map(([w, h, l, x, y, z, pitch = 0]) =>
    new THREE.BoxGeometry(w, h, l).rotateZ(pitch).translate(x, y, z));
  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const hull = () => new THREE.MeshStandardMaterial({ color: 0x395461, metalness: .46, roughness: .52 });
const dark = () => new THREE.MeshStandardMaterial({ color: 0x192b32, metalness: .30, roughness: .63 });
const lamp = (color: number) => new THREE.MeshBasicMaterial({ color });

export function circuitUnit() {
  const root = new THREE.Group();
  root.name = 'circuit-unit';
  root.add(panels([[.64,.57,.75,0,.98,0],[.34,.29,.44,.29,1.37,0],[.42,.29,.12,-.12,.98,.41],
    [.43,.3,.12,-.12,.98,-.41]], hull()));
  root.add(panels([[.28,.48,.21,0,.46,-.27],[.28,.48,.21,0,.46,.27],
    [.42,.14,.26,.12,.12,-.27],[.42,.14,.26,.12,.12,.27],
    [.67,.14,.16,.28,.94,-.46]], dark()));
  const eye = panels([[.045,.079,.36,.474,1.41,0]], lamp(0x66deff));
  root.add(eye);
  root.userData.eye = eye.material;
  return root;
}

export class ArrivalVisual {
  readonly root = new THREE.Group();
  readonly ship = new THREE.Group();
  private readonly rift = new THREE.Mesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ color: 0xc28bff }));
  private readonly pods: THREE.InstancedMesh;
  private readonly halo: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly columns = new THREE.Group();
  private readonly marker = new THREE.Object3D();
  private readonly doors: THREE.Group[] = [];
  private readonly impacts = new THREE.InstancedMesh(new THREE.RingGeometry(.82, 1, 28).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({ color: 0xc79aff, transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide }), 3);
  private readonly pulsePositions = new THREE.BufferAttribute(new Float32Array(8 * 6), 3);
  private readonly pulses = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x66e2ff }));
  constructor() {
    this.root.name = 'breakwater-arrival';
    this.ship.name = 'circuit-carrier';
    // Each shard is cut from six points. Sweeping its tip aft makes the ship
    // read as a hooked crescent, including when silhouetted against the sky.
    const shards: THREE.BufferGeometry[] = [];
    function shard(x: number, y: number, z: number, length: number, height: number, width: number, sweep: number) {
      const g = new THREE.OctahedronGeometry(1);
      const vertices = g.getAttribute('position');
      for (let i = 0; i < vertices.count; i++) {
        const lateral = vertices.getZ(i);
        vertices.setXYZ(i, x + vertices.getX(i) * length - Math.abs(lateral) * sweep,
          y + vertices.getY(i) * height + Math.abs(lateral) * .38, z + lateral * width);
      }
      g.computeVertexNormals();
      shards.push(g);
    }
    shard(0, .15, 0, 6.4, 1.45, 2.05, 1.2);
    for (const side of [-1, 1]) {
      shard(-.7, .35, side * 2.15, 3.5, .85, 2.4, 2.2);
      shard(-3.1, .55, side * 4.15, 2.7, .57, 1.4, 1.9);
      shard(1.75, -.06, side * 1.23, 3.5, .61, .71, .8);
    }
    const armor = new THREE.Mesh(mergeGeometries(shards), new THREE.MeshStandardMaterial({
      color: 0x302939, metalness: .54, roughness: .36, flatShading: true
    }));
    for (const shardGeometry of shards) shardGeometry.dispose();
    armor.castShadow = armor.receiveShadow = true;
    this.ship.add(armor, this.rift);
    this.rift.position.set(.7, -.87, 0);
    this.ship.add(panels([[2.7,.09,.09,1.0,-.4,1.44],[2.7,.09,.09,1.0,-.4,-1.44],
      [1.5,.08,.10,-3.25,.25,4.47],[1.5,.08,.10,-3.25,.25,-4.47]], lamp(0xad68ff)));
    const doorMetal = dark();
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(-.35, -1.1, side * .82);
      hinge.add(panels([[2.8,.13,.82,0,0,-side * .41]], doorMetal));
      this.ship.add(hinge);
      this.doors.push(hinge);
    }
    this.impacts.frustumCulled = false;
    this.root.add(this.impacts);
    const floor = new THREE.RingGeometry(2.55, 2.7, 48).rotateX(-Math.PI / 2);
    this.halo = new THREE.Mesh(floor, new THREE.MeshBasicMaterial({
      transparent: true, opacity: .72, color: 0xfcb664, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.pods = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.34, .86, 3, 7), hull(), 3);
    this.pods.frustumCulled = false;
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
    this.root.add(this.pulses, this.halo, this.columns, this.ship, this.pods);
  }

  sync(arrival: Arrival | null, effects: Effect[], scale: number, height: (x: number, y: number) => number) {
    const pulses = effects.filter(fx => fx.kind === 'beam' && fx.color === '#66e2ff' && fx.x2 !== undefined && fx.y2 !== undefined).slice(-8);
    this.root.visible = !!arrival || pulses.length > 0;
    this.ship.visible = this.halo.visible = this.columns.visible = this.pods.visible = false;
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
    const { elapsed, unloadAt, endAt, size, angle } = arrival;
    const isCarrier = arrival.kind === 'carrier';
    const outboundAngle = angle + .56;
    this.halo.visible = true;
    this.halo.position.y = .14;
    this.halo.scale.setScalar(1 + .12 * Math.sin(elapsed * 7));
    this.halo.material.color.setHex(isCarrier ? 0xb984ff : 0xb2e086);
    this.halo.material.opacity = elapsed > unloadAt ? .28 : .66;
    this.ship.visible = isCarrier;
    this.pods.visible = false;
    this.columns.visible = !isCarrier;
    if (!isCarrier) {
      this.columns.scale.y = .38 + Math.min(1, elapsed / unloadAt) * .8;
      return;
    }
    const incoming = 1 - THREE.MathUtils.smoothstep(elapsed, 0, 2.3);
    const leaving = THREE.MathUtils.smoothstep(elapsed, unloadAt + .3, endAt);
    this.ship.position.set(Math.cos(angle) * incoming * 78 - Math.cos(outboundAngle) * leaving * 72,
      8 + incoming * 28 + leaving * 34,
      Math.sin(angle) * incoming * 78 - Math.sin(outboundAngle) * leaving * 72);
    this.ship.rotation.set(0, -angle + Math.PI - leaving * .56, -.11 * incoming + leaving * .22);
    const pulse = 1 + .11 * Math.sin(elapsed * 5);
    this.rift.scale.set(2.55 * pulse, .56 * pulse, .91 * pulse);
    const open = THREE.MathUtils.smoothstep(elapsed, unloadAt - 1.6, unloadAt - .83)
      * (1 - THREE.MathUtils.smoothstep(elapsed, unloadAt + .12, unloadAt + .8));
    this.doors.forEach((door, i) => { door.rotation.x = (i ? -1 : 1) * open * 1.32; });
    const age = elapsed - unloadAt;
    if (age < -.86 || age >= .66 || arrival.aborted) return;
    const sites = arrival.landingSites;
    const count = Math.min(3, sites?.length ?? size);
    this.pods.count = this.impacts.count = count;
    this.pods.visible = age < 0;
    this.impacts.visible = age >= 0;
    const impact = Math.max(0, age / .66);
    this.impacts.material.opacity = .56 * (1 - impact) ** 2;
    for (let i = 0; i < count; i++) {
      const site = sites?.[i] ?? arrival;
      const x = (site.x - arrival.x) * scale, z = (site.y - arrival.y) * scale;
      const floor = height(site.x, site.y) - oy;
      const fall = THREE.MathUtils.clamp(1 + age / (.86 - .075 * i), 0, 1);
      if (age < 0) {
        const travel = THREE.MathUtils.smoothstep(fall, 0, 1);
        const lane = (i - (count - 1) / 2) * .68;
        this.marker.position.set(THREE.MathUtils.lerp(Math.cos(angle) * lane, x, travel),
          THREE.MathUtils.lerp(6.7, floor + .77, fall * fall),
          THREE.MathUtils.lerp(Math.sin(angle) * lane, z, travel));
        this.marker.scale.setScalar(1);
        this.marker.updateMatrix();
        this.pods.setMatrixAt(i, this.marker.matrix);
      } else {
        this.marker.position.set(x, floor + .12, z);
        this.marker.scale.setScalar(.42 + 2.15 * impact);
        this.marker.updateMatrix();
        this.impacts.setMatrixAt(i, this.marker.matrix);
      }
    }
    if (age < 0) this.pods.instanceMatrix.needsUpdate = true;
    else this.impacts.instanceMatrix.needsUpdate = true;
  }
}

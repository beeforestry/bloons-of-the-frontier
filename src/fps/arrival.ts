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
  private readonly pods: THREE.InstancedMesh;
  private readonly halo: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly columns = new THREE.Group();
  private readonly marker = new THREE.Object3D();
  private readonly hatch: THREE.Mesh;
  private readonly pulsePositions = new THREE.BufferAttribute(new Float32Array(8 * 6), 3);
  private readonly pulses = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x66e2ff }));
  constructor() {
    this.root.name = 'breakwater-arrival';
    this.ship.name = 'circuit-carrier';
    this.ship.add(panels([[9.2,1.35,2.9,0,0,0],[2.9,.85,2.35,4.2,.12,0,-.14],
      [3.0,.54,7.8,-.7,.47,0],[4.3,.83,1.52,-.32,.1,3.8],[4.3,.83,1.52,-.32,.1,-3.8],
      [2.6,1.08,1.42,-3.6,.66,2.4],[2.6,1.08,1.42,-3.6,.66,-2.4]], hull()));
    this.ship.add(panels([[1.85,.28,2.0,3.05,.78,0],[4,.43,1.8,-.45,-.86,0],
      [1.5,1.52,.26,-4.2,.72,1.6],[1.5,1.52,.26,-4.2,.72,-1.6]], dark()));
    this.ship.add(panels([[.14,.18,1.65,3.98,.77,0],[1.8,.10,.10,-.28,-.34,4.55],
      [1.8,.10,.10,-.28,-.34,-4.55],[.14,.25,.74,-4.92,.14,0]], lamp(0xfcb664)));
    this.hatch = panels([[2.8,.16,1.4,0,0,0]], dark());
    this.ship.add(this.hatch);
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
    this.halo.material.color.setHex(isCarrier ? 0xffad55 : 0xb2e086);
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
    this.hatch.position.set(-.35, -1.15 - Math.sin(Math.PI * THREE.MathUtils.smoothstep(elapsed, 2.24, unloadAt + .28)) * .7, 0);
    const falling = (elapsed - (unloadAt - .8)) / .8;
    if (falling >= 0 && falling < 1) {
      this.pods.visible = true;
      this.pods.count = Math.min(size, 3);
      for (let i = 0; i < this.pods.count; i++) {
        this.marker.position.set((i - (size - 1) / 2) * (1.2 + falling), 1 + 5.5 * (1 - falling ** 2), 0);
        this.marker.updateMatrix();
        this.pods.setMatrixAt(i, this.marker.matrix);
      }
      this.pods.instanceMatrix.needsUpdate = true;
    }
  }
}

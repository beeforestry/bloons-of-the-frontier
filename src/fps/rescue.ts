import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SIGNAL, type SignalPost } from '../overrun/Rounds';
import type { Vec } from '../core/types';

type Ground = (x: number, y: number) => number;
const tau = 2 * Math.PI;

function batch(material: THREE.Material, shapes: THREE.BufferGeometry[]) {
  const parts = shapes.map(shape => {
    const part = shape.index ? shape.toNonIndexed() : shape;
    part.deleteAttribute('uv');
    return part;
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  new Set([...parts, ...shapes]).forEach(geometry => geometry.dispose());
  return mesh;
}
function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}
function shell(w: number, h: number, d: number, x: number, y: number, z: number) {
  return new THREE.SphereGeometry(1, 14, 10).scale(w, h, d).translate(x, y, z);
}
function strut(a: number[], b: number[], radius: number) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const direction = end.clone().sub(start);
  const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  return new THREE.CylinderGeometry(radius, radius, direction.length(), 6)
    .applyQuaternion(rotation).translate((start.x + end.x) / 2, (start.y + end.y) / 2, (start.z + end.z) / 2);
}
const paint = (color: number, roughness = .64) => new THREE.MeshStandardMaterial({ color, roughness, metalness: .25 });

/** The field radio and the friendly tiltrotor share the simulation's clock and coordinates. */
/** What it draws from: Last Signal's mission, or the landing spot at the end of a timed match (t256). */
export interface RescueRun { signal: (SignalPost & { radiusM?: number }) | null; pickup: number | null; exploring: boolean; elapsed: number; racks: Vec[]; /** the flight is not in sight yet */ away?: boolean }
export class RescueVisual {
  readonly root = new THREE.Group();
  private post = new THREE.Group();
  private aircraft = new THREE.Group();
  private rotors: THREE.Group[] = [];
  private lamp = new THREE.MeshBasicMaterial({ color: 0x76ffe0, toneMapped: false });
  private flare = new THREE.MeshBasicMaterial({ color: 0x76ffe0, transparent: true, vertexColors: true, opacity: .48, depthWrite: false, toneMapped: false });
  private boundary = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x73ffdc, transparent: true, opacity: .85 }));
  private ring = new THREE.BufferAttribute(new Float32Array(32 * 6), 3);
  private ringTones = new THREE.BufferAttribute(new Float32Array(32 * 6).fill(1), 3);
  private litSegments = -1;
  private previousPost: RescueRun['signal'] = null;
  private previousHeight = -Infinity;
  constructor() {
    this.root.name = 'breakwater-rescue';
    this.post.name = 'field-radio';
    this.aircraft.name = 'rescue-tiltrotor';
    const graphite = paint(0x293a40), enamel = paint(0xe29149), ivory = paint(0xe9e4c9);
    const frame = [strut([0, .36, 0], [0, 3.8, 0], .067), strut([0, 3.8, 0], [0, 4.55, 0], .022)];
    const bulbs = [], caps = [box(.6, .52, .42, 0, .82, 0)];
    for (let i = 0; i < 3; i++) {
      const x = Math.cos(i * tau / 3), z = Math.sin(i * tau / 3);
      frame.push(strut([.82*x, .04, .82*z], [0, 1.4, 0], .065), strut([0, 2.1, 0], [.49*x, 2.4, .49*z], .035));
      caps.push(box(.25, .09, .25, .49*x, 2.4, .49*z), box(.23, .06, .23, .49*x, 2.69, .49*z));
      bulbs.push(new THREE.CylinderGeometry(.095, .095, .23, 10).translate(.49*x, 2.55, .49*z));
    }
    bulbs.push(new THREE.CylinderGeometry(.13, .13, .22, 12).translate(0, 3.63, 0));
    this.boundary.geometry.setAttribute('position', this.ring);
    this.boundary.geometry.setAttribute('color', this.ringTones);
    this.boundary.material.vertexColors = true;
    this.boundary.frustumCulled = false;
    this.post.add(batch(graphite, frame), batch(enamel, caps), batch(this.lamp, bulbs), this.boundary);
    const beam = new THREE.CylinderGeometry(.055, .34, 9, 12, 1, true);
    const positions = beam.getAttribute('position'), colors: number[] = [];
    for (let i = 0; i < positions.count; i++) colors.push(1, 1, 1, positions.getY(i) < 0 ? 1 : 0);
    beam.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    this.post.add(new THREE.Mesh(beam.translate(0, 8.13, 0), this.flare));

    const orange = [shell(1.02, .9, 2.4, 0, .02, .18), box(7.8, .23, .93, 0, .53, -.08)];
    const white = [shell(.98, .59, 1.93, 0, -.38, .13), box(3.75, .13, .64, 0, .55, -3.6)];
    const dark = [strut([0, .12, -.75], [0, .55, -3.92], .23), box(.78, .1, .6, 0, -.81, .12)];
    const windows: THREE.BufferGeometry[] = [shell(.85, .67, 1.03, 0, .24, 1.38)];
    for (const side of [-1, 1]) {
      orange.push(shell(.44, .49, .89, side*3.6, .56, -.05), box(.12, .99, .7, side*1.48, .91, -3.58));
      white.push(box(.16, .36, 1.55, side*.96, -.12, -.12), box(.94, .12, .96, side*2.95, .65, -.08));
      windows.push(box(.12, .38, .64, side*.95, .24, -.05));
      dark.push(strut([side*.58, -.44, .85], [side*.78, -1.16, .9], .06),
        strut([side*.58, -.44, -.86], [side*.78, -1.16, -.82], .06), strut([side*.78, -1.16, -1.35], [side*.78, -1.16, 1.5], .08));
      const rotor = new THREE.Group(), blades: THREE.BufferGeometry[] = [];
      for (let blade = 0; blade < 3; blade++) {
        blades.push(box(.17, .04, 1.8, 0, 0, 1.02).rotateY(blade * tau / 3));
      }
      rotor.add(batch(graphite, blades));
      rotor.position.set(side*3.6, 1.12, -.05);
      this.aircraft.add(rotor);
      this.rotors.push(rotor);
    }
    this.aircraft.add(batch(enamel, orange), batch(ivory, white), batch(graphite, dark), batch(paint(0x244552, .22), windows));
    this.aircraft.add(batch(this.lamp, [box(.23, .12, .18, -3.81, .55, .62), box(.23, .12, .18, 3.81, .55, .62)]));
    this.root.add(this.post, this.aircraft);
  }
  private terrainRing(post: SignalPost & { radiusM?: number }, scale: number, ground: Ground, floor: number) {
    const radius = post.radiusM ?? SIGNAL.radiusM;
    for (let i = 0; i < this.ring.count; i++) {
      const angle = (Math.floor(i / 2) + (i % 2) * .68) * tau / (this.ring.count / 2);
      const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
      this.ring.setXYZ(i, x, ground(post.x + x / scale, post.y + z / scale) - floor + .11, z);
    }
    this.ring.needsUpdate = true;
  }
  sync(run: RescueRun, origin: Vec, scale: number, ground: Ground, time: number) {
    const post = run.signal;
    this.post.visible = !!post;
    if (post) {
      const floor = ground(post.x, post.y);
      this.post.position.set(post.x * scale, floor, post.y * scale);
      if (post !== this.previousPost || Math.abs(floor - this.previousHeight) > .08) {
        this.terrainRing(post, scale, ground, floor);
        this.previousHeight = floor;
      }
      this.lamp.color.setHex(post.kind === 'rescue' ? 0x7cffe5 : 0xffca75);
      this.boundary.material.color.copy(this.lamp.color);
      this.flare.color.copy(this.lamp.color);
      const filled = Math.floor(32 * post.seconds / post.required);
      if (filled !== this.litSegments) {
        for (let i = 0; i < this.ringTones.count; i++) {
          const value = i < 2 * filled ? 1 : .43;
          this.ringTones.setXYZ(i, value, value, value);
        }
        this.ringTones.needsUpdate = true;
        this.litSegments = filled;
      }
      this.flare.opacity = .40 + .35 * post.seconds / post.required;
      this.boundary.material.opacity = post.inRange ? 1 : .68;
    }
    this.previousPost = post;
    const rescue = post?.kind === 'rescue';
    this.aircraft.visible = !run.away && (rescue || run.exploring || run.elapsed < 8);
    if (!this.aircraft.visible) return;
    const anchor = rescue ? post : run.racks[0] ?? origin;
    const approach = THREE.MathUtils.smoothstep(run.pickup ?? 0, 0, SIGNAL.pickupSeconds);
    const bearing = (time - (run.pickup ?? 0)) * .19 + approach * .45;
    const radius = rescue ? (28 - approach * 23) : 34 + 9 * run.elapsed;
    const x = anchor.x * scale + Math.cos(bearing) * radius;
    const z = anchor.y * scale + Math.sin(bearing) * radius;
    const height = Math.max(ground(x / scale, z / scale), ground(anchor.x, anchor.y));
    this.aircraft.position.set(x, height + (rescue ? 14 - approach * 8 : 17 + run.elapsed * 2), z);
    this.aircraft.rotation.set(0, -bearing - approach * .8, .11 * (1 - approach), 'YXZ');
    this.rotors.forEach((rotor, i) => { rotor.rotation.y = time * (i ? 24 : -24); });
  }
}

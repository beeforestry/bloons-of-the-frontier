// Base lamp posts when the lantern-light graphics option is off (Low graphics, or switched off by the player).
// The posts stand there at every hour and whatever time the match began; only the lanterns and their glow come on after dark.
// No realtime lights.
import * as THREE from 'three';

export class BaseLamps {
  readonly group = new THREE.Group();
  private effects = new THREE.Group();
  private glass = new THREE.MeshStandardMaterial({ color: 0xb8ad96, emissive: 0xffb45c, emissiveIntensity: 0, roughness: 0.35 });
  private wood = new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 0.9 });
  private tex: THREE.CanvasTexture;
  private halo: THREE.SpriteMaterial;
  private geos: THREE.BufferGeometry[] = [];

  constructor(at: [number, number][], S: number, h: (x: number, y: number) => number, n: number) {
    this.group.name = 'base-lamps';
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const x = cv.getContext('2d')!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,214,140,0.95)'); gr.addColorStop(0.2, 'rgba(255,176,84,0.55)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.halo = new THREE.SpriteMaterial({ map: this.tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
    const bodies = [
      new THREE.CylinderGeometry(0.045, 0.06, 2.6, 8).translate(0, 1.2, 0),
      new THREE.BoxGeometry(0.05, 0.05, 0.5).translate(0, 2.42, 0.2),
      new THREE.ConeGeometry(0.19, 0.12, 6).translate(0, 2.39, 0.4),
    ];
    const lantern = new THREE.CylinderGeometry(0.1, 0.13, 0.26, 6).translate(0, 2.2, 0.4);
    this.geos = [...bodies, lantern];
    const meshes = bodies.map((g) => new THREE.InstancedMesh(g, this.wood, at.length));
    const lamps = new THREE.InstancedMesh(lantern, this.glass, at.length); lamps.name = 'lamps';
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    at.forEach(([px, py], i) => {
      const p = new THREE.Vector3(px * S, h(px, py), py * S), a = i * 2.4;
      m.compose(p, q.setFromAxisAngle(up, a), one);
      for (const b of [...meshes, lamps]) b.setMatrixAt(i, m);
      const sp = new THREE.Sprite(this.halo); sp.position.set(Math.sin(a) * 0.4, 2.2, Math.cos(a) * 0.4).add(p); sp.scale.setScalar(2.2); this.effects.add(sp);
    });
    for (const b of [...meshes, lamps]) { b.computeBoundingSphere(); if (b !== lamps) b.name = 'lamp-posts'; this.group.add(b); }
    this.group.add(this.effects);
    this.update(n);
  }
  update(n: number) {
    const k = THREE.MathUtils.smoothstep(n, 0.3, 0.62);
    this.glass.emissiveIntensity = k * 2.6;
    this.halo.opacity = k;
    this.effects.visible = k > 0.005;
  }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
    for (const g of this.geos) g.dispose();
    this.glass.dispose(); this.wood.dispose(); this.halo.dispose(); this.tex.dispose();
  }
}

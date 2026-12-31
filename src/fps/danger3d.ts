// t237: where a boss is about to strike, drawn on the ground in first person: a red patch with a bright rim that fills up until the blow
// lands. It lies on the terrain (each vertex takes the ground's height), so you can see its edge on slopes and steps.
import * as THREE from 'three';
import type { Powers } from '../overrun/powers';

const RINGS = 6, SEG = 28, MAX = 12;
interface Mark { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; at: number }
export class Danger3D {
  private marks: Mark[] = [];
  constructor(private scene: THREE.Scene, private S: number, private h: (x: number, y: number) => number) {}
  private make(): Mark {
    const n = (RINGS + 1) * (SEG + 1), g = new THREE.BufferGeometry(), idx: number[] = [], uv = new Float32Array(n * 2);
    for (let r = 0; r <= RINGS; r++) for (let s = 0; s <= SEG; s++) { const k = r * (SEG + 1) + s; uv[k * 2] = r / RINGS; uv[k * 2 + 1] = s / SEG; if (r < RINGS && s < SEG) idx.push(k, k + SEG + 1, k + 1, k + 1, k + SEG + 1, k + SEG + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { k: { value: 0 }, strip: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 u; uniform float k; uniform float strip; void main(){ float d = strip > 0.5 ? abs(u.y * 2.0 - 1.0) : u.x, f = strip > 0.5 ? u.x : u.x; float rim = smoothstep(0.86, 0.97, d), fill = step(f, k); gl_FragColor = vec4(mix(vec3(1.0, 0.12, 0.05), vec3(1.0, 0.75, 0.3), rim), 0.2 + 0.26 * fill + 0.5 * rim); }' });
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; this.scene.add(mesh); const m = { mesh, at: 0 }; this.marks.push(m); return m;
  }
  sync(p: Powers | null | undefined, /** t258: where the Leviathan's feet come down */ steps: { x: number; y: number; r: number; k: number; ang?: number; len?: number }[], /** t240: your own bombsight */ sight?: { x: number; y: number; r: number } | null) {
    let n = 0; const all = [...(p?.warns ?? []).filter((w) => w.e.alive).map((w) => ({ ...p!.zone(w), k: 1 - Math.max(0, w.t) / w.dur })), ...[...(p?.falls() ?? []), ...steps].map((f) => ({ ang: 0, len: 0, ...f }) as { x: number; y: number; r: number; k: number; ang: number; len: number }), ...(sight ? [{ ...sight, ang: 0, len: 0, k: 0 }] : [])];
    for (const z of all) {
      if (n >= MAX) break; const m = this.marks[n] ?? this.make(), P = m.mesh.geometry.attributes.position as THREE.BufferAttribute, S = this.S; n++;
      const ca = Math.cos(z.ang), sa = Math.sin(z.ang);
      for (let r = 0, k = 0; r <= RINGS; r++) for (let s = 0; s <= SEG; s++, k++) {
        let x: number, y: number; if (z.len) { const a = (z.len * r) / RINGS, b = (s / SEG * 2 - 1) * z.r; x = z.x + ca * a - sa * b; y = z.y + sa * a + ca * b; } else { const a = (s / SEG) * Math.PI * 2, q = (z.r * r) / RINGS; x = z.x + Math.cos(a) * q; y = z.y + Math.sin(a) * q; }
        P.setXYZ(k, x * S, this.h(x, y) + 0.12, y * S);
      }
      P.needsUpdate = true; m.mesh.visible = true; m.mesh.material.uniforms.k.value = z.k; m.mesh.material.uniforms.strip.value = z.len ? 1 : 0;
    }
    for (; n < this.marks.length; n++) this.marks[n].mesh.visible = false;
  }
  get shown() { return this.marks.filter((m) => m.mesh.visible).length; }
  dispose() { for (const m of this.marks) { m.mesh.removeFromParent(); m.mesh.geometry.dispose(); m.mesh.material.dispose(); } this.marks = []; }
}

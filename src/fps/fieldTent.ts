// The ridge runs along Z, matching the existing camp prop and its overhead sprite.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { matOf } from './mats';

function flysheet() {
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [];
  const rows = [0, .025, .25, .48, .50, .52, .75, .975, 1];
  const spans = 12;
  for (const side of [-1, 1]) {
    const start = positions.length / 3;
    for (let row = 0; row < rows.length; row++) {
      const slope = rows[row];
      for (let i = 0; i <= spans; i++) {
        const along = i / spans, slack = Math.sin(Math.PI * along);
        const sag = slack * (.095 + .12 * Math.sin(Math.PI * slope));
        positions.push(side * 1.75 * slope, 2.65 - 2.45 * slope - sag, (along - .5) * 3.75);
        uvs.push(along * 1.24, slope);
        const hem = slope === .5 || slope === 0 || slope === 1 || i === 0 || i === spans;
        const shade = hem ? .68 : .93 + .07 * Math.cos(along * 4 * Math.PI);
        colors.push(shade, shade, shade);
        if (!row || !i) continue;
        const d = start + row * (spans + 1) + i, c = d - 1, b = d - spans - 1, a = b - 1;
        if (side === 1) indices.push(a,b,c,b,d,c);
        else indices.push(a,c,b,b,c,d);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function frame() {
  const parts: THREE.BufferGeometry[] = [];
  function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, tint: THREE.Color) {
    const axis = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(radius, radius, axis.length(), 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), axis.normalize()));
    const mid = a.clone().lerp(b, .5);
    g.translate(mid.x, mid.y, mid.z);
    const rgb = new Float32Array(g.getAttribute('position').count * 3);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    parts.push(g);
  }
  const wood = new THREE.Color(0x836648), cord = new THREE.Color(0xb7a483), peg = new THREE.Color(0x51575a);
  for (const end of [-1, 1]) {
    const z = 1.875 * end;
    rod(new THREE.Vector3(0,.02,z), new THREE.Vector3(0,2.69,z), .044, wood);
    for (const side of [-1, 1]) {
      const anchor = new THREE.Vector3(side * 2.03, .09, end * 2.06);
      rod(new THREE.Vector3(side * 1.75,.2,z), anchor, .014, cord);
      rod(new THREE.Vector3(side * 2,0,end * 2.04), anchor.clone().setY(.17), .022, peg);
    }
  }
  const geometry = mergeGeometries(parts);
  parts.forEach(p => p.dispose());
  return geometry;
}

let fabricGeometry: THREE.BufferGeometry | undefined, frameMesh: THREE.Mesh | undefined;
export function fieldTent() {
  const root = new THREE.Group();
  root.name = 'field-tent';
  const fabric = matOf('cloth').clone() as THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
  fabric.color.setHex(0x89936a);
  fabric.side = THREE.DoubleSide;
  const canopy = new THREE.Mesh(fabricGeometry ??= flysheet(), fabric);
  canopy.name = 'woven-flysheet';
  frameMesh ??= new THREE.Mesh(frame(), new THREE.MeshLambertMaterial({vertexColors:true}));
  const supports = frameMesh.clone();
  canopy.castShadow = canopy.receiveShadow = supports.castShadow = supports.receiveShadow = true;
  root.add(canopy, supports);
  return root;
}

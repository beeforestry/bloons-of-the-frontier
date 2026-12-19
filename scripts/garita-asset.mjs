// Original geometry study of El Morro's garitas. Y is up, the door faces -Z,
// and the entrance floor is at Y=0. See tools/asset-forge/garita.md.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

const tau = Math.PI * 2;
const stone = new THREE.Color('#d6c8aa');
const recess = new THREE.Color('#a29379');
const lime = new THREE.Color('#c7b797');
const hDrum = 2.22;
const shell = { positions: [], colors: [], uv: [] };
const interior = { positions: [], colors: [], uv: [] };
const vec = (r, a, y) => [r * Math.sin(a), y, r * Math.cos(a)];
const lerp = (a, b, t) => a + (b - a) * t;
const pi = Math.PI;

function push(surface, p, color, u, v, shade) {
  const [x, y, z] = p;
  const diffuse = 1 + .066 * Math.sin(31 * x + 26 * y + 21 * z) + .035 * Math.cos(71 * x - 41 * z);
  surface.positions.push(...p);
  surface.colors.push(color.r * shade * diffuse, color.g * shade * diffuse, color.b * shade * diffuse);
  surface.uv.push(u, v);
}

function quad(surface, vertices, color, uv, shade) {
  for (const i of [0, 1, 2, 0, 2, 3]) {
    push(surface, vertices[i], color, ...uv[i], shade);
  }
}

function lathe(surface, profile, color, count, { inverted = false, scale = 1 } = {}) {
  for (let j = 0; j < profile.length - 1; j++) {
    const [r0, y0, shade] = profile[j];
    const [r1, y1, nextShade] = profile[j + 1];
    for (let i = 0; i < count; i++) {
      const a = tau * i / count;
      const b = tau * (i + 1) / count;
      const coords = [vec(r0,a,y0), vec(r0,b,y0), vec(r1,b,y1), vec(r1,a,y1)];
      const u = [a * scale, b * scale];
      const y = [y0 * scale, y1 * scale];
      const uv = [[u[0],y[0]],[u[1],y[0]],[u[1],y[1]],[u[0],y[1]]];
      for (const triangle of [[0, 1, 2], [0, 2, 3]]) {
        if (!r0 && triangle[1] === 1 || !r1 && triangle[2] === 3) continue;
        if (inverted) triangle.reverse();
        for (const k of triangle) push(surface, coords[k], color, ...uv[k], k < 2 ? shade : nextShade);
      }
    }
  }
}

// The cornice, bell-shaped dome and finial have the broad silhouette in
// the NPS reference. Rings are geometry, with a darker color under each lip.
lathe(shell, [
  [0,-1.66,.64],[.29,-1.61,.64],[.34,-1.53,.76],[.53,-1.42,.79],
  [.55,-1.35,.92],[.47,-1.3,.71],[.62,-1.23,.8],[.67,-1.13,.88],
  [.73,-1.01,.85],[.81,-.86,.87],[.87,-.64,.86],[.92,-.42,.83],
  [.99,-.32,.88],[1.02,-.27,.92],[1.04,-.23,1.04],
  [1.06,-.15,1.03],[.98,-.10,.84],[.965,.04,.95],
], lime, 32);
lathe(shell, [
  [.987,hDrum,.85],[1.035,2.25,.82],[1.055,2.29,1.05],
  [1.105,2.31,.94],[1.123,2.365,1.08],[1.05,2.405,1.03],
  [.971,2.46,.99],[.916,2.53,.97],[.872,2.66,.98],[.835,2.81,.97],
  [.773,2.96,.98],[.674,3.105,.98],[.542,3.219,1],
  [.365,3.307,1.01],[.247,3.353,1],[.218,3.378,.93],
  [.238,3.397,.87],[.237,3.46,.97],[.196,3.48,.93],
  [.194,3.58,.97],[.132,3.603,.98],[.103,3.625,.94],
  [.139,3.66,.96],[.155,3.72,1.04],[.138,3.786,1.04],[.086,3.832,1.04],[0,3.851,1.01],
], stone, 32);

lathe(interior, [[.737,2.20,.90],[.71,2.31,.86],[.61,2.43,.80],
  [.45,2.53,.77],[.23,2.58,.75],[0,2.61,.75]], recess, 32, { inverted: true });
lathe(interior, [[.736,.024,.84],[0,.024,1]], lime, 32);

// Subdivide at the openings so they are actual holes, with stone jambs and
// a deep reveal. Rotate the narrow sightlines away from the entry.
const openings = [
  { center: pi, half: .385, y0: 0, y1: 1.925 },
  { center: .20, half: .075, y0: 1.43, y1: 1.79 },
  { center: 1.20, half: .065, y0: 1.47, y1: 1.76 },
  { center: 5.21, half: .065, y0: 1.47, y1: 1.76 },
];
const theta = [...new Set([0, tau,
  ...Array.from({ length: 40 }, (_, i) => tau * i / 40),
  ...openings.flatMap(({ center, half }) => [center - half, center + half])])].sort((a,b) => a-b);
const heights = [...new Set([0, .16, .46, .86, 1.22, 2.02, hDrum,
  ...openings.flatMap(({ y0,y1 }) => [y0,y1])])].sort((a,b) => a-b);

function wallRadius(y, inner) {
  return inner ? .738 + y * .0006 : lerp(.966,.987,y/hDrum) + .009 * Math.sin(y * 4.8);
}

const walls = heights.slice(1).map((high, j) => {
  const y = (high + heights[j]) / 2;
  return theta.slice(1).map((b, i) => {
    const a = (b + theta[i]) / 2;
    return !openings.some(({center, half, y0, y1}) => Math.abs(a-center) < half && y > y0 && y < y1);
  });
});

for (let j = 0; j < walls.length; j++) {
  const low = heights[j], high = heights[j + 1];
  const shade = .98 - .15 * Math.exp(-low * 2.8);
  const row = walls[j];
  for (let i = 0; i < row.length; i++) {
    if (!row[i]) continue;
    const a = theta[i], b = theta[i + 1];
    const at = [[a,low],[b,low],[b,high],[a,high]];
    const outer = at.map(([angle,y]) => vec(wallRadius(y,false),angle,y));
    const inner = at.map(([angle,y]) => vec(wallRadius(y,true),angle,y));
    const uv = at.map(([angle,y]) => [angle * .79,y * .79]);
    const reverse = [1,0,3,2];
    quad(shell, outer, stone, uv, shade);
    quad(interior, reverse.map(k=>inner[k]), recess, reverse.map(k=>uv[k]), .92);
    // An exposed edge needs a reveal. Top and bottom are closed by the roof and base.
    const holes = [
      j > 0 && !walls[j-1][i],
      !row[(i + 1) % row.length],
      j + 1 < walls.length && !walls[j+1][i],
      !row[(i - 1 + row.length) % row.length],
    ];
    holes.forEach((open, k) => {
      if (!open) return;
      const end = (k + 1) % 4;
      quad(interior, [outer[end],outer[k],inner[k],inner[end]], recess,
        [[0,0],[0,.58],[.28,.58],[.28,0]], .90);
    });
  }
}

function mesh(name, surface, roughness) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(surface.positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(surface.uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(surface.colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const material = new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness });
  const result = new THREE.Mesh(geometry, material);
  result.name = name;
  return result;
}

const scene = new THREE.Scene();
scene.add(mesh('lime_masonry', shell, .95), mesh('recessed_stone', interior, .96));
const file = process.argv[2];
if (!file) throw Error('Usage: node scripts/garita-asset.mjs destination.glb');
await mkdir(dirname(file), { recursive: true });
const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
await writeFile(file, new Uint8Array(glb), { flag: 'wx' });

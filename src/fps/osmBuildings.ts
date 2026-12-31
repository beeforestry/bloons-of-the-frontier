// t123: first-person buildings from OpenStreetMap footprints (© OpenStreetMap contributors, ODbL 1.0; tools/osm/build_layers.py).
// El Morro: the Polvorín de Santa Elena (gabled powder magazine inside its enclosure wall), the bay-side battery and two ruined
// guard houses — the bare-earth lidar has none of them. Isla de Cabras: the park hall and pavilions with their green hip roofs.
// Outlines are the real OSM footprints; heights from OSM building:levels where tagged, else measured off the NOAA aerial
// shadows. Solids for possessed troops come from the same outlines (src/data/osmBlocks.ts).
// t213: the shapes themselves are built in parkPavilion.ts (park shelters) and ruins3d.ts (masonry), one draw call per building;
// here they are placed, with a plain version for far off and for low quality.
import * as THREE from 'three';
import type { OsmBlock } from '../data/maps';
import { antiTileQuality } from './antiTile';
import type { Kit } from './parkKit';
import { pavilionKit } from './parkPavilion';
import { batteryKit, hallWalls, magazineKit, ruinKit } from './ruins3d';

export interface OsmSet { group: THREE.Group; stats: { blocks: number; tris: number; kinds: Record<string, number> } }
interface Built { kit: Kit; cx: number; cy: number; y: number; reach: number; ux?: number; uz?: number }

/** Build every block. `gh(x, y)` = first-person ground metres at map px; `photo` = the 2D map's aerial ground texture. */
export function osmBuildings(blocks: OsmBlock[], S: number, mapW: number, mapH: number, gh: (x: number, y: number) => number, photo: THREE.Texture | null): OsmSet {
  const group = new THREE.Group(), q = antiTileQuality(), st = { blocks: 0, tris: 0, kinds: {} as Record<string, number> }; group.name = 'osm_buildings'; let pav = 0;
  const place = (o: THREE.Object3D, p: Built) => { const ux = p.ux ?? 1, uz = p.uz ?? 0; o.position.set(p.cx * S, p.y, p.cy * S); o.rotation.y = Math.atan2(-uz, ux); };
  for (const [bi, b] of blocks.entries()) {
    st.kinds[b.kind] = (st.kinds[b.kind] ?? 0) + 1; st.blocks++; if (b.kind === 'pavilion' || b.kind === 'hall') pav++;
    const no = pav, build = (lod: number): Built => {
      if (b.kind === 'ruin') return ruinKit(b, S, gh, lod); if (b.kind === 'magazine') return magazineKit(b, S, gh, lod); if (b.kind === 'battery') return batteryKit(b, S, gh, lod);
      const p = pavilionKit(b, S, gh, lod, q, no); if (b.kind === 'hall') hallWalls(p.kit, b, S, p, lod); return p;
    };
    const far = build(1), fm = far.kit.mesh(q, 'osm_' + b.kind); st.tris += far.kit.tris;
    if (q <= 0) { place(fm, far); fm.userData.osm = bi; group.add(fm); } else {
      const near = build(0), lod = new THREE.LOD(); st.tris += near.kit.tris; place(lod, near); lod.userData.osm = bi; // which block it stands for (blocks3d.ts)
      lod.addLevel(near.kit.mesh(q, 'osm_' + b.kind), 0); lod.addLevel(fm, near.reach + (q > 1 ? 36 : 24), 0.06); group.add(lod);
    }
    if (b.kind === 'battery') { // its deck wears the same aerial photo as the 2D map
      const v = b.poly.map(([x, y]) => new THREE.Vector2(x, y)), pos: number[] = [], uv: number[] = [];
      for (const t of THREE.ShapeUtils.triangulateShape(v, [])) { const [i, j, k] = t.map((n) => v[n]), up = (j.y - i.y) * (k.x - i.x) - (j.x - i.x) * (k.y - i.y) > 0; for (const p of up ? [i, j, k] : [i, k, j]) { pos.push(p.x * S, far.y + b.h, p.y * S); uv.push(p.x / mapW, 1 - p.y / mapH); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, photo ? new THREE.MeshLambertMaterial({ map: photo }) : new THREE.MeshLambertMaterial({ color: 0x8f8573 })); m.name = 'osm_deck'; m.castShadow = m.receiveShadow = true; group.add(m); st.tris += pos.length / 9;
    }
  }
  return { group, stats: st };
}

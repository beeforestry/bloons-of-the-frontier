// npx tsx art_src/nest/dump.mts <out.json>: the shapes of src/fps/nestMesh.ts as triangles for render.py.
import { writeFileSync } from 'node:fs';
import { nestMesh } from '../../src/fps/nestMesh';
writeFileSync(process.argv[2], JSON.stringify(nestMesh()));

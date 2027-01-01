import { gustGLSL } from './breeze';
import * as T from 'three';
import type { MapDef } from '../data/maps';
import { floorH, standH } from '../data/terrain';
import { loadGlbClone } from './glbModels';

// Keep the procedural model if the GLB can't be fetched (including offline).
export function upgrade(proxy: T.Group, name: string, alive: () => boolean, onReady?: (model: T.Object3D) => void) {
  void loadGlbClone(name).then(model => {
    if (!alive()) return;
    model.name = name;
    for (const part of proxy.children) part.visible = false;
    proxy.add(model); onReady?.(model);
  }).catch(e => console.warn('Using fallback for', name, e));
}

// Grass blades share one draw. Only sample the photo when crossing a tile boundary.
// A fixed spatial hash keeps patches in the same place when revisiting a tile.
/** `skip(px, py)` (game px): true where no blades may grow (t172: paved / sand / deck floor classes of the fine grid). */
/** Grass blades around the player, coloured from the ground photo and lit like the lawn. t208: the same look on every tier (0 phones / low,
 *  1 medium, 2 high), with fewer and simpler blades and a shorter radius lower down. */
export function meadow(map: MapDef, photo: T.Texture, tier: 0 | 1 | 2, skip?: (px: number, py: number) => boolean, bare?: (px: number, py: number) => boolean) {
  const scale = map.mpp!, step = [.4, .3, .235][tier], radius = [15, 20, 26][tier], blades = [8, 9, 11][tier];
  const pos: number[] = [], rgb: number[] = [];
  for (let i=0; i<blades; i++) { // t200: curved two-segment blades, dark at the root and sunlit at the tip (phones: one triangle each)
    const a=i*2.4, x=Math.sin(a), z=Math.cos(a), k=.02+.0125*i*11/blades, h=.075+.022*(i%4), w=(.0075+.0015*(i%3))*[1.7, 1.25, 1][tier], b=.018+.012*(i%3);
    const L:[number,number,number][]=[[x*k-z*w,-.03,z*k+x*w],[x*k+z*w,-.03,z*k-x*w]], M:[number,number,number][]=[[x*(k+b*.35)-z*w*.72,h*.55,z*(k+b*.35)+x*w*.72],[x*(k+b*.35)+z*w*.72,h*.55,z*(k+b*.35)-x*w*.72]], P:[number,number,number]=[x*(k+b),h,z*(k+b)];
    const lo=.5, mi=.95, hi=1.5+.12*(i%3), tint=(...vs:number[])=>{ for (const v of vs) rgb.push(v*(1+.1*(v-.5)),v,v*(1-.12*(v-.5))); };
    if (!tier) { pos.push(...L[0],...L[1],...P); tint(lo,lo,hi); }
    else { pos.push(...L[0],...L[1],...M[0], ...L[1],...M[1],...M[0], ...M[0],...M[1],...P); tint(lo,lo,mi,lo,mi,mi,mi,mi,hi); }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  // lit like the lawn it stands on (normals straight up), so it takes the sun and falls into shadow with it
  { const n=new Float32Array(pos.length); for (let i=1;i<n.length;i+=3) n[i]=1; geo.setAttribute('normal',new T.BufferAttribute(n,3)); }
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const clock={value:0};
  mat.onBeforeCompile=sh=>{
    sh.uniforms.gustTime=clock;
    sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal=normalize(vNormal); // a blade seen from behind is still lit from above');
    sh.vertexShader='uniform float gustTime;\n'+gustGLSL+'\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 offsetG = instanceMatrix[3].xyz;
      float sway = coastGust(offsetG.xz, gustTime);
      transformed.xz += vec2(.895,.446)*max(0.,position.y)*(.06+.28*sway);
      float proximity=1.-smoothstep(3.,${radius-2}.0,distance(cameraPosition.xz,offsetG.xz));
      transformed.y -= max(0.,position.y+.035)*(1.-proximity);
    `);
  };
  mat.customProgramCacheKey=()=> 'meadow-'+radius;
  const span=Math.ceil(radius/step), mesh=new T.Group(); mesh.name='coastal-grass'; let planted=false;
  // t290: a disk around you and a ring of slices, each drawn only when it is in view
  const SL=12, IN=3.5, parts=Array.from({length:SL+1},(_,i)=>{ const n=Math.ceil((i ? Math.PI*(radius**2-IN**2)/SL : Math.PI*IN*IN)/step**2*1.15+3*radius/step), m=new T.InstancedMesh(geo,mat,n); m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3),3); m.receiveShadow=true; m.name='coastal-grass'; m.frustumCulled=false; m.count=0; m.visible=false; mesh.add(m); return {m,n,box:new T.Box3()}; });
  const dummy=new T.Object3D(), tint=new T.Color();
  const w=Math.ceil(map.width*scale), h=Math.ceil(map.height*scale);
  let pixels: Uint8ClampedArray | undefined, tx=Infinity,tz=Infinity;
  // the next patch is written into spare arrays over a dozen frames, then swapped in at once (no hitch while you run)
  const cap=(2*span+1)**2, mats=new Float32Array(cap*16), cols=new Float32Array(cap*3), ROWS=Math.ceil((2*span+1)/12);
  let row=Infinity, made=0, prev=0;
  function tick(eye: T.Vector3, time: number) {
    clock.value=time;
    if (!pixels) {
      if (!photo.image?.width) return;
      const cv=document.createElement('canvas'); cv.width=w; cv.height=h;
      const ctx=cv.getContext('2d'); if (!ctx) return;
      ctx.drawImage(photo.image,0,0,w,h);
      pixels=ctx.getImageData(0,0,w,h).data;
    }
    const cx=Math.round(eye.x/2)*2, cz=Math.round(eye.z/2)*2;
    if (row>span) { if (cx===tx && cz===tz) return; tx=cx; tz=cz; row=-span; made=0; }
    const now=performance.now(), whole=!planted || now-prev>90; prev=now; // first patch and slow frames: all of it now
    fill(tx,tz,row,whole ? span : Math.min(span,row+ROWS-1));
    row=whole ? Infinity : row+ROWS; if (row<=span) return;
    for (const p of parts) { p.m.count=0; p.box.makeEmpty(); }
    for (let k=0; k<made; k++) {
      const q=k*16, x=mats[q+12], y=mats[q+13], z=mats[q+14], dx=x-tx, dz=z-tz, p=parts[dx*dx+dz*dz<IN*IN ? 0 : 1+Math.min(SL-1,Math.floor((Math.atan2(dz,dx)/(2*Math.PI)+.5)*SL))], n=p.m.count; if (n>=p.n) continue;
      p.m.count++; const M=p.m.instanceMatrix.array as Float32Array, C=p.m.instanceColor!.array as Float32Array; for (let a=0;a<16;a++) M[n*16+a]=mats[q+a]; for (let a=0;a<3;a++) C[n*3+a]=cols[k*3+a];
      const b=p.box; if (x<b.min.x) b.min.x=x; if (y<b.min.y) b.min.y=y; if (z<b.min.z) b.min.z=z; if (x>b.max.x) b.max.x=x; if (y>b.max.y) b.max.y=y; if (z>b.max.z) b.max.z=z;
    }
    for (const {m,box} of parts) { box.expandByScalar(.8); m.visible=m.count>0; if (!m.count) continue; const im=m.instanceMatrix, ic=m.instanceColor!; im.clearUpdateRanges(); im.addUpdateRange(0,m.count*16); ic.clearUpdateRanges(); ic.addUpdateRange(0,m.count*3); im.needsUpdate=true; ic.needsUpdate=true; }
    planted=true;
  }
  function fill(cx: number, cz: number, j0: number, j1: number) {
    const px8=pixels!;
    for(let j=j0; j<=j1; j++) for(let i=-span; i<=span; i++) {
      const u=Math.round(cx/step)+i, v=Math.round(cz/step)+j;
      let seed=Math.imul(u,73856093)^Math.imul(v,19349663);
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
      const x=(u+random())*step,z=(v+random())*step;
      if (x<1 || x>=w-1 || z<1 || z>=h-1 || (x-cx)**2+(z-cz)**2>radius**2) continue;
      if (tier && (x-cx)**2+(z-cz)**2>121 && random()>((x-cx)**2+(z-cz)**2>324 ? .3 : .5)) continue; // thinner beyond 11 m, and again beyond 18 m
      const p=4*(Math.floor(x)+w*Math.floor(z)), r=px8[p], g=px8[p+1], b=px8[p+2];
      tint.setRGB(r/255,g/255,b/255,T.SRGBColorSpace); const l=.2126*tint.r+.7152*tint.g+.0722*tint.b;
      // green pixels, or the dull yellow-brown ones the terrain shader greens (dryLawn in morro3d.ts)
      if (!(g>=45 && g+4>=r && g-b>=21 && r-b>=10 && g<=159) && !(l>.04 && l<.36 && tint.r-tint.b>.035 && tint.r-tint.g*1.15<.02)) continue;
      const px=x/scale, py=z/scale;
      if (skip?.(px,py) || bare?.(px,py)) continue;
      const y=floorH(map,px,py); // (the ground itself: no grass in a passage under it)
      if(y<map.terrain!.water+.4 || Math.abs(floorH(map,px+2,py)-y)>.18 || Math.abs(floorH(map,px,py+2)-y)>.18) continue;
      dummy.position.set(x,y,z); dummy.rotation.y=random()*6.283; dummy.scale.set(1.25,.6+random()*.75,1.25); dummy.updateMatrix();
      // the photo's own ground colour, greened like the terrain shader does, so the blades melt into the lawn
      const vary=.82+random()*.5, dry=random()<.09 ? .45 : 0;
      tint.setRGB(l*(.9+.7*dry)*vary*1.25,l*1.24*vary*1.25,l*.42*vary*1.25); dummy.matrix.toArray(mats,made*16); tint.toArray(cols,made*3); made++;
    }
  }
  /** The ground changed (a crater): plant this patch again. */
  return {mesh,tick,view(sees: (b: T.Box3) => boolean){ for (const p of parts) p.m.visible=p.m.count>0 && sees(p.box); },redo(){ if (row>span) tx=Infinity; else row=-span, made=0; }};
}

// The kites are decorative and confined to the open esplanade.
export function chiringas(scene: T.Scene, map: MapDef) {
  const blue=0x0867c4, red=0xf63443, white=0xfffbea, gold=0xffb425;
  const entries=[[1740,1850,12],[1640,1450,16],[1360,1320,19],[1520,1900,10]];
  const fleet=entries.map(([x,z,height],i)=>{
    const root=new T.Group(), verts:number[]=[], colors:number[]=[];
    const corners=[[0,.83,0],[.8,0,-.17],[0,-1.15,0],[-.8,0,-.17]];
    const palette=i%2 ? [red,white,blue,red] : [gold,red,blue,white];
    for(let j=0;j<4;j++){
      verts.push(0,0,.21,...corners[j],...corners[(j+1)%4]);
      const c=new T.Color(palette[j]);
      for(let k=0;k<3;k++) colors.push(c.r,c.g,c.b);
    }
    const sail=new T.BufferGeometry();
    sail.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    sail.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    root.add(new T.Mesh(sail,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));
    const tail=new T.PlaneGeometry(.084,4,1,20);
    root.add(new T.Mesh(tail,new T.MeshBasicMaterial({color:palette[0],side:T.DoubleSide})));
    const y=standH(map,x,z)+height;
    root.name='chiringa'; root.position.set(x*map.mpp!,y,z*map.mpp!);
    root.rotation.order='YXZ';
    scene.add(root);
    return {root,y,tail:tail.attributes.position};
  });
  return (time:number)=>fleet.forEach(({root,y,tail},i)=>{
    const t=time+i*3.37;
    root.position.y=y+.54*Math.sin(t*.82);
    root.rotation.set(-.38,-2.16+.22*Math.sin(t*.5),.3*Math.cos(t*1.1));
    for(let k=0;k<tail.count;k++) {
      const f=Math.floor(k/2)/20;
      tail.setXYZ(k, (k%2-.5)*.084+f*(.42*Math.sin(12*f-4*t)+.8),-1.14-3.4*f,-1.7*f+.2*f*Math.sin(10*f-3*t));
    }
    tail.needsUpdate=true;
  });
}

// Draw all copies with one instanced batch per material. Preserve the GLB
// node transforms, including the scale used to decode meshopt positions.
export function installExhibits(parent: T.Group, alive: () => boolean, onReady?: (batch: T.Group) => void) {
  const anchors: T.Matrix4[] = parent.userData.exhibits;
  if (!anchors?.length) return;
  void loadGlbClone('coast_exhibit').then(model => {
    if (!alive()) return;
    model.updateMatrixWorld(true);
    const batch = new T.Group();
    model.traverse(part => {
      if (!(part instanceof T.Mesh)) return;
      const copies = new T.InstancedMesh(part.geometry,part.material,anchors.length);
      copies.name = 'coast_exhibit';
      const transform = new T.Matrix4();
      anchors.forEach((anchor,i) => copies.setMatrixAt(i,transform.multiplyMatrices(anchor,part.matrixWorld)));
      copies.castShadow = copies.receiveShadow = true;
      copies.computeBoundingSphere();
      batch.add(copies);
    });
    if (!batch.children.length) return;
    for (const mesh of parent.children) if (mesh.name === 'exhibit_proxy') mesh.visible = false;
    parent.add(batch); onReady?.(batch);
  }).catch(e => console.warn('Keeping low-detail exhibits', e));
}


/** Replace each shell independently so the fort approach and lidar stay aligned. */
export function installGaritas(
  root: T.Group, plaster: T.Texture, alive: () => boolean, onReady: (model: T.Object3D) => void,
) {
  const seats = root.children.filter(object => object.name === 'garita-seat');
  if (!seats.length) return;
  void loadGlbClone('coast_garita').then(template => {
    if (!alive()) {
      plaster.dispose();
      return;
    }
    const materials = new Map<T.Material, T.MeshStandardMaterial>();
    template.traverse(object => {
      if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial)) return;
      let material = materials.get(object.material);
      if (!material) {
        material = object.material.clone();
        material.map = plaster;
        materials.set(object.material, material);
      }
      object.material = material;
    });
    for (const seat of seats) {
      const model = template.clone(true);
      model.name = 'coast_garita';
      for (const fallback of [...seat.children]) {
        seat.remove(fallback);
        if (fallback instanceof T.Mesh) fallback.geometry.dispose();
      }
      seat.add(model);
      onReady(model);
    }
  }).catch(error => {
    plaster.dispose();
    console.warn('Keeping procedural garitas', error);
  });
}

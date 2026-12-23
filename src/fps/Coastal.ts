import { gustGLSL } from './breeze';
import * as T from 'three';
import type { MapDef } from '../data/maps';
import { standH } from '../data/terrain';
import { loadGlbClone } from './glbModels';

// Keep the procedural model if the GLB can't be fetched (including offline).
export function upgrade(proxy: T.Group, name: string, alive: () => boolean) {
  void loadGlbClone(name).then(model => {
    if (!alive()) return;
    model.name = name;
    for (const part of proxy.children) part.visible = false;
    proxy.add(model);
  }).catch(e => console.warn('Using fallback for', name, e));
}

// Grass blades share one draw. Only sample the photo when crossing a tile boundary.
// A fixed spatial hash keeps patches in the same place when revisiting a tile.
/** `skip(px, py)` (game px): true where no blades may grow (t172: paved / sand / deck floor classes of the fine grid). */
export function meadow(map: MapDef, photo: T.Texture, low: boolean, skip?: (px: number, py: number) => boolean, rich = false) {
  const scale = map.mpp!, step = low ? .49 : rich ? .235 : .37, radius = low ? 15 : rich ? 26 : 19;
  const pos: number[] = [], rgb: number[] = [];
  if (rich) for (let i=0; i<11; i++) { // t200: curved two-segment blades, dark at the root and sunlit at the tip
    const a=i*2.4, x=Math.sin(a), z=Math.cos(a), k=.02+.0125*i, h=.075+.022*(i%4), w=.0075+.0015*(i%3), b=.018+.012*(i%3);
    const L:[number,number,number][]=[[x*k-z*w,-.03,z*k+x*w],[x*k+z*w,-.03,z*k-x*w]], M:[number,number,number][]=[[x*(k+b*.35)-z*w*.72,h*.55,z*(k+b*.35)+x*w*.72],[x*(k+b*.35)+z*w*.72,h*.55,z*(k+b*.35)-x*w*.72]], P:[number,number,number]=[x*(k+b*1.5),h,z*(k+b*1.5)];
    pos.push(...L[0],...L[1],...M[0], ...L[1],...M[1],...M[0], ...M[0],...M[1],...P);
    const lo=.5, mi=.95, hi=1.5+.12*(i%3); for (const v of [lo,lo,mi,lo,mi,mi,mi,mi,hi]) rgb.push(v*(1+.1*(v-.5)),v,v*(1-.12*(v-.5)));
  } else for (let i=0; i<9; i++) {
    const a=i*2.4, x=Math.sin(a), z=Math.cos(a), k=.035+.013*i;
    const h=.11+.025*(i%4), w=.015;
    pos.push(x*k-z*w,-.035,z*k+x*w, x*k+z*w,-.035,z*k-x*w, x*(k+.056),h,z*(k+.056));
    rgb.push(.034,.05,.009, .052,.065,.015, .21,.242,.055);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  // rich: lit like the lawn it stands on (normals straight up), so it takes the sun and falls into shadow with it
  if (rich) { const n=new Float32Array(pos.length); for (let i=1;i<n.length;i+=3) n[i]=1; geo.setAttribute('normal',new T.BufferAttribute(n,3)); }
  const mat=rich ? new T.MeshLambertMaterial({vertexColors:true}) : new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  if (rich) mat.side=T.DoubleSide;
  const clock={value:0};
  mat.onBeforeCompile=sh=>{
    sh.uniforms.gustTime=clock;
    if (rich) sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal=normalize(vNormal); // a blade seen from behind is still lit from above');
    sh.vertexShader='uniform float gustTime;\n'+gustGLSL+'\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 offsetG = instanceMatrix[3].xyz;
      float sway = coastGust(offsetG.xz, gustTime);
      transformed.xz += vec2(.895,.446)*max(0.,position.y)*(.06+.28*sway);
      float proximity=1.-smoothstep(3.,${radius-2}.0,distance(cameraPosition.xz,offsetG.xz));
      transformed.y -= max(0.,position.y+.035)*(1.-proximity);
    `);
  };
  mat.customProgramCacheKey=()=> 'meadow-'+radius+(rich?'r':'');
  const span=Math.ceil(radius/step), mesh=new T.InstancedMesh(geo,mat,(2*span+1)**2);
  mesh.receiveShadow=rich; mesh.name='coastal-grass'; mesh.frustumCulled=false; mesh.count=0;
  const dummy=new T.Object3D(), tint=new T.Color();
  const w=Math.ceil(map.width*scale), h=Math.ceil(map.height*scale);
  let pixels: Uint8ClampedArray | undefined, tx=Infinity,tz=Infinity;
  // rich: the next patch is written into spare arrays over a dozen frames, then swapped in at once (no hitch while you run)
  const cap=(2*span+1)**2, mats=rich ? new Float32Array(cap*16) : null, cols=rich ? new Float32Array(cap*3) : null, ROWS=Math.ceil((2*span+1)/12);
  if (rich) mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(cap*3),3);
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
    if (rich) { if (row>span) { if (cx===tx && cz===tz) return; tx=cx; tz=cz; row=-span; made=0; } }
    else { if(cx===tx && cz===tz) return; tx=cx; tz=cz; mesh.count=0; }
    const now=performance.now(), whole=!rich || mesh.count===0 || now-prev>90; prev=now; // first patch and slow frames: all of it now
    fill(tx,tz,rich ? row : -span,whole ? span : Math.min(span,row+ROWS-1));
    if (rich) {
      row=whole ? Infinity : row+ROWS; if (row<=span) return;
      const im=mesh.instanceMatrix, ic=mesh.instanceColor!; (im.array as Float32Array).set(mats!.subarray(0,made*16)); (ic.array as Float32Array).set(cols!.subarray(0,made*3));
      im.clearUpdateRanges(); im.addUpdateRange(0,made*16); ic.clearUpdateRanges(); ic.addUpdateRange(0,made*3); mesh.count=made;
    }
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  }
  function fill(cx: number, cz: number, j0: number, j1: number) {
    const px8=pixels!;
    for(let j=j0; j<=j1; j++) for(let i=-span; i<=span; i++) {
      const u=Math.round(cx/step)+i, v=Math.round(cz/step)+j;
      let seed=Math.imul(u,73856093)^Math.imul(v,19349663);
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
      const x=(u+random())*step,z=(v+random())*step;
      if (x<1 || x>=w-1 || z<1 || z>=h-1 || (x-cx)**2+(z-cz)**2>radius**2) continue;
      if (rich && (x-cx)**2+(z-cz)**2>121 && random()>((x-cx)**2+(z-cz)**2>324 ? .3 : .5)) continue; // thinner beyond 11 m, and again beyond 18 m
      const p=4*(Math.floor(x)+w*Math.floor(z)), r=px8[p], g=px8[p+1], b=px8[p+2];
      if(g<45 || g+4<r || g-b<21 || r-b<10 || g>159) continue;
      const px=x/scale, py=z/scale;
      if (skip?.(px,py)) continue;
      const y=standH(map,px,py);
      if(y<map.terrain!.water+.4 || Math.abs(standH(map,px+2,py)-y)>.18 || Math.abs(standH(map,px,py+2)-y)>.18) continue;
      dummy.position.set(x,y,z); dummy.scale.set(1.34,.37+random()*.82,1.34);
      if (rich) { dummy.rotation.y=random()*6.283; dummy.scale.set(1.25,.6+random()*.75,1.25); }
      dummy.updateMatrix();
      if (!rich) mesh.setMatrixAt(mesh.count,dummy.matrix);
      if (rich) { // the photo's own ground colour, greened like the terrain shader does, so the blades melt into the lawn
        tint.setRGB(r/255,g/255,b/255,T.SRGBColorSpace); const l=.2126*tint.r+.7152*tint.g+.0722*tint.b, v=.82+random()*.5, dry=random()<.09 ? .45 : 0;
        tint.setRGB(l*(.9+.7*dry)*v*1.25,l*1.24*v*1.25,l*.42*v*1.25); dummy.matrix.toArray(mats!,made*16); tint.toArray(cols!,made*3); made++;
      } else mesh.setColorAt(mesh.count++,tint.setScalar(.29+random()*.59));
    }
  }
  return {mesh,tick};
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
export function installExhibits(parent: T.Group, alive: () => boolean) {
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
    parent.add(batch);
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

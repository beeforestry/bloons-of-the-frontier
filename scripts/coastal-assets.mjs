// Original game-scale props, metres, Y up. Rebuild with node scripts/coastal-assets.mjs.
// Lighthouse silhouette reference: USCG Historian, Port San Juan, article 1981962.
// Architecture is interpretive. No scanned or third-party meshes.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeFileSync, mkdirSync } from 'node:fs';
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend(); }
};
const out=process.env.COAST_OUT ? process.env.COAST_OUT+'/' : 'public/assets/glb/';
mkdirSync(out,{recursive:true});
const pi=Math.PI, parts=new Map();
let yaw=0;
function add(geo,c,x,y,z,finish='paint',roll=0,tilt=0){
  geo.deleteAttribute('uv');
  geo.rotateZ(roll).rotateX(tilt).translate(x,y,z).rotateY(yaw);
  const col=new T.Color(c), p=geo.getAttribute('position'), n=geo.getAttribute('normal');
  const colors=new Uint8Array(p.count*3);
  for(let i=0;i<p.count;i++){
    const ao=.83+.13*n.getY(i)+.04*Math.sin(p.getX(i)*7+p.getY(i)*5+p.getZ(i)*11);
    colors.set([col.r,col.g,col.b].map(v=>Math.round(255*v*ao)),i*3);
  }
  geo.setAttribute('color',new T.BufferAttribute(colors,3,true));
  if(!parts.has(finish)) parts.set(finish,[]);
  parts.get(finish).push(geo);
}
const box=(c,x,y,z,w,h,d,...rest)=>add(new T.BoxGeometry(w,h,d),c,x,y,z,...rest);
const cyl=(c,y,rt,rb,h,m='paint',s=16,x=0,z=0)=>add(new T.CylinderGeometry(rt,rb,h,s),c,x,y,z,m);
function sides(n,fn){const a=yaw;for(let i=0;i<n;i++){yaw=a+i*2*pi/n;fn(i)}yaw=a}
async function save(name){
  const scene=new T.Scene();
  for(const [kind,geos] of parts){
    const mat=new T.MeshStandardMaterial({name:kind,vertexColors:true,roughness:kind==='steel'?.4:.78,metalness:kind==='steel'?.45:.04});
    if(kind==='lamp') mat.emissive.setHex(0xffcc73);
    const mesh=new T.Mesh(mergeGeometries(geos),mat);
    mesh.name=name+'_'+kind;
    scene.add(mesh);
  }
  const b=await new GLTFExporter().parseAsync(scene,{binary:true});
  writeFileSync(out+name+'.glb',new Uint8Array(b));
  console.log(name,b.byteLength,scene.children.reduce((s,m)=>s+m.geometry.index.count/3,0),'triangles');
  parts.clear();
}
const cream=0xfff1d4, stone=0xb4ada0, iron=0x303942, shade=0x182635, brass=0xf5b24d, sea=0x256a75;
const lamp=0xffefbc, blue=0x4b7889;
// Cut-stone plinth, battered shaft, arched louvres and iron lantern gallery.
box(stone,0,1.48,0,5.55,3.65,5.55);
for(const [y,w,h] of [[.28,5.8,.36],[3.1,5.7,.18],[3.36,5.97,.22],[3.6,5.55,.28]]) box(cream,0,y,0,w,h,w);
add(new T.CylinderGeometry(2.02,2.61,9.44,4).rotateY(pi/4),stone,0,8.41,0);
sides(4,()=>{
  for(const s of [-1,1]){
    box(cream,2.58*s,1.78,2.79,.33,2.9,.16);
    box(cream,1.48*s,8.32,1.58,.3,9.28,.34,'paint',s*.044,-.044);
    box(cream,s*1.06,1.58,2.78,1.08,1.68,.14);
    box(shade,s*1.06,1.58,2.88,.82,1.45,.08);
    for(let k=0;k<5;k++) box(sea,s*1.06,1.05+k*.24,2.94,.75,.13,.065,'paint',0,.25);
  }
  for(let j=0;j<3;j++){
    const y=5.1+2.78*j,z=1.85-(y-3.69)*.044;
    box(cream,0,y,z,.9,1.45,.19);
    box(iron,0,y,z+.11,.62,1.24,.08);
    box(cream,0,y-.75,z+.055,1.07,.115,.32);
    for(let i=0;i<4;i++) box(blue,0,y-.39+i*.26,z+.164,.55,.13,.05);
    add(new T.TorusGeometry(.37,.105,5,12,pi),cream,0,y+.67,z);
  }
  for(let i=-2;i<=2;i++) box(cream,i*.75,12.84,1.7,.36,.64,.46,'paint',0,.3);
  for(let i=-2;i<=2;i++) box(stone,i*.93,13.68,2,.54,.47,.35);
});
for(const [y,w,h] of [[12.36,3.48,.16],[13,3.92,.18],[13.24,4.44,.32],[13.44,4.28,.13]])box(cream,0,y,0,w,h,w);
cyl(iron,13.94,2.28,2.18,.19,'steel',24);
for(const y of [14.15,14.55,14.95]) add(new T.TorusGeometry(2.16,.036,5,32),iron,0,y,0,'steel',0,pi/2);
sides(16,()=>box(iron,0,14.46,2.16,.054,1,.054,'steel'));
cyl(iron,14.25,1.13,1.2,.63,'steel');
cyl(lamp,15.17,1,1,1.3,'lamp');
sides(12,()=>box(iron,0,15.18,1,.09,1.44,.11,'steel'));
for(const y of [14.57,15.15,15.84]) cyl(iron,y,1.09,1.09,.085,'steel');
cyl(iron,16.02,1.11,1.35,.3,'steel');
cyl(iron,16.42,.17,1.11,.55,'steel');
cyl(iron,16.99,.035,.09,.73,'steel',8);
add(new T.SphereGeometry(.145,10,6),brass,0,16.86,0,'steel');
await save('coast_faro');
// Fictional coastal response HQ. Same footprint and roof height as the gameplay proxy.
box(cream,0,1.66,0,6,4.42,6);
box(sea,0,.54,0,6.1,.88,6.1);
box(iron,0,3.92,0,6.6,.26,6.6);
box(cream,0,4.13,0,6.42,.18,6.42);
sides(4,i=>{
  for(const s of [-1,1]){
    box(stone,s*2.79,1.9,3,.33,3.85,.27);
    box(iron,s*1.71,2.02,3.04,1.19,1.57,.16);
    box(blue,s*1.71,2.02,3.14,1.04,1.42,.05);
    box(cream,s*1.71,2.02,3.2,.06,1.46,.08);
    box(cream,s*1.71,1.22,3.16,1.4,.13,.36);
    box(cream,s*1.71,2.23,3.2,1.1,.055,.06);
    box(iron,s*2.74,4.62,3,.07,.87,.07,'steel');
  }
  box(iron,0,1.29,3.05,1.65,2.65,.13);
  box(sea,0,1.19,3.14,1.4,2.53,.09);
  for(let j=0;j<6;j++)box(blue,0,1.59+j*.12,3.21,1.1,.07,.08);
  box(brass,.49,1.08,3.24,.2,.06,.07,'steel');
  box(sea,0,3.17,3.38,5.31,.16,.88,'paint',0,.2);
  box(brass,0,3.08,3.82,5.31,.12,.09);
  for(const y of [4.55,5.04])box(iron,0,y,3,6.07,.06,.065,'steel');
  box(iron,0,4.6,3,.075,.94,.075,'steel');
});
cyl(cream,5.65,1.52,1.76,2.92,'paint',8);
cyl(sea,6.91,2.14,1.6,.47,'paint',8);
cyl(shade,7.16,2.15,2.15,.15,'steel',8);
cyl(blue,8,1.99,1.69,1.58,'paint',8);
sides(8,()=>{
  box(iron,0,8,1.86,.12,1.68,.14,'steel',0,.18);
  box(lamp,.48,8.51,1.73,.45,.073,.12,'lamp');
});
cyl(brass,8.87,2.27,2.22,.15,'paint',8);
cyl(sea,9.41,.55,2.39,.98,'paint',8);
cyl(cream,9.99,.52,.52,.42);
add(new T.SphereGeometry(.46,12,8),cream,0,10.21,0);
cyl(iron,10.83,.035,.055,3.48,'steel',8,1.27,0);
cyl(lamp,12.6,.076,.076,.17,'lamp',8,1.27,0);
await save('coast_watch');
// Reinforced orange rescue case with recessed panels, latches and projector.
const orange=0xe76e25;
box(iron,0,.2,0,1.52,.52,.85);
box(orange,0,.255,0,1.55,.29,.86);
box(iron,0,.47,0,1.61,.125,.91);
box(blue,0,.545,0,1.48,.045,.81,'steel');
cyl(shade,.579,.325,.37,.06,'steel',24);
cyl(sea,.61,.245,.27,.03,'steel',24);
sides(2,()=>{
  box(shade,0,.26,.44,.64,.19,.036);
  box(stone,0,.28,.473,.43,.045,.055,'steel');
  for(const s of [-1,1]){
    box(shade,s*.69,.27,.405,.16,.61,.15);
    box(orange,s*.69,.53,.27,.18,.12,.36);
    box(iron,s*.46,.31,.44,.13,.27,.06,'steel');
    box(cream,s*.46,.33,.479,.086,.137,.04,'steel');
    box(brass,s*.69,.29,.49,.1,.06,.018);
    for(let i=0;i<4;i++)box(iron,s*.806,.255,.045+i*.064,.052,.186,.035);
  }
  for(let j=0;j<5;j++)box(brass,(j-2)*.079,.477,.46,.034,.084,.014,'paint',-.4);
  for(let j=0;j<6;j++)box(shade,.424+j*.039,.573,0,.021,.017,.51);
});
await save('coast_case');

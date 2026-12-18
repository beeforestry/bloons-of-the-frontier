import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { upgrade } from './Coastal';
import { guns, type Rack } from '../overrun/Rounds';

// One draw per material. The floating schematic changes when a rifle is traded.
export function station(rack: Rack, alive: () => boolean) {
  const root = new T.Group(), display = new T.Group();
  const light = new T.MeshBasicMaterial({color: guns[rack.gun].color});
  const alloy = new T.MeshStandardMaterial({color:0x344552, metalness:.48, roughness:.52});
  type Part = [number,number,number,number,number,number,number?];
  const boxes = (parts: Part[], mat: T.Material) => {
    const geo = mergeGeometries(parts.map(([x,y,z,w,h,d,a]) =>
      new T.BoxGeometry(w,h,d).rotateZ(a ?? 0).translate(x,y,z)));
    const mesh = new T.Mesh(geo,mat);
    mesh.castShadow = mesh.receiveShadow = mat === alloy;
    return mesh;
  };
  const lid: Part[] = [[0,.17,0,1.48,.46,.78],[0,.45,0,1.54,.1,.82]];
  const trim: Part[] = [[0,.38,0,1.51,.04,.8]];
  for (const side of [-1,1]) {
    lid.push([side*.57,.22,0,.105,.62,.88]);
    trim.push([side*.57,.54,0,.095,.03,.7]);
  }
  const body = new T.Group();
  body.add(boxes(lid,alloy),boxes(trim,light));
  upgrade(body,'coast_case',alive);
  root.add(body,display);
  const projector = new T.Mesh(new T.CylinderGeometry(.42,.2,.45,24,1,true),
    new T.MeshBasicMaterial({transparent:true,opacity:.13,depthWrite:false,blending:T.AdditiveBlending}));
  projector.position.y=.86;
  root.add(projector);
  const rifles = (['marine','spartan','sniper_monkey'] as const).map(id => {
    const long = id === 'sniper_monkey', heavy = id === 'spartan';
    const parts: Part[] = [[0,0,0,.65,heavy?.16:.105,.09],[-.43,-.03,0,.24,.14,.08],
      [-.18,-.115,0,.075,.18,.065,-.32],[heavy?-.29:.055,-.12,0,.11,.18,.08,.16],
      [long?.52:.4,0,0,long?.48:.22,.036,.036]];
    if (id !== 'marine') parts.push([-.08,.124,0,long?.31:.18,.065,.075],[-.04,.075,0,.07,.085,.06]);
    const mesh = boxes(parts,light); display.add(mesh);
    return {id,mesh};
  });
  const halo = new T.Mesh(new T.RingGeometry(.258,.29,40),light);
  halo.rotation.x = -Math.PI/2; halo.position.y = .634; root.add(halo);
  function tick(t: number, h: number, eye: T.Vector3) {
    root.position.y = h;
    light.color.set(guns[rack.gun].color);
    for (const {id,mesh} of rifles) mesh.visible = rack.gun === id;
    projector.material.color.copy(light.color);
    display.position.y = 1.2 + .07*Math.sin(t*2);
    display.rotation.y = Math.atan2(eye.x-root.position.x,eye.z-root.position.z)+.18*Math.sin(t);
  }
  return { root, tick, rack };
}

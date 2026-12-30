import * as THREE from 'three';
import type { Rounds } from '../overrun/Rounds';

/** First-person arcade loadout. The mission owns the cooldown across camera changes. */
export class Skyguard {
  private readonly launcher = new THREE.Group();
  private readonly rifle = new THREE.Group();
  private readonly missile = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffcc62 }));
  private readonly smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xc9c6bc, transparent: true, opacity: .65, depthWrite: false }), 80);
  private readonly puffs = Array.from({ length: 80 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 2, blast: false }));
  private readonly stamp = new THREE.Object3D();
  private readonly dir = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private cursor = 0;
  private flight = 0;
  private trail = 0;
  private readonly button = document.createElement('button');

  constructor(private mode: Rounds, scene: THREE.Scene, private camera: THREE.Camera, root: HTMLElement) {
    const plate = new THREE.MeshStandardMaterial({ color: 0xb4a786, roughness: .84 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x282a29 });
    const shell = new THREE.Mesh(new THREE.BoxGeometry(.29,.34,.65), plate);
    this.launcher.add(shell);
    for (const x of [-.066,.066]) for (const y of [-.105,0,.105]) {
      const opening = new THREE.Mesh(new THREE.CircleGeometry(.045,12), dark);
      opening.position.set(x,y,.326); this.launcher.add(opening);
    }
    this.launcher.position.set(.27,-.23,-.60);
    const wood = new THREE.MeshStandardMaterial({ color: 0xa4552e, roughness: .76 });
    const riflePart = (w: number,h: number,d: number,y: number,z: number,mat: THREE.Material,tilt = 0) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
      part.position.set(0,y,z); part.rotation.x = tilt; this.rifle.add(part);
    };
    riflePart(.077,.10,.39,0,0,dark);
    riflePart(.071,.08,.19,.008,-.27,wood);
    riflePart(.031,.04,.20,.018,-.44,dark);
    riflePart(.062,.17,.084,-.105,-.09,dark,-.22);
    riflePart(.075,.10,.19,-.014,.26,wood);
    this.rifle.position.set(.20,-.22,-.5);
    camera.add(this.rifle);
    camera.add(this.launcher); scene.add(this.missile,this.smoke);
    this.missile.visible = false; this.smoke.count = 0; this.smoke.frustumCulled = false;
    this.button.className = 'btn'; this.button.style.cssText = 'position:absolute;left:12px;top:20%;pointer-events:auto;z-index:5';
    this.button.onclick = () => this.switchWeapon();
    root.appendChild(this.button);
  }
  switchWeapon() {
    if (!this.mode.ov.g.paused) this.mode.launcher = !this.mode.launcher;
  }
  private puff(p: THREE.Vector3, v: THREE.Vector3, blast = false) {
    const s = this.puffs[this.cursor++ % this.puffs.length]; s.p.copy(p); s.v.copy(v); s.age = 0; s.blast = blast;
  }
  update(dt: number, firing: boolean, ship: THREE.Group | undefined, gun: THREE.Group) {
    const m = this.mode;
    this.launcher.visible = m.launcher; this.rifle.visible = !m.launcher; gun.visible = false;
    const left = Math.max(0, m.rocketReady - m.ov.g.time);
    this.button.textContent = (m.launcher ? 'Launcher' : 'AK-47') + (left ? ' · Rocket '+Math.ceil(left)+'s' : ' · Rocket ready') + ' · Switch [X]';
    if (dt <= 0) return;
    if (m.launcher && firing && !left && this.flight <= 0) {
      m.rocketReady = m.ov.g.time + 8; this.flight = 2.2; this.trail = 0;
      this.camera.getWorldDirection(this.dir);
      this.launcher.getWorldPosition(this.missile.position);
      this.missile.visible = true;
      for (const sign of [-1,1]) for (let i=0;i<7;i++) {
        const v = new THREE.Vector3(sign*(1+Math.random()*2),Math.random(),Math.random()).applyQuaternion(this.camera.quaternion);
        this.puff(this.missile.position,v);
      }
      m.ov.g.sfx('ability');
    }
    if (this.flight > 0) {
      const step = Math.min(dt,this.flight)*85;
      this.ray.set(this.missile.position,this.dir); this.ray.far = step;
      const hit = ship?.visible && m.arrival?.kind === 'carrier' && this.ray.intersectObject(ship,true)[0];
      const distance = hit ? hit.distance : step;
      for (; this.trail < distance; this.trail += 1.6) this.puff(this.missile.position.clone().addScaledVector(this.dir,this.trail),new THREE.Vector3(0,.45,0));
      this.trail -= distance; this.missile.position.addScaledVector(this.dir,distance); this.flight -= dt;
      if (hit && m.destroyCarrier()) {
        this.flight = 0;
        for(let i=0;i<34;i++) this.puff(hit.point,new THREE.Vector3().randomDirection().multiplyScalar(2+Math.random()*7),true);
      }
      this.missile.visible = this.flight > 0;
    }
    let count = 0;
    for (const s of this.puffs) {
      s.age += dt; if(s.age >= 1.25) continue;
      s.p.addScaledVector(s.v,dt); this.stamp.position.copy(s.p);
      this.stamp.scale.setScalar((s.blast ? 1.7 : .45)*Math.sin(Math.PI*s.age/1.25)+.025);
      this.stamp.updateMatrix(); this.smoke.setMatrixAt(count,this.stamp.matrix);
      this.smoke.setColorAt(count++,new THREE.Color(s.blast && s.age<.38 ? 0xff8e28 : 0xcac8bf));
    }
    this.smoke.count=count; this.smoke.instanceMatrix.needsUpdate=true;
    if(this.smoke.instanceColor)this.smoke.instanceColor.needsUpdate=true;
  }
}

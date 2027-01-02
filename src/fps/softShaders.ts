// t297 nothing new may stop the picture. The first time a kind of thing came into view (a new monster, its shadow, a boss, a corpse, a web) the game
// stood still while the graphics driver prepared its shader: 50 to 500 ms, some 35 times in a match that has one of everything. The driver can do
// that beside the game (KHR_parallel_shader_compile: Chrome, Edge, Safari), three.js only has to not ask for the result too early. So: what has never
// been drawn before, and whose shader isn't ready, is left out of the picture until it is, a few frames later. What has been on screen before is never
// left out. Without that extension everything is as it was.
import * as THREE from 'three';

interface Prog { isReady(): boolean; getUniforms(): unknown }
type Draw = THREE.WebGLRenderer['renderBufferDirect'];
const WAIT = { wait: true };
/** Longer than this (ms) and it is waited for after all. */
const PATIENCE = 4000;

export class SoftShaders {
  /** test hooks */ readonly stats = { on: false, made: 0, held: 0 };
  /** a picture that is kept for a long while (the wide shadows) waits for everything */ hard = false;
  private seen = new WeakSet<object>(); private shades = new WeakSet<THREE.Object3D>(); private soft = false;
  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene) {
    if (new URLSearchParams(location.search).get('softshaders') === '0' || !r.getContext().getExtension('KHR_parallel_shader_compile')) return;
    this.stats.on = true; const list = r.info.programs as unknown as Prog[] & { push: (p: Prog) => number }, draw: Draw = r.renderBufferDirect;
    // every new program passes through here before anybody asks it anything
    list.push = (p: Prog) => { const ask = p.getUniforms, born = performance.now(); let polled = -1; this.stats.made++;
      p.getUniforms = () => {
        if (this.soft && performance.now() - born < PATIENCE) { const f = r.info.render.frame; if (polled === f) throw WAIT; polled = f; if (!p.isReady()) throw WAIT; }
        p.getUniforms = ask; return ask();
      };
      return Array.prototype.push.call(list, p); };
    r.renderBufferDirect = (cam, sc, geo, mat, o, group) => {
      const shade = (sc as unknown) === null, world = sc as unknown === scene; // (shadows are drawn without a scene)
      const key = Array.isArray((o as THREE.Mesh).material) ? mat : o; if (this.hard || !shade && !world || (shade ? this.shades.has(o) : this.seen.has(key))) { draw.call(r, cam, sc, geo, mat, o, group); return; }
      this.soft = true;
      try { draw.call(r, cam, sc, geo, mat, o, group); if ((o as THREE.InstancedMesh).count === 0) return; /* (an empty pool was not on screen) */ if (shade) this.shades.add(o); else this.seen.add(key); } catch (e) { if (e !== WAIT) throw e; this.stats.held++; } finally { this.soft = false; }
    };
  }
}

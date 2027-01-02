// t297 your hands and gun in a scene of their own. They were drawn by going through the whole world a second time with other lights on (two lamps
// that shine on them alone, none of the world's torches). three.js keeps one list of lights per scene, so every frame it saw the lights change twice
// and worked out the shader of every material in the world anew: about 150 look-ups a frame, a third of the processor time of drawing, for nothing.
// The things stay where they are (children of the camera); this scene only lists them, so its light list never mixes with the world's.
import * as THREE from 'three';

export class HandsScene extends THREE.Scene {
  constructor(private world: THREE.Scene, private camera: THREE.Camera, private layer = 1) {
    super(); this.name = 'hands'; this.matrixWorldAutoUpdate = false; // (everything in it was placed while the world was drawn)
  }
  /** List what is lit and shown with the hands. Listed, not moved: an object's parent stays the world. */
  private gather() {
    const list = this.children; list.length = 0;
    for (const o of this.world.children) if (o === this.camera || (o.visible && o.layers.isEnabled(this.layer))) list.push(o);
    this.environment = this.world.environment; this.environmentIntensity = this.world.environmentIntensity; this.environmentRotation.copy(this.world.environmentRotation); this.fog = this.world.fog;
  }
  /** Draw over the finished picture of the world (`draw` does the drawing, with this scene and the camera looking at the hands' layer). */
  render(renderer: THREE.WebGLRenderer, draw: () => void) {
    const c = this.camera, sm = renderer.shadowMap, auto = sm.autoUpdate, need = sm.needsUpdate; this.gather(); c.layers.set(this.layer); sm.autoUpdate = false; sm.needsUpdate = false; // the world's shadows stand as they are
    try { draw(); } finally { c.layers.set(0); sm.autoUpdate = auto; sm.needsUpdate = need; }
  }
}

// t295 ambient occlusion without drawing the sea twice. So that no contact shadow shows through smoke or a shield in front of it, the library draws
// everything see-through two more times each frame, into two full-size pictures of their own: on these maps that was the whole sea, every frame, for
// nothing (it hides what is under it, so it takes the occlusion like solid ground does). Here only what really floats in front is drawn, once, and
// not at all while there is no such thing in view. (Clouds, spray and the like are marked `treatAsOpaque`, the library's own word for "leave it out".)
// It also cures a slip: the library hid things for its extra pictures, but a THREE.LOD shows its level again when drawn, so what stood in one counted as
// glass and never got a contact shadow (the doorway of Isla de Cabras' fort).
import * as THREE from 'three';
import type { N8AOPass } from 'n8ao';

interface Inside { transparencyRenderTargetDWFalse: THREE.WebGLRenderTarget; transparencyRenderTargetDWTrue: THREE.WebGLRenderTarget; depthCopyPass: { material: THREE.ShaderMaterial; render(r: THREE.WebGLRenderer): void }; beautyRenderTarget: THREE.WebGLRenderTarget; scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderTransparency(r: THREE.WebGLRenderer): void; setSize(w: number, h: number): void }
/** the layer they are put on while they are drawn */
const FLOATS = 30;
const BLACK = new THREE.Color(0), BALL = new THREE.Sphere(), P = new THREE.Vector3();

export function thriftyAo(ao: N8AOPass) {
  const A = ao as unknown as Inside, stats = { passes: 0, things: 0 }, fr = new THREE.Frustum(), pv = new THREE.Matrix4(), was = new THREE.Color(), list: THREE.Object3D[] = []; let clean = false;
  ao.configuration.transparencyAware = true; const size = A.setSize.bind(ao); A.setSize = (w, h) => { size(w, h); A.transparencyRenderTargetDWTrue.setSize(1, 1); clean = false; }; A.transparencyRenderTargetDWTrue.setSize(1, 1);
  /** See-through, in front of things, and big enough to matter. */
  const floats = (o: THREE.Object3D, mask: THREE.Layers) => {
    const m = o as THREE.Mesh, mt = m.material as THREE.Material & { opacity: number } | undefined; if (!mt?.transparent || mt.depthWrite || !mt.visible || mt.opacity < 0.02 || o.userData.treatAsOpaque || !o.layers.test(mask)) return false;
    if ((o as THREE.InstancedMesh).isInstancedMesh && !(o as THREE.InstancedMesh).count) return false; const d = m.geometry.drawRange.count; if (d === 0) return false; if (!o.frustumCulled) return true;
    if ((o as THREE.Sprite).isSprite) { BALL.center.setFromMatrixPosition(o.matrixWorld); BALL.radius = o.matrixWorld.getMaxScaleOnAxis(); } else { const g = m.geometry, im = o as THREE.InstancedMesh; if (im.isInstancedMesh) { if (!im.boundingSphere) im.computeBoundingSphere(); BALL.copy(im.boundingSphere!); } else { if (!g.boundingSphere) g.computeBoundingSphere(); BALL.copy(g.boundingSphere!); } BALL.applyMatrix4(o.matrixWorld); }
    if (!fr.intersectsSphere(BALL)) return false; const d2 = P.setFromMatrixPosition(A.camera.matrixWorld).distanceTo(BALL.center) - BALL.radius; return d2 < 0 || (BALL.radius / d2) * A.camera.projectionMatrix.elements[5] > 0.02; // (less than 2 % of the picture's height: a spark, a far glow)
  };
  A.renderTransparency = (r) => {
    const { scene, camera } = A; fr.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); list.length = 0;
    scene.traverseVisible((o) => { if ((o as THREE.Light).isLight) { if (o.layers.test(camera.layers)) o.layers.enable(FLOATS); /* (the same lights, or every material would be compiled anew) */ } else if (floats(o, camera.layers)) list.push(o); });
    stats.things = list.length; if (!list.length && clean) return;
    const bg = scene.background, alpha = r.getClearAlpha(), depth = r.autoClearDepth, sh = r.shadowMap.autoUpdate, auto = r.autoClear, mask = camera.layers.mask; r.getClearColor(was); scene.background = null; r.autoClearDepth = false; r.shadowMap.autoUpdate = false; r.setClearColor(BLACK, 0);
    if (!clean) { r.setRenderTarget(A.transparencyRenderTargetDWTrue); r.clear(true, true, true); }
    r.setRenderTarget(A.transparencyRenderTargetDWFalse); r.clear(true, true, true); clean = !list.length;
    if (list.length) {
      A.depthCopyPass.material.uniforms.depthTexture.value = A.beautyRenderTarget.depthTexture; A.depthCopyPass.render(r);
      for (const o of list) o.layers.enable(FLOATS); camera.layers.set(FLOATS); r.autoClear = false; r.render(scene, camera); r.autoClear = auto; camera.layers.mask = mask; for (const o of list) o.layers.disable(FLOATS); stats.passes++;
    }
    r.setClearColor(was, alpha); scene.background = bg; r.autoClearDepth = depth; r.shadowMap.autoUpdate = sh;
  };
  return stats;
}

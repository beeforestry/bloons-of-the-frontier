// t200: long-range sun shadows. The sun's own shadow box only covers ~22 m around you, so the fort walls, garitas, houses and palms
// beyond it threw no shadow and the scenery looked flat. A second, black directional light (it adds no light) keeps a wide shadow
// map of the static world; the sun's lighting code below switches to it outside the near box. The wide map is redrawn only when
// you have moved or something may have finished loading, so it costs next to nothing per frame.
import * as THREE from 'three';

const HALF = 130, SIZE = 2048, DIST = 320;

// Scenes with a single shadow light (everything outside first person) compile exactly as before.
{
  const c = THREE.ShaderChunk as unknown as Record<string, string>, src = c.lights_fragment_begin;
  const at = src.indexOf('DirectionalLight directionalLight;'), head = src.slice(0, at); let s = src.slice(at);
  const sh = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/, re = 'RE_Direct( directLight, geometryPosition';
  const m = s.match(sh), end = s.indexOf('#pragma unroll_loop_end');
  if (at > 0 && m && s.indexOf(re) > 0 && s.indexOf(re) < end) {
    s = s.replace(sh, `#if NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 0
		if ( directLight.visible && receiveShadow ) {
			vec3 bofQ = abs( vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w - 0.5 ) * 2.0;
			float bofK = smoothstep( 0.8, 0.97, max( bofQ.x, bofQ.y ) ), bofS = 1.0;
			if ( bofK < 1.0 ) bofS = getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
			if ( bofK > 0.0 ) {
				vec3 bofR = abs( vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w - 0.5 ) * 2.0;
				float bofF = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
				bofS = mix( bofS, mix( bofF, 1.0, smoothstep( 0.82, 0.98, max( bofR.x, bofR.y ) ) ), bofK );
			}
			directLight.color *= bofS;
		}
		#elif NUM_DIR_LIGHT_SHADOWS < 2
		${m[0]}
		#endif`);
    const i = s.indexOf(re), j = s.indexOf(';', i) + 1;
    s = s.slice(0, i) + `#if NUM_DIR_LIGHT_SHADOWS < 2 || UNROLLED_LOOP_INDEX != 1\n\t\t${s.slice(i, j)}\n\t\t#endif` + s.slice(j);
    c.lights_fragment_begin = head + s;
  } else console.warn('far shadows: three.js light shader changed, near shadows only');
}

export class FarShadow {
  readonly light = new THREE.DirectionalLight(0x000000, 1);
  readonly stats = { draws: 0 };
  private at = new THREE.Vector3(1e9, 0, 0); private born = performance.now(); private last = -1e9; private tiny = new THREE.WebGLRenderTarget(1, 1); private eye = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02); private none = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  private roots = new Set<THREE.Object3D>(); private only = new Set<THREE.Object3D>();
  constructor(private scene: THREE.Scene, private sun: THREE.DirectionalLight) {
    const l = this.light, s = l.shadow; l.name = 'far-shadow'; l.layers.enableAll(); l.castShadow = true;
    s.mapSize.set(SIZE, SIZE); s.autoUpdate = false; s.needsUpdate = true; s.bias = -0.0008; s.normalBias = 0.16; s.radius = 1.5;
    Object.assign(s.camera, { left: -HALF, right: HALF, top: HALF, bottom: -HALF, near: 1, far: DIST * 2 });
    scene.add(l, l.target); // after the sun: the shader expects the near box first
  }
  /** Register a static part of the world. `only`: it is there for this map alone (added to the scene here, out of sight otherwise). */
  add(o: THREE.Object3D | null | undefined, only = false) { if (!o) return; this.roots.add(o); this.last = -1e9; if (only) { this.only.add(o); o.visible = false; this.scene.add(o); } }
  drop(o: THREE.Object3D) { if (this.roots.delete(o)) this.last = -1e9; if (this.only.delete(o)) this.scene.remove(o); }
  /** Follow the eye in big steps; redraw every few seconds at first (models are still arriving), rarely later. */
  place(eye: THREE.Vector3, dir: THREE.Vector3) {
    const l = this.light; if (!l.castShadow) return;
    if (new URLSearchParams(location.search).get('farsh') === '0') { this.off(); return; } // comparison pictures
    const now = performance.now(), age = now - this.born, wait = age < 40000 ? 3000 : 25000, moved = Math.hypot(eye.x - this.at.x, eye.z - this.at.z) > 18;
    if (!moved && now - this.last < wait) return;
    if (moved) this.at.set(eye.x, eye.y, eye.z);
    l.target.position.copy(this.at); l.position.copy(this.at).addScaledVector(dir, DIST); l.target.updateMatrixWorld(); l.updateMatrixWorld();
    this.last = now; l.shadow.needsUpdate = true;
  }
  /** Draw the wide map if it is due: a pass that draws nothing on screen, with every moving caster switched off for it. */
  draw(renderer: THREE.WebGLRenderer) {
    const l = this.light, sh = l.shadow; if (!l.castShadow || !sh.needsUpdate || !renderer.shadowMap.enabled) return;
    const hidden: THREE.Object3D[] = [], sun = this.sun.shadow, scene = this.scene;
    const walk = (o: THREE.Object3D) => { if (this.roots.has(o)) return; if (o.castShadow && !(o as THREE.Light).isLight) { o.castShadow = false; hidden.push(o); } for (const c of o.children) walk(c); };
    walk(scene); for (const o of this.only) o.visible = true;
    const bg = scene.background, om = scene.overrideMaterial, rt = renderer.getRenderTarget(), auto = sun.autoUpdate;
    scene.background = null; scene.overrideMaterial = this.none; sun.autoUpdate = false;
    try { renderer.setRenderTarget(this.tiny); renderer.render(scene, this.eye); this.stats.draws++; }
    finally { renderer.setRenderTarget(rt); scene.background = bg; scene.overrideMaterial = om; sun.autoUpdate = auto; for (const o of hidden) o.castShadow = true; for (const o of this.only) o.visible = false; sh.needsUpdate = false; }
  }
  off() { this.light.castShadow = false; this.light.visible = false; }
  dispose() { this.light.dispose(); this.tiny.dispose(); this.none.dispose(); }
}

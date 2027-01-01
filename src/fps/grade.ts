// AAA look pass for first person: a film-style colour grade, aerial perspective and (high only) a lens pass.
//
// - Grade (high + medium): folded into the tone-mapping step as three's CustomToneMapping = ACES filmic + split-tone
//   (cool shadows / warm highlights) + a mild S-curve + saturation, tuned per lighting mode (day, dusk, night, war).
//   On medium the materials apply it while they draw (no extra pass); on high the final LookPass applies it once.
// - Aerial perspective (high + medium): three's linear fog keeps its tuned distances, but its colour now leans warm
//   toward the sun and cool away from it, it is denser low down and thinner up high (fort tops and the skyline read
//   against the haze), and real-scale maps get a faint long-range haze so the far fort and city read with depth.
// - Lens (high): vignette, film grain (also dithers sky banding) and chromatic aberration only toward the edges,
//   all in the one final pass that already did tone mapping + sRGB (replaces OutputPass, no extra pass).
//   Medium gets a CSS vignette (composited, no GPU pass). Low: none of this (plain ACES, stock fog).
//
// URL toggles: ?grade=0 (all off: old look), ?lens=0 (no vignette/grain/CA), ?aerial=0 (stock fog).
// The patched shader chunks are global to three.js, so uninstall() restores them when first person exits.
import * as THREE from 'three';
import { lutTexture, LUT_GLSL } from './lut';
import type { FilmLook } from '../ui/gfx';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export type LookMode = 'day' | 'dusk' | 'night' | 'war' | 'morning' | 'sunset';
type V3 = [number, number, number];
interface Grade { shadow: V3; high: V3; contrast: number; sat: number; lift: number }
interface Aerial { toward: V3; away: V3; lobe: number; hLow: number; hHigh: number; hScale: number }

// Split-tone offsets are in display (gamma) space, applied by luma: shadow tint fades out by mid-grey, highlight tint fades in.
const GRADES: Record<LookMode, Grade> = {
  day: { shadow: [-0.016, 0.0, 0.02], high: [0.026, 0.012, -0.018], contrast: 0.2, sat: 1.06, lift: 0.0 },
  dusk: { shadow: [-0.02, 0.004, 0.028], high: [0.036, 0.012, -0.028], contrast: 0.2, sat: 1.06, lift: 0.0 },
  morning: { shadow: [-0.018, 0.002, 0.026], high: [0.028, 0.014, -0.016], contrast: 0.16, sat: 1.05, lift: 0.004 },
  sunset: { shadow: [-0.006, -0.004, 0.03], high: [0.042, 0.01, -0.034], contrast: 0.24, sat: 1.1, lift: 0.0 },
  night: { shadow: [-0.006, 0.0, 0.018], high: [0.004, 0.004, 0.012], contrast: 0.1, sat: 0.92, lift: 0.006 },
  war: { shadow: [-0.006, 0.0, 0.01], high: [0.024, 0.01, -0.02], contrast: 0.2, sat: 0.94, lift: 0.0 },
};
const AERIALS: Record<LookMode, Aerial> = {
  day: { toward: [1.14, 1.04, 0.88], away: [0.95, 0.99, 1.05], lobe: 5, hLow: 1.12, hHigh: 0.78, hScale: 45 },
  dusk: { toward: [1.24, 1.03, 0.8], away: [0.9, 0.97, 1.08], lobe: 4, hLow: 1.15, hHigh: 0.76, hScale: 45 },
  morning: { toward: [1.2, 1.06, 0.88], away: [0.9, 0.98, 1.1], lobe: 4, hLow: 1.25, hHigh: 0.7, hScale: 32 },
  sunset: { toward: [1.34, 0.98, 0.7], away: [0.84, 0.9, 1.12], lobe: 3.5, hLow: 1.2, hHigh: 0.72, hScale: 45 },
  night: { toward: [1.1, 1.12, 1.2], away: [0.92, 0.95, 1.0], lobe: 8, hLow: 1.18, hHigh: 0.8, hScale: 30 },
  war: { toward: [1.16, 1.02, 0.84], away: [0.94, 0.97, 1.02], lobe: 4, hLow: 1.1, hHigh: 0.85, hScale: 30 },
};

const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(+x.toFixed(4)));
const v3 = (v: V3 | THREE.Vector3) => (Array.isArray(v) ? `vec3(${v.map(f).join(', ')})` : `vec3(${f(v.x)}, ${f(v.y)}, ${f(v.z)})`);

function gradeGlsl(g: Grade) {
  return /* glsl */`
vec3 CustomToneMapping( vec3 color ) {
	vec3 c = clamp( ACESFilmicToneMapping( color ), 0.0, 1.0 );
	c = sqrt( c ); // grade in a perceptual (gamma 2) space: sqrt/square are cheaper than pow on phones
	float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c += ${v3(g.shadow)} * ( 1.0 - smoothstep( 0.0, 0.5, l ) ) + ${v3(g.high)} * smoothstep( 0.45, 1.0, l );
	c = mix( c, c * c * ( 3.0 - 2.0 * c ), ${f(g.contrast)} ); // gentle filmic S-curve
	l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c = mix( vec3( l ), c, ${f(g.sat)} );
	c = ${f(g.lift)} + c * ${f(1 - g.lift)};
	c = clamp( c, 0.0, 1.0 ); return c * c;
}`;
}

function aerialChunks(a: Aerial, sun: THREE.Vector3, haze: number) {
  const s = sun.clone().normalize();
  return {
    fog_pars_vertex: `#ifdef USE_FOG\n\tvarying float vFogDepth;\n\tvarying vec3 vFogW;\n#endif\n`,
    fog_vertex: `#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\tvFogW = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;\n#endif\n`,
    fog_pars_fragment: `#ifdef USE_FOG\n\tuniform vec3 fogColor;\n\tvarying float vFogDepth;\n\tvarying vec3 vFogW;\n\t#ifdef FOG_EXP2\n\t\tuniform float fogDensity;\n\t#else\n\t\tuniform float fogNear;\n\t\tuniform float fogFar;\n\t#endif\n#endif\n`,
    fog_fragment: /* glsl */`
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	{
		vec3 bofV = vFogW / max( length( vFogW ), 1e-3 );
		float bofS = max( dot( bofV, ${v3(s)} ), 0.0 ); bofS = pow( bofS, ${f(a.lobe)} );
		float bofHy = cameraPosition.y + vFogW.y; // world height of this fragment
		float bofHf = mix( ${f(a.hLow)}, ${f(a.hHigh)}, smoothstep( 0.0, ${f(a.hScale)}, bofHy ) );
		float bofHaze = ${f(haze)} * ( 1.0 - exp( - vFogDepth * 0.0035 ) );
		fogFactor = clamp( 1.0 - ( 1.0 - fogFactor ) * ( 1.0 - bofHaze ), 0.0, 1.0 );
		fogFactor = clamp( fogFactor * bofHf, 0.0, 1.0 );
		vec3 bofCol = fogColor * mix( ${v3(a.away)}, ${v3(a.toward)}, bofS );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, bofCol, fogFactor );
	}
#endif
`,
  };
}

const KEYS = ['tonemapping_pars_fragment', 'fog_pars_vertex', 'fog_vertex', 'fog_pars_fragment', 'fog_fragment'] as const;
type Key = (typeof KEYS)[number];
const chunks = THREE.ShaderChunk as unknown as Record<Key, string>;
let saved: Record<Key, string> | null = null;
let owner: object | null = null;

const q = () => new URLSearchParams(location.search);

/** Final pass on high: (bloomed HDR) -> optional edge CA -> ACES + grade -> sRGB -> vignette + grain. Replaces OutputPass. */
export class LookPass extends Pass {
  uniforms: Record<string, THREE.IUniform>; material: THREE.RawShaderMaterial; fsQuad: FullScreenQuad;
  constructor(lens: boolean, graded: boolean, private lut: THREE.DataTexture | null = null) {
    super();
    this.uniforms = { tDiffuse: { value: null }, tLut: { value: lut }, toneMappingExposure: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uVig: { value: lens ? 0.34 : 0 }, uGrain: { value: lens ? 0.022 : 0 }, uCA: { value: lens ? 0.0045 : 0 } };
    this.material = new THREE.RawShaderMaterial({
      name: 'LookPass', uniforms: this.uniforms, depthTest: false, depthWrite: false,
      defines: { ...(graded ? { BOF_GRADED: '' } : {}), ...(lut ? { BOF_LUT: '' } : {}) },
      vertexShader: /* glsl */`precision highp float; uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix; attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
      fragmentShader: /* glsl */`precision highp float;
uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTime, uVig, uGrain, uCA;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;
#ifdef BOF_LUT
uniform sampler2D tLut;${LUT_GLSL}
#endif
void main() {
	vec2 d = vUv - 0.5; float r2 = dot( d, d );
	vec4 c = texture2D( tDiffuse, vUv );
	if ( uCA > 0.0 && r2 > 0.04 ) { // lateral CA only toward the edges; the centre (crosshair) stays sharp
		vec2 o = d * ( r2 - 0.04 ) * uCA * 4.0;
		c.r = texture2D( tDiffuse, vUv - o ).r; c.b = texture2D( tDiffuse, vUv + o ).b;
	}
	#ifdef BOF_GRADED
		c.rgb = CustomToneMapping( c.rgb );
	#else
		c.rgb = ACESFilmicToneMapping( c.rgb );
	#endif
	c = sRGBTransferOETF( c );
	#ifdef BOF_LUT
		c.rgb = lutAt( tLut, c.rgb );
	#endif
	vec2 da = d * vec2( uRes.x / uRes.y, 1.0 ) * 0.84;
	c.rgb *= 1.0 - uVig * pow( clamp( length( da ) / 0.8, 0.0, 1.0 ), 2.6 );
	float h = fract( sin( dot( gl_FragCoord.xy + fract( uTime * 7.31 ) * 97.0, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
	float l = dot( c.rgb, vec3( 0.299, 0.587, 0.114 ) );
	c.rgb += ( h - 0.5 ) * uGrain * ( 1.0 - 0.6 * abs( l * 2.0 - 1.0 ) );
	gl_FragColor = vec4( c.rgb, 1.0 );
}`,
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }
  setSize(w: number, h: number) { (this.uniforms.uRes.value as THREE.Vector2).set(w, h); }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.uniforms.tDiffuse.value = readBuffer.texture; this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    this.uniforms.uTime.value = (performance.now() / 1000) % 1000;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); if (!this.renderToScreen && this.clear) renderer.clear();
    this.fsQuad.render(renderer);
  }
  dispose() { this.lut?.dispose(); this.material.dispose(); this.fsQuad.dispose(); }
}

export interface LookInfo { on: boolean; mode: LookMode; grade: boolean; aerial: boolean; lens: boolean; vignette: 'pass' | 'css' | 'none' }

/** First-person look controller. Call install() once the lights/sky/fog are built (sun direction final) and before the first render. */
export class Look {
  info: LookInfo;
  private css: HTMLDivElement | null = null;
  constructor(private renderer: THREE.WebGLRenderer, mode: LookMode, quality: 'high' | 'medium' | 'low', sun: THREE.Vector3, opts: { haze: number; root: HTMLElement; grade?: boolean; lens?: boolean }) {
    const p = q(), off = p.get('grade') === '0' || quality === 'low' || opts.grade === false, lens = opts.lens !== false && p.get('lens') !== '0';
    this.info = { on: !off, mode, grade: !off, aerial: !off && p.get('aerial') !== '0', lens: quality === 'high' && lens, vignette: 'none' };
    if (off) { if (quality === 'medium' && opts.grade === false && lens) this.cssVignette(opts.root); return; }
    if (owner) uninstallChunks(); // a previous session never exited cleanly
    saved = Object.fromEntries(KEYS.map((k) => [k, chunks[k]])) as Record<Key, string>; owner = this;
    chunks.tonemapping_pars_fragment = saved.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/, gradeGlsl(GRADES[mode]));
    if (this.info.aerial) Object.assign(chunks, aerialChunks(AERIALS[mode], sun, opts.haze));
    renderer.toneMapping = THREE.CustomToneMapping;
    if (quality === 'high') this.info.vignette = this.info.lens ? 'pass' : 'none';
    else if (opts.lens !== false && p.get('lens') !== '0') this.cssVignette(opts.root);
  }
  /** The composer's final pass on high (tone mapping, grade, lens). */
  pass(look: FilmLook = 'natural') { return new LookPass(this.info.lens, this.info.grade, lutTexture(look)); }
  /** Slow frames dropped the post pipeline: the materials take over the grade; keep the lens vignette cheap (CSS). */
  dropPost(root: HTMLElement) { if (this.info.vignette === 'pass') this.cssVignette(root); this.info.lens = false; }
  /** Slow frames dropped to low: plain ACES (materials are recompiled by the caller), no vignette. */
  dropToLow() { if (!this.info.on) return; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.info.grade = false; this.css?.remove(); this.css = null; this.info.vignette = 'none'; }
  private cssVignette(root: HTMLElement) {
    if (this.css) return;
    const d = document.createElement('div'); d.className = 'ps-vignette';
    d.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 75% 70% at 50% 50%,rgba(0,0,0,0) 58%,rgba(8,6,4,.3) 100%)';
    const cv = root.querySelector('canvas.p3d'); if (cv?.nextSibling) root.insertBefore(d, cv.nextSibling); else root.appendChild(d);
    this.css = d; this.info.vignette = 'css';
  }
  dispose() { this.css?.remove(); this.css = null; if (owner === this) uninstallChunks(); }
}
function uninstallChunks() { if (saved) Object.assign(chunks, saved); saved = null; owner = null; }

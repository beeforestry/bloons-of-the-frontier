// t259 the camera's own effects on High and Ultra, between the world and the weapon in your hands (so the gun stays sharp):
//  - God rays: sunlight scattered in the air, screen space. A half-size buffer marches from every pixel towards the sun and counts how much open
//    sky it passes, so towers, palms and the fort's edges cut dark shafts into the glow. Strength and colour follow the sun through the day.
//  - Depth of field: only while you aim down the sights (and for cinematics through `focus`). What the sights rest on is sharp, what is right in
//    front of you and far behind it goes soft.
//  - Motion blur: from how the camera turned since the last frame. Off unless switched on.
// Nothing is drawn when none of them has anything to do.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const RAYS = /* glsl */`
varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform vec2 uSunUv; uniform float uAspect, uHasDepth;
void main() {
  vec2 to = uSunUv - vUv, st = to * 0.92 / 26.0, uv = vUv; float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), sum = 0.0, w = 1.0;
  uv += st * ign;
  for ( int i = 0; i < 26; i ++ ) {
    if ( uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 ) {
      float l = dot( min( texture2D( tDiffuse, uv ).rgb, vec3( 1.5 ) ), vec3( 0.2126, 0.7152, 0.0722 ) ), open = uHasDepth > 0.5 ? step( 0.99999, texture2D( tDepth, uv ).r ) : smoothstep( 0.55, 0.95, l );
      vec2 d = ( uSunUv - uv ) * vec2( uAspect, 1.0 ); sum += open * l * exp( - dot( d, d ) * 3.2 ) * w;
    }
    uv += st; w *= 0.975;
  }
  gl_FragColor = vec4( vec3( sum / 26.0 ), 1.0 );
}`;
const MAIN = /* glsl */`
varying vec2 vUv; uniform sampler2D tDiffuse, tDepth, tRays; uniform vec3 uRayCol; uniform float uRay, uHasDepth, uDof, uFocus, uNear, uFar, uAspect, uShut; uniform mat4 uBack; uniform vec2 uPx;
float dist( vec2 uv ) { float z = texture2D( tDepth, uv ).r * 2.0 - 1.0; return 2.0 * uNear * uFar / ( uFar + uNear - z * ( uFar - uNear ) ); }
float soft( float z, float f ) { return clamp( ( z < f ? ( f / max( z, 0.05 ) - 1.0 ) * 0.5 : ( 1.0 - f / z ) * 0.75 - 0.3 ), 0.0, 1.0 ); }
void main() {
  float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); vec4 c = texture2D( tDiffuse, vUv ); vec2 vel = vec2( 0.0 );
  if ( uShut > 0.0 ) { vec4 p = uBack * vec4( vUv * 2.0 - 1.0, 1.0, 1.0 ); vel = ( vUv - ( p.xy / p.w * 0.5 + 0.5 ) ) * uShut; float m = length( vel ); vel *= min( 1.0, 0.045 / max( m, 1e-5 ) ); }
  if ( dot( vel, vel ) > 1e-6 ) {
    vec3 s = vec3( 0.0 ); for ( int i = 0; i < 8; i ++ ) s += texture2D( tDiffuse, clamp( vUv + vel * ( ( float( i ) + ign ) / 8.0 - 0.5 ), 0.001, 0.999 ) ).rgb; c.rgb = s / 8.0;
  } else if ( uDof > 0.001 && uHasDepth > 0.5 ) {
    float f = uFocus > 0.0 ? uFocus : clamp( min( dist( vec2( 0.5 ) ), min( dist( vec2( 0.49, 0.5 ) ), dist( vec2( 0.51, 0.5 ) ) ) ), 1.5, 220.0 ), k = soft( dist( vUv ), f ) * uDof;
    if ( k > 0.02 ) {
      vec3 s = c.rgb; float n = 1.0; // a disc on the golden angle; sharp things in front of a soft background don't bleed into it
      for ( int i = 1; i < 14; i ++ ) { float a = float( i ) * 2.39996 + ign * 6.2832, r = sqrt( float( i ) / 14.0 ) * k * 0.0085; vec2 q = vUv + vec2( cos( a ) / uAspect, sin( a ) ) * r; float w = 0.05 + soft( dist( q ), f ); s += min( texture2D( tDiffuse, q ).rgb, vec3( 6.0 ) ) * w; n += w; }
      c.rgb = s / n;
    }
  }
  if ( uRay > 0.0 ) { // four taps smooth the half-size buffer's dither
    float r = ( texture2D( tRays, vUv + uPx * vec2( 1.0, 0.4 ) ).r + texture2D( tRays, vUv + uPx * vec2( - 0.4, 1.0 ) ).r + texture2D( tRays, vUv + uPx * vec2( - 1.0, - 0.4 ) ).r + texture2D( tRays, vUv + uPx * vec2( 0.4, - 1.0 ) ).r ) * 0.25;
    c.rgb += uRayCol * r * uRay;
  }
  gl_FragColor = c;
}`;

export interface CineOpts { rays: boolean; dof: boolean; motion: boolean; /** ambient occlusion's depth picture, when there is one */ depth: () => THREE.Texture | null; sun: THREE.Vector3; colour: THREE.Color; strength: () => number }
export class CinePass extends Pass {
  /** 0..1 how soft things out of focus get; metres to what is in focus (0 = whatever is in the middle of the screen) */
  dof = 0; focus = 0;
  readonly info = { ray: 0, dof: 0, blur: 0 };
  private half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); private black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private rays: THREE.ShaderMaterial; private main: THREE.ShaderMaterial; private quad: FullScreenQuad; private last = new THREE.Matrix4(); private seen = false; private m = new THREE.Matrix4(); private r = new THREE.Matrix4(); private v = new THREE.Vector3(); private f = new THREE.Vector3();
  constructor(private cam: THREE.PerspectiveCamera, private o: CineOpts) {
    super(); this.black.needsUpdate = true;
    const mat = (name: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ name, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.rays = mat('GodRays', RAYS, { tDiffuse: { value: null }, tDepth: { value: null }, uSunUv: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uHasDepth: { value: 0 } });
    this.main = mat('Cine', MAIN, { tDiffuse: { value: null }, tDepth: { value: null }, tRays: { value: this.half.texture }, uRayCol: { value: o.colour }, uRay: { value: 0 }, uHasDepth: { value: 0 }, uDof: { value: 0 }, uFocus: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uAspect: { value: 1 }, uShut: { value: 0 }, uBack: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } });
    this.quad = new FullScreenQuad(this.main);
  }
  setSize(w: number, h: number) { const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.half.setSize(a, b); (this.main.uniforms.uPx.value as THREE.Vector2).set(0.75 / a, 0.75 / b); }
  render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const { cam, o } = this, M = this.main.uniforms, R = this.rays.uniforms, depth = o.depth(); this.needsSwap = false; cam.getWorldDirection(this.f);
    // the turn of the camera only: a step sideways would need every object's own speed
    this.r.extractRotation(cam.matrixWorld).invert(); this.m.multiplyMatrices(cam.projectionMatrix, this.r); let shut = 0;
    if (o.motion && this.seen) { (M.uBack.value as THREE.Matrix4).copy(this.m).invert().premultiply(this.last); shut = 0.5; } this.last.copy(this.m); this.seen = true;
    const face = this.f.dot(o.sun), ray = o.rays && o.sun.y > 0.01 ? o.strength() * THREE.MathUtils.smoothstep(face, 0.25, 0.7) : 0, dof = o.dof && depth ? this.dof : 0;
    Object.assign(this.info, { ray: +ray.toFixed(3), dof: +dof.toFixed(3), blur: shut }); if (!ray && dof < 0.01 && !shut) return;
    for (const u of [M, R]) { u.tDiffuse.value = read.texture; u.tDepth.value = depth ?? this.black; u.uHasDepth.value = depth ? 1 : 0; u.uAspect.value = cam.aspect; }
    if (ray) { this.v.setFromMatrixPosition(cam.matrixWorld).addScaledVector(o.sun, cam.far * 0.5).project(cam); (R.uSunUv.value as THREE.Vector2).set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5); this.quad.material = this.rays; renderer.setRenderTarget(this.half); this.quad.render(renderer); }
    M.uRay.value = ray; M.uDof.value = dof; M.uFocus.value = this.focus; M.uNear.value = cam.near; M.uFar.value = cam.far; M.uShut.value = shut;
    this.quad.material = this.main; renderer.setRenderTarget(write); this.quad.render(renderer); this.needsSwap = true;
  }
  dispose() { this.half.dispose(); this.black.dispose(); this.rays.dispose(); this.main.dispose(); this.quad.dispose(); }
}

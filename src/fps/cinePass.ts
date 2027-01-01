// t259 the camera's own effects on High and Ultra, between the world and the weapon in your hands (so the gun stays sharp):
//  - God rays: sunlight scattered in the air, screen space. A half-size buffer marches from every pixel towards the sun and counts how much open
//    sky it passes, so towers, palms and the fort's edges cut dark shafts into the glow. Strength and colour follow the sun through the day.
//  - Depth of field: only while you aim down the sights (and for cinematics through `focus`). What the sights rest on is sharp, what is right in
//    front of you and far behind it goes soft.
//  - Motion blur: from how the camera turned since the last frame. Off unless switched on.
//  - Mist and lamp light in the air (mist.ts), joined to the picture with the depth in mind so it doesn't bleed over edges.
//  - Puddles that mirror what stands round them (t281, screen-space reflections): the ground writes how much of a puddle a pixel is into alpha;
//    from there a ray is walked through the depth picture. Where it meets nothing, the sky that the ground's own shader put there stays.
// Nothing is drawn when none of them has anything to do.
import * as THREE from 'three';
import { MIST, MIST_FRAG, type MistSource } from './mist';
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
varying vec2 vUv; uniform sampler2D tDiffuse, tDepth, tRays, tMist; uniform float uMist, uSsr, uT; uniform mat4 uVP, uInvVP; uniform vec3 uEyeP, uHorP, uZenP; uniform vec2 uHalf; uniform vec3 uRayCol; uniform float uRay, uHasDepth, uDof, uFocus, uNear, uFar, uAspect, uShut; uniform mat4 uBack; uniform vec2 uPx;
float dist( vec2 uv ) { float z = texture2D( tDepth, uv ).r * 2.0 - 1.0; return 2.0 * uNear * uFar / ( uFar + uNear - z * ( uFar - uNear ) ); }
float soft( float z, float f ) { return clamp( ( z < f ? ( f / max( z, 0.05 ) - 1.0 ) * 0.5 : ( 1.0 - f / z ) * 0.75 - 0.3 ), 0.0, 1.0 ); }
vec3 at3( vec2 u ) { vec4 w = uInvVP * vec4( u * 2.0 - 1.0, texture2D( tDepth, u ).r * 2.0 - 1.0, 1.0 ); return w.xyz / w.w; }
vec3 ssr( vec3 c, float p, float ign ) {
  float d = texture2D( tDepth, vUv ).r; if ( d > 0.99999 ) return c; vec3 P = at3( vUv ), V = normalize( P - uEyeP ), up = normalize( cross( at3( vUv + vec2( 0.0, uHalf.y ) ) - P, at3( vUv + vec2( uHalf.x, 0.0 ) ) - P ) );
  if ( abs( up.y ) < 0.93 ) return c; // (blades of grass leave part of their alpha behind too: only level ground is a puddle)
  vec3 N = normalize( vec3( sin( P.x * 9.0 + uT * 1.7 ) + sin( P.z * 7.0 - uT * 1.3 + P.x * 4.0 ), 130.0, cos( P.z * 8.0 + uT * 1.5 ) + sin( P.x * 6.0 + uT ) ) ), R = reflect( V, N ); if ( R.y < 0.01 ) return c;
  float a = 0.0, b = 0.0, hit = 0.0; vec2 uv = vUv;
  for ( int i = 0; i < 26; i ++ ) { // each step a little longer: fine at the water's edge, 140 m at the end
    float k = ( float( i ) + ign ) / 26.0; a = b; b = 0.06 + 4.0 * k + 136.0 * k * k * k * k; vec4 q = uVP * vec4( P + R * b, 1.0 ); if ( q.w < 0.1 ) break; uv = q.xy / q.w * 0.5 + 0.5; if ( uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 ) break;
    float s = dist( uv ), gap = q.w - s; if ( gap > 0.02 && gap < 0.35 + min( ( b - a ) * 1.3, 14.0 ) ) { hit = 1.0; break; }
  }
  if ( hit < 0.5 ) return c;
  for ( int i = 0; i < 5; i ++ ) { float m = ( a + b ) * 0.5; vec4 q = uVP * vec4( P + R * m, 1.0 ); vec2 u = q.xy / q.w * 0.5 + 0.5; if ( q.w > dist( u ) + 0.02 ) { b = m; uv = u; } else a = m; }
  vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.08 ), uv ) * smoothstep( vec2( 0.0 ), vec2( 0.08 ), 1.0 - uv ); float F = 0.03 + 0.77 * pow( 1.0 - max( - V.y, 0.0 ), 4.0 ), k = p * e.x * e.y;
  const vec3 L = vec3( 0.2126, 0.7152, 0.0722 ); float l = dot( c, L ), sky = dot( mix( uHorP, uZenP, pow( R.y, 0.55 ) ), L ) * F * p; // the sky goes out by brightness, not by colour: what is left must not turn red
  return mix( c, mix( vec3( l ), c, 0.5 ) * clamp( 1.0 - sky / max( l, 1e-3 ), 0.2, 1.0 ) + min( texture2D( tDiffuse, uv ).rgb, vec3( 6.0 ) ) * F * p, k );
}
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
  if ( uSsr > 0.5 ) { float p = ( 1.0 - texture2D( tDiffuse, vUv ).a ) * 2.0; if ( p > 0.04 && p < 1.05 ) c.rgb = ssr( c.rgb, min( p, 1.0 ), ign ); }
  if ( uMist > 0.5 ) { // the half-size buffer's four nearest, those at this pixel's depth counting most
    vec2 g = vUv / uHalf - 0.5, b = floor( g ), f = g - b; float z = dist( vUv ), W = 1e-4; vec4 m = vec4( 0.0, 0.0, 0.0, 1e-4 );
    for ( int i = 0; i < 4; i ++ ) { vec2 o = vec2( float( i & 1 ), float( i >> 1 ) ), q = ( b + o + 0.5 ) * uHalf, k = mix( 1.0 - f, f, o ); float w = ( k.x * k.y + 0.02 ) / ( 0.02 + abs( dist( q ) - z ) / max( z, 0.1 ) ); m += texture2D( tMist, q ) * w; W += w; }
    m /= W; c.rgb = c.rgb * m.a + m.rgb;
  }
  if ( uRay > 0.0 ) { // four taps smooth the half-size buffer's dither
    float r = ( texture2D( tRays, vUv + uPx * vec2( 1.0, 0.4 ) ).r + texture2D( tRays, vUv + uPx * vec2( - 0.4, 1.0 ) ).r + texture2D( tRays, vUv + uPx * vec2( - 1.0, - 0.4 ) ).r + texture2D( tRays, vUv + uPx * vec2( 0.4, - 1.0 ) ).r ) * 0.25;
    c.rgb += uRayCol * r * uRay;
  }
  gl_FragColor = vec4( c.rgb, 1.0 );
}`;

export interface CineOpts { rays: boolean; dof: boolean; motion: boolean; /** ambient occlusion's depth picture, when there is one */ depth: () => THREE.Texture | null; sun: THREE.Vector3; colour: THREE.Color; strength: () => number; mist?: MistSource | null; /** puddles mirror the world while this says so */ puddles?: { on: () => boolean; hor: THREE.Color; zen: THREE.Color } | null }
export class CinePass extends Pass {
  /** 0..1 how soft things out of focus get; metres to what is in focus (0 = whatever is in the middle of the screen) */
  dof = 0; focus = 0;
  readonly info = { ray: 0, dof: 0, blur: 0, mist: 0, lamps: 0, ssr: 0 };
  private half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); private black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private air: THREE.WebGLRenderTarget | null = null; private mist: THREE.ShaderMaterial | null = null; private t0 = performance.now(); private rays: THREE.ShaderMaterial; private main: THREE.ShaderMaterial; private quad: FullScreenQuad; private last = new THREE.Matrix4(); private seen = false; private m = new THREE.Matrix4(); private r = new THREE.Matrix4(); private v = new THREE.Vector3(); private f = new THREE.Vector3();
  constructor(private cam: THREE.PerspectiveCamera, private o: CineOpts) {
    super(); this.black.needsUpdate = true;
    const mat = (name: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ name, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.rays = mat('GodRays', RAYS, { tDiffuse: { value: null }, tDepth: { value: null }, uSunUv: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uHasDepth: { value: 0 } });
    this.main = mat('Cine', MAIN, { tDiffuse: { value: null }, tDepth: { value: null }, tRays: { value: this.half.texture }, tMist: { value: null }, uSsr: { value: 0 }, uT: { value: 0 }, uVP: { value: new THREE.Matrix4() }, uInvVP: { value: new THREE.Matrix4() }, uEyeP: { value: new THREE.Vector3() }, uHorP: { value: o.puddles?.hor ?? new THREE.Color() }, uZenP: { value: o.puddles?.zen ?? new THREE.Color() }, uMist: { value: 0 }, uHalf: { value: new THREE.Vector2(1, 1) }, uRayCol: { value: o.colour }, uRay: { value: 0 }, uHasDepth: { value: 0 }, uDof: { value: 0 }, uFocus: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uAspect: { value: 1 }, uShut: { value: 0 }, uBack: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } });
    if (o.mist) {
      this.air = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.main.uniforms.tMist.value = this.air.texture;
      this.mist = mat('Mist', MIST_FRAG, { tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uSunCol: { value: o.colour }, uSun: { value: o.sun }, uTime: { value: 0 }, uGround: { value: 0 }, uSea: { value: o.mist.sea }, uAmt: { value: 0 }, uLampK: { value: 0 }, uLampCol: { value: new THREE.Color(0xffa050) }, uLamp: { value: Array.from({ length: MIST.lamps }, () => new THREE.Vector4()) } });
    }
    this.quad = new FullScreenQuad(this.main);
  }
  setSize(w: number, h: number) { const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.half.setSize(a, b); this.air?.setSize(a, b); (this.main.uniforms.uHalf.value as THREE.Vector2).set(1 / a, 1 / b); (this.main.uniforms.uPx.value as THREE.Vector2).set(0.75 / a, 0.75 / b); }
  render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const { cam, o } = this, M = this.main.uniforms, R = this.rays.uniforms, depth = o.depth(); this.needsSwap = false; cam.getWorldDirection(this.f);
    // the turn of the camera only: a step sideways would need every object's own speed
    this.r.extractRotation(cam.matrixWorld).invert(); this.m.multiplyMatrices(cam.projectionMatrix, this.r); let shut = 0;
    if (o.motion && this.seen) { (M.uBack.value as THREE.Matrix4).copy(this.m).invert().premultiply(this.last); shut = 0.5; } this.last.copy(this.m); this.seen = true;
    const face = this.f.dot(o.sun), ray = o.rays && o.sun.y > 0.01 ? o.strength() * THREE.MathUtils.smoothstep(face, 0.25, 0.7) : 0, dof = o.dof && depth ? this.dof : 0;
    const amt = o.mist && depth ? o.mist.amount() : 0, lit = o.mist && depth ? o.mist.lights(cam.position) : null, air = amt > 0.01 || (!!lit && lit.k > 0.01 && lit.l.length > 0);
    const ssr = !!depth && !!o.puddles?.on();
    Object.assign(this.info, { ray: +ray.toFixed(3), dof: +dof.toFixed(3), blur: shut, mist: +amt.toFixed(3), lamps: lit && lit.k > 0.01 ? lit.l.length : 0, ssr: ssr ? 1 : 0 }); if (!ray && dof < 0.01 && !shut && !air && !ssr) return;
    for (const u of [M, R]) { u.tDiffuse.value = read.texture; u.tDepth.value = depth ?? this.black; u.uHasDepth.value = depth ? 1 : 0; u.uAspect.value = cam.aspect; }
    if (ray) { this.v.setFromMatrixPosition(cam.matrixWorld).addScaledVector(o.sun, cam.far * 0.5).project(cam); (R.uSunUv.value as THREE.Vector2).set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5); this.quad.material = this.rays; renderer.setRenderTarget(this.half); this.quad.render(renderer); }
    if (air && this.mist && this.air) {
      const A = this.mist.uniforms; A.tDepth.value = depth; (A.uInv.value as THREE.Matrix4).copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); (A.uEye.value as THREE.Vector3).setFromMatrixPosition(cam.matrixWorld); (A.uCol.value as THREE.Color).copy(o.mist!.colour());
      A.uTime.value = ((performance.now() - this.t0) / 1000) % 3600; A.uGround.value = o.mist!.ground(); A.uAmt.value = amt; A.uLampK.value = lit!.k; (A.uLamp.value as THREE.Vector4[]).forEach((v, i) => { const l = lit!.l[i]; if (l) v.set(l.p.x, l.p.y, l.p.z, l.power); else v.set(0, 0, 0, 0); });
      this.quad.material = this.mist; renderer.setRenderTarget(this.air); this.quad.render(renderer);
    }
    M.uSsr.value = ssr ? 1 : 0; if (ssr) { (M.uInvVP.value as THREE.Matrix4).copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); (M.uVP.value as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); (M.uEyeP.value as THREE.Vector3).setFromMatrixPosition(cam.matrixWorld); M.uT.value = ((performance.now() - this.t0) / 1000) % 628; }
    M.uMist.value = air ? 1 : 0; M.uRay.value = ray; M.uDof.value = dof; M.uFocus.value = this.focus; M.uNear.value = cam.near; M.uFar.value = cam.far; M.uShut.value = shut;
    this.quad.material = this.main; renderer.setRenderTarget(write); this.quad.render(renderer); this.needsSwap = true;
  }
  dispose() { this.air?.dispose(); this.mist?.dispose(); this.half.dispose(); this.black.dispose(); this.rays.dispose(); this.main.dispose(); this.quad.dispose(); }
}

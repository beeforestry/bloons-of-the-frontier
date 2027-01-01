// t279 volumetric mist and lamp light in the air, drawn into the camera pass's half-size buffer (cinePass.ts):
//  - Mist: a short march from the eye to whatever the pixel shows. It is thickest in the low ground by the sea and in a thin sheet over the ground
//    you stand on, drifts with the wind, and glows towards the sun. Thick at dawn, gone at noon, back after sunset.
//  - Lamps: the light each near lamp scatters into the air between you and what is behind it, in closed form (the integral of 1/d2 along the
//    ray), so a wall or a tower in front of a lantern cuts its glow off, and no steps are needed.
import * as THREE from 'three';

export const MIST = {
  /** lamps lit in the air at once */ lamps: 8, /** metres marched */ reach: 90, steps: 10,
  /** the least of what is behind it that still comes through: enemies stay readable */ clear: 0.58,
  lamp: 0.02,
};
/** One lamp for the shader: place and brightness. */
export interface MistLight { p: THREE.Vector3; power: number }
export interface MistSource { /** ground height under the eye */ ground: () => number; /** sea level */ sea: number; /** 0..1 how thick it is now */ amount: () => number; colour: () => THREE.Color; /** the lamps nearest to the eye, and how far they are lit (0 by day) */ lights: (eye: THREE.Vector3) => { k: number; l: MistLight[] } }

/** How thick the mist lies at clock position `u` (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight). */
export function mistAt(u: number): number {
  const near = (c: number, w: number) => { let x = Math.abs(u - c); if (x > 0.5) x = 1 - x; return Math.max(0, 1 - x / w); };
  const s = (x: number) => x * x * (3 - 2 * x); return Math.min(1, 0.08 + 0.92 * s(near(0.06, 0.15)) + 0.3 * s(near(0.53, 0.12)) + 0.5 * s(near(0.78, 0.24)));
}

export const MIST_FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv; uniform vec3 uEye, uCol, uSunCol, uSun; uniform float uTime, uGround, uSea, uAmt, uLampK; uniform vec4 uLamp[ ${MIST.lamps} ]; uniform vec3 uLampCol;
float h3( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float n3( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
void main() {
  vec4 q = uInv * vec4( vUv * 2.0 - 1.0, texture2D( tDepth, vUv ).r * 2.0 - 1.0, 1.0 ); vec3 to = q.xyz / q.w - uEye; float far = length( to ); vec3 d = to / max( far, 1e-4 ), sum = vec3( 0.0 ); float T = 1.0;
  if ( uAmt > 0.01 ) {
    float end = min( far, ${MIST.reach.toFixed(1)} ), ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), od = 0.0, a = 0.0;
    for ( int i = 0; i < ${MIST.steps}; i ++ ) { // steps grow with the distance
      float k = ( float( i ) + 1.0 ) / ${MIST.steps.toFixed(1)}, b = end * k * k, s = b - a; vec3 p = uEye + d * ( a + s * ign ); a = b;
      float low = exp( - max( 0.0, p.y - uSea ) * 0.22 ) * 0.9 + exp( - abs( p.y - uGround ) * 0.75 ) * 0.7, n = n3( p * vec3( 0.13, 0.3, 0.13 ) + vec3( uTime * 0.09, 0.0, uTime * 0.05 ) );
      od += low * smoothstep( 0.18, 0.85, n ) * s;
    }
    T = max( ${MIST.clear.toFixed(2)}, exp( - od * 0.034 * uAmt * ( 1.0 - smoothstep( 0.02, 0.42, d.y ) ) ) ); float g = max( 0.0, dot( d, uSun ) ); sum = ( uCol + uSunCol * pow( g, 6.0 ) * 0.35 ) * ( 1.0 - T );
  }
  if ( uLampK > 0.01 ) for ( int i = 0; i < ${MIST.lamps}; i ++ ) if ( uLamp[ i ].w > 0.0 ) {
    vec3 o = uLamp[ i ].xyz - uEye; float b = dot( o, d ), h = sqrt( max( dot( o, o ) - b * b, 0.02 ) ); // closest the ray comes to the lamp
    float s = ( atan( ( min( far, 400.0 ) - b ) / h ) + atan( b / h ) ) / h; sum += uLampCol * uLamp[ i ].w * s * ${MIST.lamp.toFixed(3)} * pow( smoothstep( 4.2, 0.0, h ), 1.5 ) * uLampK;
  }
  gl_FragColor = vec4( min( sum, vec3( 4.0 ) ), T );
}`;

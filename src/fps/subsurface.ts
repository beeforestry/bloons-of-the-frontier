// t260 subsurface scattering: thin things let the sun through. Seen against the light, leaves, rubber balloons and insect wings glow in their own
// colour. One term added to a material's shader (no extra pass), switched by one shared uniform, so no shader is built twice.
import type * as THREE from 'three';

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
/** 0 = off. Set when first person opens (Graphics menu: "Light through leaves and wings"). */
export const THIN = { value: 1 };
if (typeof window !== 'undefined') (window as unknown as { __thinSet: (v: number) => void }).__thinSet = (v) => { THIN.value = v; }; // test hook

/** `weight`: GLSL 0..1, how thin the surface is here. `tint`: what the light picks up on its way through.
 *  `own`: a closed body shades its own far side in the shadow map, so it reads the sun directly; leaf cards keep the shadow map's answer. */
export function letLightThrough(sh: Shader, o: { weight?: string; tint?: [number, number, number]; own?: boolean } = {}) {
  const tint = `vec3( ${(o.tint ?? [1, 1, 1]).map((x) => x.toFixed(2)).join(', ')} )`, w = o.weight ?? '1.0', term = (N: string, V: string, L: string) => `( ${w} ) * uThin * saturate( ${o.own ? '.3' : '.12'} - dot( ${N}, ${L} ) ) * ( .6 + .9 * pow( saturate( dot( - ${V}, ${L} ) ), 3. ) )`;
  sh.uniforms.uThin = THIN; sh.fragmentShader = 'uniform float uThin;\n' + sh.fragmentShader;
  if (o.own) {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
#pragma unroll_loop_start
for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
  reflectedLight.directDiffuse += directionalLights[ i ].color * RECIPROCAL_PI * ${term('normal', 'geometryViewDir', 'directionalLights[ i ].direction')} * material.diffuseColor * ${tint};
}
#pragma unroll_loop_end
#endif`); return;
  }
  const phys = sh.fragmentShader.includes('#include <lights_physical_pars_fragment>'), chunk = `#include <lights_${phys ? 'physical' : 'lambert'}_pars_fragment>`;
  sh.fragmentShader = sh.fragmentShader.replace(chunk, `${chunk}
void RE_Direct_Thin( const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 E, const in vec3 cN, const in ${phys ? 'PhysicalMaterial' : 'LambertMaterial'} material, inout ReflectedLight r ) {
  RE_Direct_${phys ? 'Physical' : 'Lambert'}( L, P, N, E, cN, material, r );
  r.directDiffuse += L.color * RECIPROCAL_PI * ${term('N', 'E', 'L.direction')} * material.diffuseColor * ${tint};
}
#undef RE_Direct
#define RE_Direct RE_Direct_Thin`);
}

// Unit-height vegetation bends in world wind direction regardless of instance yaw.
// Cache the modified material so near/far meshes and quality changes stay in phase.
import type { Material } from 'three';
export const breezeTime = { value: 0 };
const breezy = new WeakSet<Material>();
export const gustGLSL = `float coastGust(vec2 p, float t) {
  float swell = sin(dot(p, vec2(.11,.055)) - t * 1.15);
  float ripple = sin(dot(p, vec2(.37,.18)) - t * 2.18);
  return .48 + .33 * swell + .19 * ripple;
}`;
export function inBreeze(material: Material, living: boolean) {
  if (!living || breezy.has(material)) return material;
  breezy.add(material);
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.uCoastTime = breezeTime;
    shader.vertexShader = 'uniform float uCoastTime;\n' + gustGLSL + '\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float flex = pow(clamp(position.y, 0., 1.), 2.);
        vec2 foot = instanceMatrix[3].xz;
        float gust = coastGust(foot, uCoastTime);
        vec2 dir = vec2(.895,.446);
        vec2 localWind = vec2(dot(normalize(instanceMatrix[0].xz),dir),
                              dot(normalize(instanceMatrix[2].xz),dir));
        transformed.xz += localWind * flex * .048 * gust;
      #endif`);
  };
  material.customProgramCacheKey = () => key + '/coastal-breeze';
  material.needsUpdate = true;
  return material;
}

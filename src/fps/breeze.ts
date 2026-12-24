// Unit-height vegetation bends in world wind direction regardless of instance yaw.
// Cache the modified material so near/far meshes and quality changes stay in phase.
import type { Material } from 'three';
export const breezeTime = { value: 0 };
/** t216: playing something from behind: leaves and trunks nearer to the camera than this (m) dissolve, so a palm never hides what you play. 0 = off. */
export const leafClear = { value: 0 };
const breezy = new WeakSet<Material>();
export const gustGLSL = `float coastGust(vec2 p, float t) {
  float swell = sin(dot(p, vec2(.11,.055)) - t * 1.15);
  float ripple = sin(dot(p, vec2(.37,.18)) - t * 2.18);
  return .48 + .33 * swell + .19 * ripple;
}`;
// t213 palms: every frond also answers the wind on its own (aWind: x = how far out along the frond, y = its own phase, z = leaflet tip).
// It is pushed downwind by the gust, nods and swings slowly across it, and the leaflets shiver.
const frondGLSL = `
        float fp = aWind.y * 6.2832, own = coastGust(foot + aWind.y * 23., uCoastTime * 1.25);
        float slow = sin(uCoastTime * (1.05 + .5 * aWind.y) + fp), quick = sin(uCoastTime * (2.1 + .9 * aWind.y) + fp * 1.7);
        transformed.xz += (localWind * (.05 * own - .01) + vec2(-localWind.y, localWind.x) * (.014 * slow + .006 * quick) * (.35 + own)) * aWind.x;
        transformed.y += (.011 * quick * (.3 + own) - .01 * own) * aWind.x;
        transformed += normal * (sin(uCoastTime * 6.1 + fp * 5. + position.y * 60. + position.x * 45.) * .0022 * (.25 + own) * aWind.z);`;
export function inBreeze<M extends Material>(material: M, living: boolean, frond = false): M {
  if (!living || breezy.has(material)) return material;
  breezy.add(material);
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.uCoastTime = breezeTime;
    shader.vertexShader = 'uniform float uCoastTime;\n' + (frond && !/attribute vec4 aWind;/.test(shader.vertexShader) ? 'attribute vec4 aWind;\n' : '') + gustGLSL + '\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float flex = pow(clamp(position.y, 0., 1.), 2.);
        vec2 foot = instanceMatrix[3].xz;
        float gust = coastGust(foot, uCoastTime);
        vec2 dir = vec2(.895,.446);
        vec2 localWind = vec2(dot(normalize(instanceMatrix[0].xz),dir),
                              dot(normalize(instanceMatrix[2].xz),dir));
        transformed.xz += localWind * flex * .048 * gust;${frond ? frondGLSL : ''}
      #endif`);
  };
  material.customProgramCacheKey = () => key + (frond ? '/coastal-frond' : '/coastal-breeze');
  material.needsUpdate = true;
  return material;
}

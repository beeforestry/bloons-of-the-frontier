// t138: minimal typings for n8ao (CC0, N8python, github.com/N8python/n8ao), which ships no .d.ts.
declare module 'n8ao' {
  import type { Camera, Color, Scene, WebGLRenderTarget } from 'three';
  import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
  export class N8AOPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number);
    configuration: {
      aoRadius: number; distanceFalloff: number; intensity: number; color: Color; halfRes: boolean; gammaCorrection: boolean;
      aoSamples: number; denoiseSamples: number; denoiseRadius: number; screenSpaceRadius: boolean; depthAwareUpsampling: boolean;
      transparencyAware: boolean; accumulate: boolean; autoRenderBeauty: boolean;
    };
    beautyRenderTarget: WebGLRenderTarget;
    setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
    setDisplayMode(mode: 'Combined' | 'AO' | 'No AO' | 'Split' | 'Split AO'): void;
    dispose(): void;
  }
}

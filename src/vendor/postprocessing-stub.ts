// t138: n8ao's bundle also ships N8AOPostPass, which extends `Pass` from the pmndrs `postprocessing` library. We only use
// N8AOPass with three's own EffectComposer, so vite aliases `postprocessing` to this stub instead of bundling a second
// post-processing framework.
export class Pass {}

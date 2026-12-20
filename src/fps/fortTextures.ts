import { LinearMipmapLinearFilter, LoadingManager, RepeatWrapping, SRGBColorSpace, type Texture, type WebGLRenderer } from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import transcoder from 'three/examples/jsm/libs/basis/basis_transcoder.js?url';
import wasm from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url';
import { assetUrl } from '../assetUrl';

export const compressedFortTextures = new Set(['mr_brick', 'mr_plaster']);

export function createFortTextureLoader(renderer: WebGLRenderer) {
  const manager = new LoadingManager();
  manager.setURLModifier(url => url === 'basis_transcoder.js' ? transcoder : url === 'basis_transcoder.wasm' ? wasm : url);
  const loader = new KTX2Loader(manager).detectSupport(renderer).setWorkerLimit(1);
  const textures = new Map<string, Promise<Texture>>();
  const loaded: Texture[] = [];
  let released = false;
  return {
    load(name: string) {
      let request = textures.get(name);
      if (!request) {
        request = loader.loadAsync(assetUrl('assets/tex/' + name + '.ktx2')).then(texture => {
          if (released) {
            texture.dispose();
            throw new Error('First-person view closed');
          }
          texture.name = name + '.ktx2';
          texture.wrapS = texture.wrapT = RepeatWrapping;
          texture.colorSpace = SRGBColorSpace;
          texture.minFilter = LinearMipmapLinearFilter;
          texture.anisotropy = 4;
          loaded.push(texture);
          return texture;
        });
        textures.set(name, request);
      }
      return request;
    },
    dispose() {
      released = true;
      // Let in-flight worker tasks settle before stopping the worker.
      void Promise.allSettled(textures.values()).then(() => loader.dispose());
      for (const texture of loaded) texture.dispose();
    },
  };
}

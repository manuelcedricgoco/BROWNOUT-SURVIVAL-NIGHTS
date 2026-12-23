import '@babylonjs/loaders/glTF/2.0/glTFLoader';
import '@babylonjs/loaders/glTF/2.0/Extensions/EXT_texture_webp';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Scene } from '@babylonjs/core/scene';
import { GLTFLoaderAnimationStartMode } from '@babylonjs/loaders/glTF/glTFFileLoader';

/** Clips are exported with this many frames a second. */
export const FRAME_RATE = 30;

/** Everything in a GLB except its materials, which `readMaterials` reads. */
export function loadContainer(file: ArrayBuffer, scene: Scene): Promise<AssetContainer> {
  return LoadAssetContainerAsync(new Uint8Array(file), scene, {
    pluginExtension: '.glb',
    pluginOptions: {
      gltf: {
        skipMaterials: true,
        targetFps: FRAME_RATE,
        animationStartMode: GLTFLoaderAnimationStartMode.NONE,
      },
    },
  });
}

import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';

/** Sky, sun or moon, flashlight, two plaza lamps and the safehouse lamp. */
const MAX_LIGHTS = 6;

export function createMaterial(
  scene: Scene,
  name: string,
  color: string,
  emissive?: string,
): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.FromHexString(color);
  material.specularColor = Color3.Black();
  if (emissive) material.emissiveColor = Color3.FromHexString(emissive);
  material.maxSimultaneousLights = MAX_LIGHTS;
  // Shaders only change with the graphics level. The old one may read a shadow map that is gone.
  material.allowShaderHotSwapping = false;
  return material;
}

/**
 * Lays a repeating picture over a painted material once it is downloaded. `brightness` makes up for what
 * the picture takes away.
 */
export function addDetail(material: StandardMaterial, url: string, brightness: number): void {
  const picture = new Texture(url, material.getScene(), {
    onLoad: () => {
      picture.anisotropicFilteringLevel = 4;
      material.diffuseTexture = picture;
      material.diffuseColor = Color3.White().scale(brightness);
    },
  });
}

/** White, because the colours come from the vertices of a MeshSketch. */
export function createPaintedMaterial(
  scene: Scene,
  name: string,
  emissive?: string,
): StandardMaterial {
  return createMaterial(scene, name, '#ffffff', emissive);
}

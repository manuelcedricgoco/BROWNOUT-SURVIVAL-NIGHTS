import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

const WIDTH = 256;
const HEIGHT = 48;
/** Closer than this a tag stops growing on screen, so it never covers the view. */
const FULL_SIZE_DISTANCE = 5;

/** A teammate's name floating over them, always facing the camera. */
export class NameTag {
  private readonly mesh: Mesh;
  private readonly texture: DynamicTexture;
  private key = '';

  constructor(
    private readonly scene: Scene,
    id: string,
    parent: TransformNode,
  ) {
    this.texture = new DynamicTexture(`tag-${id}`, { width: WIDTH, height: HEIGHT }, scene, false);
    this.texture.hasAlpha = true;
    const material = new StandardMaterial(`tag-${id}`, scene);
    material.opacityTexture = this.texture;
    material.emissiveTexture = this.texture;
    material.diffuseColor = Color3.Black();
    material.specularColor = Color3.Black();
    material.disableLighting = true;
    this.mesh = CreatePlane(`tag-${id}`, { width: 1.6, height: 0.3 }, scene);
    this.mesh.material = material;
    this.mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.mesh.applyFog = false;
    this.mesh.isPickable = false;
    this.mesh.parent = parent;
    this.mesh.position.y = 2.15;
  }

  set(text: string, color: string): void {
    const key = `${color}${text}`;
    if (key === this.key) return;
    this.key = key;
    this.texture.getContext().clearRect(0, 0, WIDTH, HEIGHT);
    this.texture.drawText(text, null, 34, 'bold 28px sans-serif', color, null, true);
  }

  /** Call every frame. */
  update(): void {
    const camera = this.scene.activeCamera;
    if (!camera) return;
    const distance = Vector3.Distance(camera.globalPosition, this.mesh.getAbsolutePosition());
    this.mesh.scaling.setAll(Math.min(1, distance / FULL_SIZE_DISTANCE));
  }

  dispose(): void {
    this.mesh.dispose(false, true);
  }
}

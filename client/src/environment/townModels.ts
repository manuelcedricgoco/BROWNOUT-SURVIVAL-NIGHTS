import '@babylonjs/core/Meshes/instancedMesh';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { STRUCTURES, type Structure, type StructureKind } from '@brownout/shared';
import type { ModelId } from '../models/catalog';
import type { ModelLibrary } from '../models/ModelLibrary';

interface TownModel {
  readonly model: ModelId;
  /** Width and depth of the model's walls. It is stretched a little to fit its box. */
  readonly size: readonly [number, number];
  /** Paint per material, in turn, so that not every house looks the same. */
  readonly paint: Readonly<Record<string, readonly string[]>>;
}

/** Structures with a model. The server collides with the box, so the model has to fill it. */
export const TOWN_MODELS: Partial<Record<StructureKind, TownModel>> = {
  house: {
    model: 'house',
    size: [8, 8],
    paint: {
      walls: ['#e6dcc2', '#b9cfc8', '#dcc09a', '#bcc79f', '#d9b3a4'],
      roof: ['#ffffff', '#d8c3b4', '#c9d3d6'],
    },
  },
};

/** Windows with this material shine while there is power. */
const POWERED = 'power-light';

/** How to turn a building so its front faces the middle of town, as its door always did. */
export function facing({ x, z }: { readonly x: number; readonly z: number }): number {
  if (Math.abs(x) > Math.abs(z)) return x > 0 ? -Math.PI / 2 : Math.PI / 2;
  return z > 0 ? Math.PI : 0;
}

/** Puts a model of this size on the box of a structure. */
export function standOn(
  mesh: AbstractMesh,
  box: Structure,
  [width, depth]: readonly [number, number],
): void {
  const turn = facing(box);
  const sideways = Math.abs(Math.sin(turn)) > 0.5;
  mesh.position.set(box.x, box.base ?? 0, box.z);
  mesh.rotation.y = turn;
  mesh.scaling.set(
    (sideways ? box.depth : box.width) / width,
    1,
    (sideways ? box.width : box.depth) / depth,
  );
  mesh.computeWorldMatrix(true);
}

/** Every structure with a model, or null when one of the models is missing. */
export async function standModels(
  models: ModelLibrary,
  glow: StandardMaterial,
  onModel: (source: Mesh, places: readonly AbstractMesh[]) => void,
): Promise<AbstractMesh[] | null> {
  const standing: AbstractMesh[] = [];
  for (const [kind, { model, size, paint }] of Object.entries(TOWN_MODELS)) {
    const found = await models.load(model);
    if (!found) return null;
    const boxes = STRUCTURES.filter((structure) => structure.kind === kind);
    for (const { mesh, material } of found.parts) {
      const powered = material === POWERED;
      if (powered) mesh.material = glow;
      mesh.receiveShadows = !powered;
      mesh.registerInstancedBuffer('color', 4);
      mesh.instancedBuffers['color'] = new Color4(1, 1, 1, 1);
      const places = boxes.map((box, index) => {
        const copy = mesh.createInstance(`${powered ? 'glow' : 'district'}-${kind}-${index}`);
        const colors = paint[material] ?? ['#ffffff'];
        copy.instancedBuffers['color'] = Color4.FromHexString(
          `${colors[index % colors.length] ?? '#ffffff'}ff`,
        );
        standOn(copy, box, size);
        return copy;
      });
      if (!powered) onModel(mesh, places);
      standing.push(...places);
    }
  }
  return standing;
}

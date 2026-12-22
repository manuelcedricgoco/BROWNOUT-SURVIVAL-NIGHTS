import type { BackpackKind, ClothingKind, VestKind } from '@brownout/shared';
import type { MeshSketch } from '../environment/MeshSketch';

export type WornKind = BackpackKind | ClothingKind | VestKind;

type Draw = (sketch: MeshSketch) => void;

/** Open at the front, so the shirt that tells teammates apart stays visible. */
function jacket(color: string): Draw {
  return (sketch) => {
    sketch.box(color, 0.48, 0.58, 0.05, { y: 1.14, z: -0.13 });
    for (const side of [-1, 1]) sketch.box(color, 0.15, 0.58, 0.3, { x: side * 0.17, y: 1.14 });
  };
}

function vest(color: string, trim: string): Draw {
  return (sketch) => {
    sketch.box(color, 0.5, 0.36, 0.33, { y: 1.18 });
    sketch.box(trim, 0.51, 0.06, 0.34, { y: 1.05 });
  };
}

function backpack(color: string, width: number, height: number, depth: number): Draw {
  return (sketch) => {
    const z = -0.16 - depth / 2;
    sketch.box(color, width, height, depth, { y: 1.18, z });
    sketch.box('#2f2c26', width * 0.7, height * 0.35, 0.05, { y: 1.08, z: z - depth / 2 });
  };
}

/** What teammates wear, placed on a body that stands at the origin and faces +z. */
export const WORN_SHAPES: Readonly<Record<WornKind, Draw>> = {
  hoodie: jacket('#7a7f86'),
  denimJacket: jacket('#3f5f86'),
  ridingJacket: jacket('#26211f'),
  lightVest: vest('#8a8f94', '#6b7075'),
  policeVest: vest('#1f2a44', '#dfe5ea'),
  militaryVest: vest('#56603f', '#454d32'),
  smallBackpack: backpack('#9a6a42', 0.34, 0.42, 0.16),
  hikingBackpack: backpack('#c2602e', 0.38, 0.58, 0.22),
  militaryBackpack: backpack('#5a6645', 0.46, 0.66, 0.28),
};

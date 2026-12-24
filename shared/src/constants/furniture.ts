import type { Turn } from './island/plans.js';
import type { Point, Structure } from './world.js';

/** What finds lie in. */
export const CONTAINER_KINDS = [
  'cabinet',
  'drawers',
  'freezer',
  'medicineCabinet',
  'weaponCase',
  'crate',
] as const;
export type ContainerKind = (typeof CONTAINER_KINDS)[number];

/** Seen from the front, in metres. As with furniture, nobody can climb the tall ones and zombies reach over the low ones. */
export const CONTAINER_SIZES: Readonly<
  Record<ContainerKind, { readonly width: number; readonly depth: number; readonly height: number }>
> = {
  cabinet: { width: 1.4, depth: 0.6, height: 2.3 },
  drawers: { width: 1.2, depth: 0.6, height: 0.95 },
  freezer: { width: 1.4, depth: 0.8, height: 0.95 },
  medicineCabinet: { width: 1.2, depth: 0.6, height: 2.3 },
  weaponCase: { width: 1.4, depth: 0.6, height: 0.8 },
  crate: { width: 1, depth: 1, height: 0.8 },
};

export const CONTAINER_NAMES: Readonly<Record<ContainerKind, string>> = {
  cabinet: 'cabinet',
  drawers: 'drawers',
  freezer: 'freezer',
  medicineCabinet: 'medicine cabinet',
  weaponCase: 'weapon case',
  crate: 'crate',
};

/** What people and zombies walk into. `floor` is for those in the bunker. */
export function containerBox(
  { kind, x, z, facing }: Point & { readonly kind: ContainerKind; readonly facing: Turn },
  floor = 0,
): Structure {
  const { width, depth, height } = CONTAINER_SIZES[kind];
  const sideways = facing % 2 === 1;
  return {
    ...{ kind, x, z },
    width: sideways ? depth : width,
    depth: sideways ? width : depth,
    height: floor + height,
    ...(floor === 0 ? {} : { base: floor }),
  };
}

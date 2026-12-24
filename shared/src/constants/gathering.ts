import { STRUCTURES, type Structure, type StructureKind } from './world.js';
import type { WeaponId } from './weapons.js';

/** Wood from trees, and metal from heaps and from the wrecks in the streets. */
export const TREE = {
  health: 270,
  /** What it leaves. */
  wood: 5,
  /** Metres that a stroke and the fall are heard. */
  stroke: 15,
  fall: 30,
  /** Blades hit it this much beside its trunk, in metres. */
  padding: 0.2,
} as const;

/** What a stroke takes from a tree. Whatever is not listed only makes a dull sound. */
export const CHOP: Readonly<Partial<Record<WeaponId, number>>> = {
  knife: 30,
  bolo: 45,
  machete: 55,
  sword: 70,
  axe: 90,
};

export const TREES_BY_ID: ReadonlyMap<string, Structure> = new Map(
  STRUCTURES.flatMap((box) => (box.tree === undefined ? [] : [[box.tree, box] as const])),
);

/** How a stump stands in the way of the dead. People step over it. */
export function stumpOf(tree: Structure): Structure {
  const { x, z, width, depth, tree: id } = tree;
  return {
    kind: 'stump',
    x,
    z,
    width,
    depth,
    height: 0.35,
    ...(id === undefined ? {} : { tree: id }),
  };
}

export const SALVAGED = {
  /** Scrap in one bunch. */
  least: 7,
  most: 10,
  seconds: 3,
  noise: 15,
} as const;

export interface Salvage {
  readonly id: string;
  /** A heap has something every day, a wreck once a match. */
  readonly kind: 'heap' | 'wreck';
  readonly box: Structure;
}

const WRECKS: ReadonlySet<StructureKind> = new Set<StructureKind>([
  ...(['jeepney', 'car', 'truck', 'tricycle'] as const),
]);

export const SALVAGE: ReadonlyMap<string, Salvage> = new Map(
  STRUCTURES.flatMap((box) => {
    const kind = box.kind === 'scrapHeap' ? 'heap' : WRECKS.has(box.kind) ? 'wreck' : null;
    return kind ? [{ kind, box } as const] : [];
  }).map(({ kind, box }, index) => {
    const id = `${kind}${index}`;
    return [id, { id, kind, box }];
  }),
);

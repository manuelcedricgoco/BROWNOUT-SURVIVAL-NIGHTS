import type { StructureKind } from './world.js';
import type { ZombieKind } from './zombies.js';

/** Pulling oneself up by hand, with the jump button held. */
export const CLIMB = {
  /** Metres per second. */
  speed: 1.6,
  /** How high hands reach above whatever one stands on, in metres. */
  reach: 2.7,
  staminaPerMetre: 10,
  /** Nobody holds on who still rises, or falls, faster than this. In metres per second. */
  rising: 2,
  falling: 5,
} as const;

/** What hands find a hold on. Not the walls of buildings, cabinets that would tip over, rocks or trees. */
export const CLIMBABLE: ReadonlySet<StructureKind> = new Set<StructureKind>([
  ...(['fence', 'bambooFence', 'boardFence', 'wall', 'crate', 'counter', 'freezer'] as const),
  ...(['desk', 'bed', 'drawers', 'weaponCase', 'stash', 'craftingTable', 'generator'] as const),
  ...(['jeepney', 'car', 'tricycle', 'truck', 'tent', 'fountain', 'sill'] as const),
  ...(['barricade', 'scrapHeap'] as const),
]);

/** What nobody gets over, however high they are. */
export const SHEER: ReadonlySet<StructureKind> = new Set<StructureKind>([
  ...(['sea', 'water', 'mountain', 'bulwark'] as const),
]);

/** Walls of what can be entered, and what is in them. People stand on its roof, and never on these alone. */
export const WALLS: ReadonlySet<StructureKind> = new Set<StructureKind>([
  ...(['planWall', 'buildingWall', 'safehouseWall', 'door', 'window', 'builtWall'] as const),
]);

export const LADDER = {
  /** Metres per second. */
  speed: 2.2,
  /** The highest edge it reaches, in metres. */
  longest: 5,
  health: 120,
  /** On the whole island. */
  most: 16,
  /** How far from the wall one stands on it, in metres. */
  distance: 0.42,
} as const;

/** Zombies reach whoever stands no higher than this above the floor, in metres. */
export const BITE_HEIGHT = 3;
const LOW_BITE_HEIGHT = 1.6;
const LOW: ReadonlySet<ZombieKind> = new Set<ZombieKind>(['dog', 'crawler']);

export function biteHeight(kind: ZombieKind): number {
  return LOW.has(kind) ? LOW_BITE_HEIGHT : BITE_HEIGHT;
}

/** Hands get at what is no further above or below than this, in metres. */
export const HAND_HEIGHT = 1.6;

export const FALL = {
  /** From here down nothing happens, in metres. */
  harmless: 2.7,
  damagePerMetre: 15,
  limpSeconds: 3,
  /** Landing from higher than this is heard. */
  audible: 1.5,
} as const;

/** Health lost by falling this many metres. */
export function fallDamage(height: number): number {
  return Math.max(0, height - FALL.harmless) * FALL.damagePerMetre;
}

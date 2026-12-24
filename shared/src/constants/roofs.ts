import type { Rectangle } from './buildings.js';
import { HEARTS } from './heart.js';
import { START_TOWN_IDS } from './island/layout.js';
import type { PlanId } from './island/plans.js';
import { BUILDINGS } from './places.js';
import { PLAN_BUILDINGS, type Point, type Structure } from './world.js';

/**
 * The roofs of everything that can be entered. People stand on those that a ladder reaches, until they give way. Zombies and items
 * never get up there, so they need not know about any.
 */

/** How a roof rises from the top of the walls to its highest point. */
export interface RoofShape {
  readonly kind: 'flat' | 'gable' | 'hip';
  /** Metres from the walls to the top. */
  readonly rise: number;
  /** Share of the way to the middle at which a hipped roof stops rising. */
  readonly until?: number;
}

/** As they are modelled in assets-src/blender/plans.py and buildings.py. The ridge of a gable runs along the width of the plan. */
export const PLAN_ROOFS: Readonly<Partial<Record<PlanId, RoofShape>>> = {
  kubo: { kind: 'hip', rise: 2.35, until: 0.88 },
  smallHouse: { kind: 'gable', rise: 1.7 },
  largeHouse: { kind: 'hip', rise: 1.94, until: 0.75 },
  clinic: { kind: 'gable', rise: 1.4 },
  shop: { kind: 'flat', rise: 0.22 },
  workshop: { kind: 'flat', rise: 0.22 },
};
const FLAT: RoofShape = { kind: 'flat', rise: 0.25 };
export const BARRACKS_ROOF: RoofShape = { kind: 'gable', rise: 1.55 };
export const SAFEHOUSE_ROOF: RoofShape = { kind: 'gable', rise: 2.06 };

/** Walls higher than this are out of reach of a ladder, in metres. */
const REACHED = 4.5;
const STRENGTH = { thatch: 250, sheets: 500 } as const;

export interface Roof {
  readonly id: string;
  /** Up to the outer face of the walls. */
  readonly area: Rectangle;
  /** Height of the walls. */
  readonly base: number;
  readonly shape: RoofShape;
  /** Whether its ridge runs along x. */
  readonly alongX: boolean;
  /** Health when whole. */
  readonly strength: number;
}

function* reachable(): Generator<Roof> {
  for (const [index, building] of PLAN_BUILDINGS.entries()) {
    const { plan, turn, x, z, width, depth, height } = building;
    const shape = PLAN_ROOFS[plan];
    if (!shape || height > REACHED) continue;
    yield {
      id: `p${index}`,
      area: { x, z, width, depth },
      base: height,
      shape,
      alongX: turn % 2 === 0,
      strength: plan === 'kubo' ? STRENGTH.thatch : STRENGTH.sheets,
    };
  }
  const plain = { alongX: true, strength: STRENGTH.sheets };
  const named = (id: string, { x, z, width, depth, height }: (typeof BUILDINGS)[number]): Roof => ({
    ...{ id, area: { x, z, width, depth }, base: height, ...plain },
    shape: id === 'barracks' ? BARRACKS_ROOF : FLAT,
  });
  const [hospital, , , first, middle, last, barracks, armory] = BUILDINGS;
  if (hospital) yield named('hospital', hospital);
  if (barracks) yield named('barracks', barracks);
  if (armory) yield named('armory', armory);
  // They share their walls, so they share one roof.
  if (first && middle && last) {
    yield named('stores', { ...middle, depth: first.depth + middle.depth + last.depth });
  }
  for (const id of START_TOWN_IDS) {
    // Its walls stand half outside.
    const { x, z, width, depth, height } = HEARTS[id].safehouse;
    const area = { x, z, width: width + 0.4, depth: depth + 0.4 };
    yield { id, area, base: height, shape: SAFEHOUSE_ROOF, ...plain };
  }
}

/** By the ID of the building; the three stores are one. */
export const ROOFS: ReadonlyMap<string, Roof> = new Map(
  [...reachable()].map((roof) => [roof.id, roof]),
);

/** Below this nobody can be on a roof. */
export const LOWEST_ROOF = Math.min(...[...ROOFS.values()].map(({ base }) => base));

/** How thick the slab at the foot of every roof is, in metres. */
export const ROOF_THICKNESS = 0.2;

/** Every roof as something that bullets, bottles and light do not get through, also those nobody gets onto. */
export const ROOF_SLABS: readonly Structure[] = [
  ...[...ROOFS.values()].map((roof) => slab(roof.area, roof.base, roof.id)),
  ...[...PLAN_BUILDINGS, ...BUILDINGS]
    .filter(({ height, ...building }) => {
      return height > REACHED || !('plan' in building ? PLAN_ROOFS[building.plan] : true);
    })
    .map((building) => slab(building, building.height)),
];

function slab({ x, z, width, depth }: Rectangle, base: number, roof?: string): Structure {
  return {
    ...{ kind: 'roof', x, z, width, depth, base, height: base + ROOF_THICKNESS, walkOver: true },
    ...(roof === undefined ? {} : { roof }),
  };
}

/** Height of the surface at a point. Beyond the walls it is as high as at their edge. */
export function roofHeight({ area, base, shape, alongX }: Roof, { x, z }: Point): number {
  const { kind, rise, until = 1 } = shape;
  if (kind === 'flat') return base + rise;
  const [halfX, halfZ] = [area.width / 2, area.depth / 2];
  const inX = Math.max(0, halfX - Math.abs(x - area.x));
  const inZ = Math.max(0, halfZ - Math.abs(z - area.z));
  if (kind === 'gable') return base + rise * (alongX ? inZ / halfZ : inX / halfX);
  return base + rise * Math.min(1, Math.min(inX, inZ) / (Math.min(halfX, halfZ) * until));
}

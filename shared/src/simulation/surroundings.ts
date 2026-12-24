import { CONTAINERS, type Container } from '../constants/containers.js';
import {
  KNOWN_BUILDINGS,
  OPENINGS,
  type KnownBuilding,
  type Opening,
} from '../constants/openings.js';
import {
  BARRICADE_MAX_HEALTH,
  PLATE_HEALTH,
  REINFORCED_MAX_HEALTH,
} from '../constants/safehouse.js';
import { stumpOf, TREES_BY_ID } from '../constants/gathering.js';
import { ROOF_SLABS } from '../constants/roofs.js';
import { STRUCTURES, type Point, type Structure } from '../constants/world.js';
import { StructureSet, TOWN, type Surroundings } from './StructureSet.js';
import { constructions, placeOfBuilt, type Built } from './construction.js';
import type { LadderView } from './ladders.js';
import type { ReadableMap } from './vehicles.js';

/** What the room state says about a door or window. It has no entry for one that is closed and whole. */
export interface OpeningView {
  readonly open: boolean;
  /** Of the door or the glass. Nothing is left of it at zero. */
  readonly health: number;
  /** Of what is nailed over it. */
  readonly boards: number;
}
export type OpeningViews = Pick<ReadableMap<OpeningView>, 'get'>;

/** The parts of the room state that say what stands on the island right now. */
export interface Changes extends Built {
  readonly openings: OpeningViews;
  /** Health of the roofs that were struck, by the ID of the building. Nothing is left of one at zero. */
  readonly roofs: Pick<ReadableMap<number>, 'get'>;
  readonly ladders: Pick<ReadableMap<LadderView>, 'forEach'>;
  /** Trees that are gone. */
  readonly felled: Pick<ReadableMap<number>, 'get'> & { readonly size: number };
}
/** What of it the dead run into. */
export type ZombieChanges = Pick<Changes, 'openings' | 'felled' | keyof Built>;

const UNTOUCHED = new Map<string, OpeningView>(
  [...OPENINGS].map(([id, { health }]) => [id, { open: false, health, boards: 0 }]),
);

/** Of a wall that is no longer there. */
const GONE: OpeningView = { open: false, health: 0, boards: 0 };

export function openingAt(openings: OpeningViews, id: string): OpeningView {
  const view = openings.get(id) ?? UNTOUCHED.get(id) ?? (placeOfBuilt(id) ? GONE : undefined);
  if (!view) throw new Error(`There is no opening ${id}`);
  return view;
}

/** Whether a door or a pane of glass is in the way. Boards never stop people. */
export function isClosed(openings: OpeningViews, id: string): boolean {
  const { open, health } = openingAt(openings, id);
  return !open && health > 0;
}

/** Whether a zombie has to break something to get through. */
export function isBarred(openings: OpeningViews, id: string): boolean {
  const { open, health, boards } = openingAt(openings, id);
  return boards > 0 || (!open && health > 0);
}

/** What can be nailed over it next. */
export function boardsWanted({ boards }: OpeningView): 'wood' | 'steelPlate' | null {
  if (boards < BARRICADE_MAX_HEALTH) return 'wood';
  // A new plate would mostly be wasted while more than half of the old one is left.
  return boards <= REINFORCED_MAX_HEALTH - PLATE_HEALTH / 2 ? 'steelPlate' : null;
}

const all: readonly Opening[] = [...OPENINGS.values()];

/** An opening of the island, or one that players built. */
export function findOpening(built: Built, id: string): Opening | null {
  return OPENINGS.get(id) ?? constructions(built).openings.get(id) ?? null;
}

/** Everything that can stand there, as players meet it... */
const PLAYERS_SIDE = TOWN.with([
  ...all.filter(({ kind }) => kind !== 'gap').map(({ box }) => box),
  ...ROOF_SLABS,
]);
/** ...and as zombies do. They climb over what is left below a window. */
export const ZOMBIE_TOWN = new StructureSet(STRUCTURES.filter(({ kind }) => kind !== 'sill'));
/** A felled tree leaves its stump in their way, so their paths stay as they are. */
const ZOMBIES_SIDE = ZOMBIE_TOWN.with([
  ...all.map(({ passage }) => passage),
  ...[...TREES_BY_ID.values()].map(stumpOf),
]);

/** What of a square stands there right now, remembered until something in it comes or goes. */
interface Seen {
  /** Places of what can come and go. */
  readonly passing: readonly number[];
  readonly there: boolean[];
  /** What the built parts were joined to, if it is a square with some. */
  base: readonly Structure[] | null;
  standing: readonly Structure[];
}

/**
 * The island with only those doors that are closed right now, those roofs that have not come down, and what players built. Looks at the
 * room state each time, so nobody has to say when something has changed.
 */
class CurrentSurroundings implements Surroundings {
  /** By square, which is the list of everything that can stand in it. */
  private readonly seen = new WeakMap<readonly Structure[], Seen>();

  constructor(
    private readonly everything: StructureSet,
    /** Of what can come and go. */
    private readonly stands: (box: Structure) => boolean,
    private readonly built: () => StructureSet | null,
    private readonly laddersNow?: () => Changes['ladders'],
  ) {}

  get ladders(): Changes['ladders'] | undefined {
    return this.laddersNow?.();
  }

  at(x: number, z: number): readonly Structure[] {
    const boxes = this.standing(this.everything.at(x, z), null);
    const built = this.built()?.at(x, z);
    return built && built.length > 0 ? this.standing(built, boxes) : boxes;
  }

  private standing(
    boxes: readonly Structure[],
    base: readonly Structure[] | null,
  ): readonly Structure[] {
    let known = this.seen.get(boxes);
    if (!known) {
      const passing = boxes.flatMap((box, index) => {
        return (box.opening ?? box.roof ?? box.tree) === undefined ? [] : [index];
      });
      known = { passing, there: passing.map(() => true), base: null, standing: boxes };
      this.seen.set(boxes, known);
    }
    const { passing, there } = known;
    let changed = known.base !== base;
    for (let index = 0; index < passing.length; index += 1) {
      const box = boxes[passing[index] ?? 0];
      const stands = box !== undefined && this.stands(box);
      if (stands === there[index]) continue;
      there[index] = stands;
      changed = true;
    }
    if (changed) {
      const gone = new Set(passing.filter((_, index) => !there[index]));
      known.base = base;
      known.standing = [...(base ?? []), ...boxes.filter((_, index) => !gone.has(index))];
    }
    return known.standing;
  }
}

const forPlayers = new WeakMap<Changes, Surroundings>();
const forZombies = new WeakMap<ZombieChanges, Surroundings>();

function remember<T extends object>(
  known: WeakMap<T, Surroundings>,
  state: T,
  create: () => Surroundings,
): Surroundings {
  const surroundings = known.get(state) ?? create();
  known.set(state, surroundings);
  return surroundings;
}

/** Whether nothing is left of the roof of a building. */
export function hasFallen(roofs: Changes['roofs'], id: string): boolean {
  return roofs.get(id) === 0;
}

/**
 * What stops people, sight, bullets, bottles and light, and what people stand on. Glass is there, but one sees through it. Pass the
 * room state itself, which is the same object for the whole match.
 */
export function surroundings(state: Changes): Surroundings {
  return remember(forPlayers, state, () => {
    const stands = ({ opening, roof, tree }: Structure): boolean => {
      if (opening !== undefined) return isClosed(state.openings, opening);
      if (roof !== undefined) return !hasFallen(state.roofs, roof);
      return tree === undefined || !isFelled(state, tree);
    };
    const built = (): StructureSet | null =>
      state.built.size === 0 ? null : constructions(state).forPlayers;
    return new CurrentSurroundings(PLAYERS_SIDE, stands, built, () => state.ladders);
  });
}

/** What stops zombies: the same without roofs, and boards. */
export function zombieSurroundings(state: ZombieChanges): Surroundings {
  return remember(forZombies, state, () => {
    const stands = ({ opening, tree, kind }: Structure): boolean => {
      if (opening !== undefined) return isBarred(state.openings, opening);
      return tree === undefined || isFelled(state, tree) === (kind === 'stump');
    };
    const built = (): StructureSet | null =>
      state.built.size === 0 ? null : constructions(state).forZombies;
    return new CurrentSurroundings(ZOMBIES_SIDE, stands, built);
  });
}

function isFelled({ felled }: Pick<Changes, 'felled'>, tree: string): boolean {
  return felled.size > 0 && felled.get(tree) !== undefined;
}

/** Finds what is near by its box. Everything in reach of a point is in its square; see OPENING_REACH. */
class Nearby<T> {
  private readonly boxes: StructureSet;
  private readonly owners: ReadonlyMap<Structure, T>;

  constructor(things: readonly T[], boxOf: (thing: T) => Structure) {
    this.owners = new Map(things.map((thing) => [boxOf(thing), thing]));
    this.boxes = new StructureSet([...this.owners.keys()]);
  }

  at(x: number, z: number): T[] {
    return this.boxes.at(x, z).flatMap((box) => this.owners.get(box) ?? []);
  }
}

const passages = new Nearby(all, ({ passage }) => passage);
const boxes = new Nearby([...CONTAINERS.values()], ({ box }) => box);

const buildings = new Nearby(
  // Strongrooms first, because the pharmacy is inside the hospital.
  [...KNOWN_BUILDINGS.values()].sort((a, b) => Number(b.strong) - Number(a.strong)),
  ({ area: { x, z, width, depth } }) => ({ kind: 'planWall', x, z, width, depth, height: 1 }),
);

/** The building with doors that a point is in, if any. */
export function buildingAt({ x, z }: Point): KnownBuilding | null {
  const inside = buildings.at(x, z).find(({ area }) => {
    return Math.abs(x - area.x) <= area.width / 2 && Math.abs(z - area.z) <= area.depth / 2;
  });
  return inside ?? null;
}

/** The buildings of the island within 2 m of a point, and some a little further away. */
export function buildingsNear({ x, z }: Point): KnownBuilding[] {
  return buildings.at(x, z);
}

/** The openings of the island in reach of a point, and some a little further away. */
export function knownOpeningsNear({ x, z }: Point): Opening[] {
  return passages.at(x, z);
}

/** The same with those that players built. */
export function openingsNear(at: Point, state: Built): Opening[] {
  const near = knownOpeningsNear(at);
  if (state.built.size === 0) return near;
  const { forZombies: built, openings } = constructions(state);
  for (const { opening } of built.at(at.x, at.z)) {
    const found = opening === undefined ? undefined : openings.get(opening);
    if (found) near.push(found);
  }
  return near;
}

/** The same for containers. */
export function containersNear({ x, z }: Point): Container[] {
  return boxes.at(x, z);
}

import {
  CONTAINER_LOOT,
  CONTAINER_STACKS,
  CONTAINERS,
  ContainerState,
  distanceSquared,
  EMPTY_SHARE,
  heartOf,
  ITEMS,
  KNOWN_BUILDINGS,
  roomAmong,
  THINGS_INSIDE,
  type Container,
  type ItemKind,
  type NightDefinition,
  type RegionId,
} from '@brownout/shared';
import type { LockSystem } from '../objectives/LockSystem.js';
import type { World } from '../rooms/World.js';
import { put } from './storage.js';
import { ammoFor, findGun, type Supply } from './supplies.js';

/** Different common things in one container at most. */
const MOST_KINDS = 4;
/** What a team needs for the night lies this close to its generator, while there is room. In metres. */
const HOME_DISTANCE = 45;
/** About so many of these lie together, so a team does not have to search the whole town every day. */
const NEEDS_TOGETHER = 3;
/** Guns behind a lock are better than others of the same day. In nights. */
const AHEAD = 2;

type Contents = Map<ItemKind, number>;

/** What lies in cabinets, crates and the like. Nobody else knows before someone opens one. */
export class ContainerSystem {
  private readonly closed = new Map<string, Contents>();
  private readonly filled = new Set<RegionId>();

  constructor(
    private readonly world: World,
    private readonly locks: LockSystem,
  ) {}

  /** Whether finds can lie in containers there at all. */
  static has(region: RegionId): boolean {
    return IN_REGION.has(region);
  }

  isFilled(region: RegionId): boolean {
    return this.filled.has(region);
  }

  /** Fills all containers of a part of the island, once per match. */
  fill(region: RegionId, supplies: readonly Supply[], night: NightDefinition): void {
    if (this.filled.has(region)) return;
    this.filled.add(region);
    const containers = IN_REGION.get(region) ?? [];
    const { random } = this.world;
    const used = containers.filter(({ kind }) => {
      return kind === 'weaponCase' || containers.length < 3 || random() >= EMPTY_SHARE;
    });
    for (const container of containers) this.closed.set(container.id, new Map());
    for (const supply of supplies) this.putIn(this.placeFor(supply.kind, used), supply);
    for (const container of used) {
      if (container.kind === 'weaponCase') this.stockArms(container, night);
      else if (container.kind === 'medicineCabinet' && isStrong(container)) {
        for (const kind of ['firstAidKit', 'cure', 'bandage', 'pills'] as const) {
          this.putIn(container, { kind, quantity: 2 });
        }
      }
      this.addCommon(container);
    }
  }

  /** What the coming night takes. It goes into containers of the start town that are closed or empty. */
  restock(supplies: readonly Supply[]): void {
    const { state, random } = this.world;
    const { generator } = heartOf(state.town);
    const free = (IN_REGION.get(state.town) ?? []).filter((container) => {
      const opened = state.containers.get(container.id);
      return this.locks.isOpen(container) && (!opened || opened.items.size === 0);
    });
    const wanted = Math.ceil(supplies.length / NEEDS_TOGETHER);
    const isNear = ({ box }: Container): boolean =>
      distanceSquared(box, generator) < HOME_DISTANCE ** 2;
    const chosen = free
      .map((container) => ({ container, order: random() + (isNear(container) ? 0 : 1) }))
      .sort((a, b) => a.order - b.order)
      .slice(0, wanted)
      .map(({ container }) => container);
    for (const { id } of chosen) {
      if (!state.containers.has(id)) continue;
      // Closed again, so everyone sees that it is worth another look.
      state.containers.delete(id);
      this.closed.set(id, new Map());
    }
    for (const { kind, quantity } of supplies) {
      // What does not fit into one goes into the next.
      for (let left = quantity, put = 1; left > 0 && put > 0; left -= put) {
        put = this.putIn(this.placeFor(kind, chosen), { kind, quantity: left });
      }
    }
  }

  /** From now on everyone sees what is in it. */
  open(id: string): void {
    const { containers } = this.world.state;
    if (!CONTAINERS.has(id) || containers.has(id)) return;
    const opened = new ContainerState();
    this.closed.get(id)?.forEach((quantity, kind) => put(opened.items, kind, quantity));
    this.closed.delete(id);
    containers.set(id, opened);
    this.locks.searched(id);
  }

  private placeFor(kind: ItemKind, among: readonly Container[]): Container | undefined {
    const withRoom = among.filter((container) => {
      return roomAmong(CONTAINER_STACKS, this.contentsOf(container), kind) >= ITEMS[kind].bundle;
    });
    const fitting = withRoom.filter((other) => CONTAINER_LOOT[other.kind].fits.includes(kind));
    const places = fitting.length > 0 ? fitting : withRoom;
    return places.length > 0 ? this.world.pick(places) : undefined;
  }

  /** Returns how many of them had room. */
  private putIn(
    container: Container | undefined,
    { kind, quantity }: Pick<Supply, 'kind' | 'quantity'>,
  ): number {
    if (!container) return 0;
    const contents = this.contentsOf(container);
    const fitting = Math.min(quantity, roomAmong(CONTAINER_STACKS, contents, kind));
    put(contents, kind, fitting);
    return fitting;
  }

  private stockArms(container: Container, night: NightDefinition): void {
    const gun = findGun(night.night + AHEAD, this.world.random);
    const ammo = ammoFor(gun);
    this.putIn(container, { kind: gun, quantity: 1 });
    if (ammo) this.putIn(container, { kind: ammo, quantity: 2 * ITEMS[ammo].bundle });
    const vest = night.night + AHEAD >= 5 ? 'militaryVest' : 'policeVest';
    if (this.world.random() < 0.5) this.putIn(container, { kind: vest, quantity: 1 });
    if (this.world.random() < 0.5) this.putIn(container, { kind: 'canteen', quantity: 1 });
  }

  /** Fills it up with what lies around everywhere. */
  private addCommon(container: Container): void {
    const { random } = this.world;
    const { from, to } = THINGS_INSIDE;
    const contents = this.contentsOf(container);
    let missing = from + Math.floor(random() * (to - from + 1)) - thingsIn(contents);
    const kinds: ItemKind[] = [];
    while (missing > 0) {
      const kind = this.chooseCommon(container, kinds);
      if (!kinds.includes(kind)) kinds.push(kind);
      this.putIn(container, { kind, quantity: ITEMS[kind].bundle });
      missing -= 1;
    }
  }

  private chooseCommon({ kind }: Container, before: readonly ItemKind[]): ItemKind {
    if (before.length >= MOST_KINDS) return this.world.pick(before);
    const choices = Object.entries(CONTAINER_LOOT[kind].common) as [ItemKind, number][];
    let roll = this.world.random() * choices.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [item, weight] of choices) {
      roll -= weight;
      if (roll < 0) return item;
    }
    return choices[0]?.[0] ?? 'cloth';
  }

  private contentsOf({ id }: Container): Contents {
    const contents = this.closed.get(id) ?? new Map<ItemKind, number>();
    this.closed.set(id, contents);
    return contents;
  }
}

const IN_REGION: ReadonlyMap<RegionId, readonly Container[]> = byRegion();

function byRegion(): Map<RegionId, Container[]> {
  const sorted = new Map<RegionId, Container[]>();
  for (const container of CONTAINERS.values()) {
    const others = sorted.get(container.region) ?? [];
    sorted.set(container.region, [...others, container]);
  }
  return sorted;
}

function isStrong({ building }: Container): boolean {
  return building !== null && KNOWN_BUILDINGS.get(building)?.strong === true;
}

/** How much there is to find. A bundle of rounds counts as one thing. */
export function thingsIn(contents: ReadonlyMap<ItemKind, number>): number {
  let things = 0;
  for (const [kind, quantity] of contents) things += quantity / ITEMS[kind].bundle;
  return Math.ceil(things);
}

import {
  buildingAt,
  CONTAINERS,
  distanceSquared,
  KNOWN_BUILDINGS,
  LOCKED_CASES,
  LOCKED_SHARE,
  NOISE,
  PIN_LENGTH,
  PIN_PAUSE_SECONDS,
  PIN_TRIES,
  ServerMessage,
  STRONGROOMS,
  type Container,
  type Point,
  type RegionId,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World, ZombieEntity } from '../rooms/World.js';

/** Share of the keys that one of the residents has in its pocket. */
const CARRIED_SHARE = 0.25;
/** No more keys than this in the pockets of one part of the island, where few may wait. */
const MOST_CARRIED = 2;
/** No part of the island has more than this share of its buildings locked. */
const MOST_IN_REGION = 1 / 3;
/** A note about a code lies in one of this many containers, when there are none in the same place. */
const NEAREST = 12;

/** Locks of buildings and weapon cases, and where their keys and codes are. Clients only hear of what was found. */
export class LockSystem {
  /** Codes that open strongrooms. Never part of the room state before someone finds them. */
  private readonly codes = new Map<string, string>();
  /** What lies in each container, by lock. */
  private readonly hidden = new Map<string, string[]>();
  /** Keys that a resident has, by lock. */
  private readonly carried = new Map<string, RegionId>();
  private readonly wrong = new Map<string, { tries: number; pausedUntil: number }>();

  constructor(private readonly world: World) {}

  /** Decides once per match what is locked. Every key and code lies where nothing else is locked. */
  draw(): void {
    const { locks } = this.world.state;
    for (const id of STRONGROOMS) {
      locks.set(id, 'pin');
      this.codes.set(id, this.drawCode());
    }
    for (const id of LOCKED_CASES) locks.set(id, 'key');
    this.lockBuildings();

    for (const [id, kind] of locks) {
      const { region, building, at } = whereIs(id);
      const open = [...CONTAINERS.values()].filter((other) => {
        return other.building !== building && this.isOpen(other);
      });
      const near = open.filter((other) => other.region === region);
      const carriedHere = [...this.carried.values()].filter((home) => home === region).length;
      // The outskirts have no residents of their own while San Dalisay is home.
      const canBeCarried =
        kind === 'key' && building === id && region !== 'outskirts' && carriedHere < MOST_CARRIED;
      if (canBeCarried && this.world.random() < CARRIED_SHARE) {
        this.carried.set(id, region);
        continue;
      }
      const places = near.length > 0 ? near : nearestTo(at, open);
      // Most people keep a key in a drawer.
      const drawers = places.filter((other) => other.kind === 'drawers');
      const place = this.world.pick(
        drawers.length > 0 && this.world.random() < 0.6 ? drawers : places,
      );
      this.hidden.set(place.id, [...(this.hidden.get(place.id) ?? []), id]);
    }
  }

  isLocked(id: string): boolean {
    return this.world.state.locks.has(id);
  }

  /** Whether one gets to a place without opening a lock. */
  isAccessible(at: Point): boolean {
    const building = buildingAt(at);
    return !building || !this.isLocked(building.id);
  }

  /** Whether one gets at what is in a container without opening a lock. */
  isOpen({ id, building }: Container): boolean {
    return !this.isLocked(id) && (building === null || !this.isLocked(building));
  }

  /** Gives the keys of this part of the island to some of those who wait there. */
  handOut(region: RegionId, residents: readonly ZombieEntity[]): void {
    const taken = new Set([...this.world.zombies.values()].map(({ carries }) => carries));
    const free = residents.filter(({ carries, state }) => {
      return carries === null && this.isAccessible(state);
    });
    for (const [lock, home] of this.carried) {
      if (home !== region || taken.has(lock) || !this.isLocked(lock)) continue;
      const zombie = free.shift();
      if (!zombie) return;
      zombie.carries = lock;
    }
  }

  /** Someone looked into a container. */
  searched(container: string): void {
    for (const lock of this.hidden.get(container) ?? []) this.find(lock);
    this.hidden.delete(container);
  }

  /** From now on the whole team has the key or knows the code. */
  find(lock: string): void {
    this.carried.delete(lock);
    if (this.isLocked(lock)) this.world.state.clues.set(lock, this.codes.get(lock) ?? 'key');
  }

  /** Nobody can lock anything again, so nobody is ever locked out. */
  open(lock: string): void {
    this.world.state.locks.delete(lock);
    this.world.state.clues.delete(lock);
    this.wrong.delete(lock);
    this.carried.delete(lock);
  }

  /** A code typed at the keypad of a strongroom. */
  enter({ sessionId, state }: PlayerSession, lock: string, code: string): void {
    const { now } = this.world;
    const right = this.codes.get(lock);
    if (right === undefined || !this.isLocked(lock)) return;
    const before = this.wrong.get(lock) ?? { tries: 0, pausedUntil: 0 };
    const refuse = (tries: number, pausedUntil: number): void => {
      this.wrong.set(lock, { tries, pausedUntil });
      const pause = Math.max(0, Math.ceil((pausedUntil - now) / 1000));
      const payload = { triesLeft: PIN_TRIES - tries, pause };
      this.world.emit({ type: ServerMessage.PinRefused, payload, to: sessionId });
    };
    if (now < before.pausedUntil) {
      refuse(before.tries, before.pausedUntil);
      return;
    }
    if (code === right) {
      this.open(lock);
      return;
    }
    if (before.tries + 1 < PIN_TRIES) {
      refuse(before.tries + 1, 0);
      return;
    }
    refuse(0, now + PIN_PAUSE_SECONDS * 1000);
    const { x, z } = state;
    this.world.makeNoise({ x, z }, NOISE.alarm);
    this.world.emit({ type: ServerMessage.AlarmRaised, payload: { x, z } });
  }

  private lockBuildings(): void {
    const { locks } = this.world.state;
    const ordinary = [...KNOWN_BUILDINGS.values()].filter(({ strong, safehouse }) => {
      return !strong && !safehouse;
    });
    const inRegion = new Map<RegionId, { all: number; locked: number }>();
    for (const { region } of ordinary) {
      const count = inRegion.get(region) ?? { all: 0, locked: 0 };
      inRegion.set(region, { ...count, all: count.all + 1 });
    }
    const wanted = Math.round(ordinary.length * LOCKED_SHARE);
    const order = ordinary
      .map((building) => ({ building, order: this.world.random() }))
      .sort((a, b) => a.order - b.order);
    let locked = 0;
    for (const { building } of order) {
      if (locked === wanted) return;
      const count = inRegion.get(building.region);
      // At least one stays open there, for the keys of the others.
      if (!count || count.locked + 1 > Math.max(1, count.all * MOST_IN_REGION)) continue;
      const elsewhere = [...CONTAINERS.values()].some((other) => {
        return (
          other.region === building.region && other.building !== building.id && this.isOpen(other)
        );
      });
      if (!elsewhere) continue;
      count.locked += 1;
      locked += 1;
      locks.set(building.id, 'key');
    }
  }

  private drawCode(): string {
    return Array.from({ length: PIN_LENGTH }, () => Math.floor(this.world.random() * 10)).join('');
  }
}

function whereIs(lock: string): { region: RegionId; building: string | null; at: Point } {
  const building = KNOWN_BUILDINGS.get(lock);
  if (building) return { region: building.region, building: lock, at: building.area };
  const container = CONTAINERS.get(lock);
  if (!container) throw new Error(`Nothing has the lock ${lock}`);
  return { region: container.region, building: null, at: container.box };
}

function nearestTo(at: Point, containers: readonly Container[]): Container[] {
  return [...containers]
    .sort((a, b) => distanceSquared(a.box, at) - distanceSquared(b.box, at))
    .slice(0, NEAREST);
}

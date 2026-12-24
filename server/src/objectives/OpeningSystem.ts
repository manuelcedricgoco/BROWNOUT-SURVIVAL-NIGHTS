import {
  BARRICADE_MAX_HEALTH,
  BROKEN_SHARE,
  distanceToStructure,
  findOpening,
  HUNG_HEALTH,
  isBarred,
  isClosed,
  KNOWN_BUILDINGS,
  OPEN_SHARE,
  openingAt,
  OPENINGS,
  openingsNear,
  OpeningState,
  PLANK_HEALTH,
  PLATE_HEALTH,
  PLAYER_RADIUS,
  NOISE,
  rayBox,
  REINFORCED_MAX_HEALTH,
  VEHICLES,
  ZOMBIES,
  type HungDoor,
  type Opening,
  type Point,
  type Vec3,
} from '@brownout/shared';
import type { World } from '../rooms/World.js';

/** Height at which zombies push against what is in their way, in metres. */
const PUSH_HEIGHT = 1;

/**
 * Doors and windows, and the boards over them. Boards stop zombies but not players, who squeeze past: nobody can lock a
 * teammate out, and client prediction does not depend on them.
 */
export class OpeningSystem {
  private readonly watchers: ((id: string, isNew: boolean) => void)[] = [];

  constructor(private readonly world: World) {}

  /** Calls back whenever a way in opens or closes for zombies, or takes longer to break, and when a wall is built or gone. */
  watch(watcher: (id: string, isNew: boolean) => void): void {
    this.watchers.push(watcher);
  }

  /** A new wall, whole and closed, that is about to stand there. */
  prepare(id: string, health: number): void {
    this.world.state.openings.set(id, new OpeningState({ open: false, health, boards: 0 }));
  }

  announce(id: string, isNew = false): void {
    for (const watcher of this.watchers) watcher(id, isNew);
  }

  /** Some doors stand open when a match begins and others are gone. Those of the safehouse are closed. */
  scatter(): void {
    const { locks } = this.world.state;
    for (const { id, strong, safehouse, openings } of KNOWN_BUILDINGS.values()) {
      if (strong || safehouse || locks.has(id)) continue;
      for (const { id: door, kind } of openings) {
        if (kind !== 'door') continue;
        const roll = this.world.random();
        if (roll < OPEN_SHARE) this.change(door, { open: true });
        else if (roll < OPEN_SHARE + BROKEN_SHARE) this.change(door, { health: 0 });
      }
    }
  }

  /** Opens or closes a door. It waits until nobody is in the way. */
  toggle(id: string): void {
    const { open, health } = openingAt(this.world.state.openings, id);
    if (this.find(id)?.kind !== 'door' || health <= 0) return;
    if (open && this.isOccupied(id)) return;
    this.change(id, { open: !open });
  }

  addPlank(id: string): void {
    this.addBoards(id, PLANK_HEALTH, BARRICADE_MAX_HEALTH);
  }

  addPlate(id: string): void {
    this.addBoards(id, PLATE_HEALTH, REINFORCED_MAX_HEALTH);
  }

  /** A new door where the old one is gone. It is left open while someone stands there. */
  hang(id: string, door: HungDoor): void {
    const { health } = openingAt(this.world.state.openings, id);
    if (this.find(id)?.kind !== 'door' || health > 0) return;
    this.change(id, { open: this.isOccupied(id), health: HUNG_HEALTH[door], hung: door });
  }

  /** Gives a wall back some of its health. */
  mend(id: string, amount: number): void {
    const { health } = openingAt(this.world.state.openings, id);
    const whole = this.find(id)?.health ?? 0;
    if (health > 0) this.change(id, { health: Math.min(whole, health + amount) });
  }

  private find(id: string): Opening | null {
    return findOpening(this.world.state, id);
  }

  /** Boards break first, then the door. */
  damage(id: string, amount: number): void {
    const { open, health, boards } = openingAt(this.world.state.openings, id);
    if (boards > 0) this.change(id, { boards: Math.max(0, boards - amount) });
    else if (!open) this.change(id, { health: Math.max(0, health - amount) });
  }

  /** Breaks each whole window on the way of a shot, a blow or a bottle. */
  shatter(from: Vec3, direction: Vec3, distance: number): void {
    // Windows are only near the way at its ends or in between, so this walks along it.
    const seen = new Set<string>();
    for (let travelled = 0; travelled <= distance + 1; travelled += 2) {
      const at = {
        x: from.x + direction.x * travelled,
        z: from.z + direction.z * travelled,
      };
      for (const { id, kind, box } of openingsNear(at, this.world.state)) {
        if (kind !== 'window' || seen.has(id)) continue;
        seen.add(id);
        if (!isClosed(this.world.state.openings, id)) continue;
        const hit = rayBox(from, direction, box);
        if (hit === null || hit > distance) continue;
        this.change(id, { health: 0 });
        this.world.makeNoise(box, NOISE.glass);
      }
    }
  }

  isBarred(id: string): boolean {
    return isBarred(this.world.state.openings, id);
  }

  /** All that a zombie has to break to get through. */
  strengthOf(id: string): number {
    const { open, health, boards } = openingAt(this.world.state.openings, id);
    return boards + (open ? 0 : health);
  }

  /** The opening directly between a zombie and where it wants to go, if something bars it and it can reach it. */
  findBlocking(from: Point, towards: Point, reach: number): string | null {
    const distance = Math.hypot(towards.x - from.x, towards.z - from.z);
    if (distance < 1e-6) return null;
    const direction = {
      x: (towards.x - from.x) / distance,
      y: 0,
      z: (towards.z - from.z) / distance,
    };
    // Not a spread: room state objects keep their fields on the prototype.
    const origin = { x: from.x, y: PUSH_HEIGHT, z: from.z };
    for (const { id, passage } of openingsNear(from, this.world.state)) {
      if (distanceToStructure(from, passage) > reach || !this.isBarred(id)) continue;
      const hit = rayBox(origin, direction, passage);
      if (hit !== null && hit < reach * 2) return id;
    }
    return null;
  }

  /** Whether anyone or anything stands where a door would close. */
  private isOccupied(id: string): boolean {
    const box = this.find(id)?.passage;
    if (!box) return false;
    const { sessions, zombies, state } = this.world;
    const isIn = (at: Point, radius: number): boolean => distanceToStructure(at, box) < radius;
    if ([...sessions.values()].some((session) => isIn(session.state, PLAYER_RADIUS))) return true;
    for (const { state: zombie } of zombies.values()) {
      if (isIn(zombie, ZOMBIES[zombie.kind].radius)) return true;
    }
    return [...state.vehicles.values()].some((vehicle) => {
      return isIn(vehicle, VEHICLES[vehicle.kind].length / 2);
    });
  }

  /** Never lowers what is there already. */
  private addBoards(id: string, amount: number, limit: number): void {
    const { boards } = openingAt(this.world.state.openings, id);
    this.change(id, { boards: Math.max(boards, Math.min(limit, boards + amount)) });
  }

  private change(
    id: string,
    change: {
      readonly open?: boolean;
      readonly health?: number;
      readonly boards?: number;
      readonly hung?: HungDoor;
    },
  ): void {
    const { openings } = this.world.state;
    const before = openingAt(openings, id);
    const { open = before.open, health = before.health, boards = before.boards } = change;
    const wasBarred = this.isBarred(id);
    const known = openings.get(id);
    if (known) {
      known.open = open;
      known.health = health;
      known.boards = boards;
      if (change.hung) known.hung = change.hung;
    } else {
      openings.set(id, new OpeningState({ open, health, boards, hung: change.hung ?? '' }));
    }
    // Closed and whole again. Whoever joins does not have to hear about it.
    const isPlain = !openings.get(id)?.hung && OPENINGS.get(id)?.health === health;
    if (!open && boards === 0 && isPlain) openings.delete(id);
    if (wasBarred !== this.isBarred(id) || boards > before.boards) this.announce(id);
  }
}

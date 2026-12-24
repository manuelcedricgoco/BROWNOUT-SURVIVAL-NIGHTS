import {
  BITE_HEIGHT,
  BUILD,
  BUILD_NEEDS,
  BUILD_SECONDS,
  builtId,
  heightAbove,
  missingForBuild,
  NOISE,
  openingOfBuilt,
  partAhead,
  PARTS,
  placeOfBuilt,
  salvageOf,
  spotAhead,
  unsupportedBy,
  usesStash,
  whyNot,
  type BuildId,
  type Ingredient,
  type PartId,
  type Turn,
} from '@brownout/shared';
import { addItem, removeItem } from '../inventory/bag.js';
import type { InventorySystem } from '../inventory/InventorySystem.js';
import { takeOut } from '../inventory/storage.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';
import type { OpeningSystem } from './OpeningSystem.js';

/** Walls, roofs, barricades and whole houses that players put up, and how they come down again. */
export class BuildingSystem {
  constructor(
    private readonly world: World,
    private readonly openings: OpeningSystem,
    private readonly inventory: InventorySystem,
  ) {
    openings.watch((id) => {
      const part = this.world.state.built.get(id) as PartId | undefined;
      if (part === undefined || openings.strengthOf(id) > 0) return;
      const { shape } = PARTS[part];
      // Around a door and a window the wall stays.
      if (shape === 'wall' || shape === 'barricade') this.remove(id);
    });
  }

  /** What the interact button builds from now on, or takes down. Nothing ends that. */
  choose(session: PlayerSession, what: BuildId | 'takeDown' | null, turn: Turn): void {
    session.building = what === null ? null : { what, turn };
    session.work = null;
  }

  /** One tick with the button held. Returns the progress from 0 to 1. Nothing is used up before the end. */
  work(session: PlayerSession, dt: number): number {
    const { building, state } = session;
    const canWork =
      state.status === 'alive' &&
      state.vehicle === '' &&
      !state.climbing &&
      heightAbove(state) <= BITE_HEIGHT;
    if (!building || !canWork) return 0;
    return building.what === 'takeDown'
      ? this.takeDown(session, dt)
      : this.build(session, building.what, building.turn, dt);
  }

  private build(session: PlayerSession, what: BuildId, turn: Turn, dt: number): number {
    const { state: world } = this.world;
    const parts = spotAhead(session.state, what, turn);
    if (whyNot(world, parts) || missingForBuild(what, world, session.state).length > 0) return 0;
    const key = `${what} ${parts[0]?.id ?? ''}`;
    return this.hammer(session, key, BUILD_SECONDS[what], dt, () => {
      this.use(session, BUILD_NEEDS[what]);
      for (const { id, part } of parts) this.place(id, part);
    });
  }

  private takeDown(session: PlayerSession, dt: number): number {
    const found = partAhead(this.world.state, session.state);
    if (!found) return 0;
    return this.hammer(session, `down ${found.id}`, BUILD.takeDownSeconds, dt, () => {
      this.remove(found.id);
      for (const { kind, quantity } of salvageOf(found.part)) {
        const taken = addItem(session.state, kind, quantity);
        if (taken < quantity) this.inventory.putDown(session.state, kind, quantity - taken);
      }
    });
  }

  private hammer(
    session: PlayerSession,
    key: string,
    seconds: number,
    dt: number,
    complete: () => void,
  ): number {
    if (session.work?.key !== key) session.work = { key, seconds: 0 };
    const { work } = session;
    const before = Math.floor(work.seconds / BUILD.noiseSeconds);
    work.seconds += dt;
    // Ticks do not add up to exactly two seconds.
    const isDone = work.seconds >= seconds - dt / 2;
    if (isDone || Math.floor(work.seconds / BUILD.noiseSeconds) > before) {
      this.world.makeNoise(session.state, NOISE.work, session);
    }
    if (!isDone) return work.seconds / seconds;
    session.work = null;
    complete();
    return 0;
  }

  /** From the bag first, and the rest from the stash. */
  private use({ state }: PlayerSession, needs: readonly Ingredient[]): void {
    const { town, stash } = this.world.state;
    for (const { kind, quantity } of needs) {
      const left = quantity - removeItem(state, kind, quantity);
      if (left > 0 && usesStash(town, state)) takeOut(stash, kind, left);
    }
  }

  private place(id: string, part: PartId): void {
    const { state } = this.world;
    const opening = openingOfBuilt(id, part);
    if (opening) this.openings.prepare(id, opening.health);
    state.built.set(id, part);
    this.changed();
    if (opening) this.openings.announce(id, true);
  }

  /** Roofs that have too little left to lie on come down with it. */
  private remove(id: string): void {
    const { built, openings } = this.world.state;
    if (!built.has(id)) return;
    built.delete(id);
    openings.delete(id);
    this.changed();
    this.openings.announce(id);
    for (const roof of unsupportedBy(this.world.state, id)) {
      this.remove(roof);
      const place = placeOfBuilt(roof);
      if (!place) continue;
      const { square } = BUILD;
      const middle = { x: (place.column + 0.5) * square, z: (place.row + 0.5) * square };
      this.world.makeNoise(middle, NOISE.collapse);
    }
  }

  private changed(): void {
    const { state } = this.world;
    state.builtVersion = (state.builtVersion + 1) & 0xffff;
  }

  /** Built roofs hold nobody. */
  update(): void {
    const { built } = this.world.state;
    if (built.size === 0) return;
    for (const { state } of this.world.sessions.values()) {
      if (state.vehicle !== '' || heightAbove(state) < BUILD.height) continue;
      const [column, row] = [state.x, state.z].map((at) => Math.floor(at / BUILD.square));
      if (column === undefined || row === undefined) continue;
      const roof = builtId({ axis: 'r', column, row });
      if (!built.has(roof)) continue;
      this.remove(roof);
      this.world.makeNoise(state, NOISE.work);
    }
  }
}

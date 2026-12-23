import {
  BARRICADE_IDS,
  BARRICADE_MAX_HEALTH,
  BARRICADES,
  distanceToStructure,
  PLANK_HEALTH,
  PLATE_HEALTH,
  REINFORCED_MAX_HEALTH,
  raycastStructures,
  StructureSet,
  TOWN,
  type BarricadeId,
  type Point,
} from '@brownout/shared';
import type { World } from '../rooms/World.js';

/** Each opening on its own. */
const BOARDS = Object.fromEntries(
  BARRICADE_IDS.map((id) => [id, new StructureSet([BARRICADES[id]])]),
) as Record<BarricadeId, StructureSet>;

/**
 * Boards over the safehouse openings. They stop zombies but not players, who squeeze past: nobody
 * can lock a teammate out, and client prediction does not depend on them.
 */
export class BarricadeSystem {
  /** Everything a zombie collides with. */
  colliders: StructureSet = TOWN;
  /** Changes whenever a way in opens or closes, so stored paths can be dropped. */
  version = 0;

  constructor(private readonly world: World) {
    for (const id of BARRICADE_IDS) world.state.barricades.set(id, 0);
  }

  isStanding(id: BarricadeId): boolean {
    return this.healthOf(id) > 0;
  }

  addPlank(id: BarricadeId): void {
    this.add(id, PLANK_HEALTH, BARRICADE_MAX_HEALTH);
  }

  addPlate(id: BarricadeId): void {
    this.add(id, PLATE_HEALTH, REINFORCED_MAX_HEALTH);
  }

  damage(id: BarricadeId, amount: number): void {
    this.set(id, this.healthOf(id) - amount);
  }

  /** The barricade directly between a zombie and where it wants to go, if it can reach it. */
  findBlocking(from: Point, towards: Point, reach: number): BarricadeId | null {
    const distance = Math.hypot(towards.x - from.x, towards.z - from.z);
    if (distance < 1e-6) return null;
    const direction = {
      x: (towards.x - from.x) / distance,
      y: 0,
      z: (towards.z - from.z) / distance,
    };
    // Not a spread: room state objects keep their fields on the prototype.
    const origin = { x: from.x, y: 1, z: from.z };
    for (const id of BARRICADE_IDS) {
      const box = BARRICADES[id];
      if (!this.isStanding(id) || distanceToStructure(from, box) > reach) continue;
      if (raycastStructures(origin, direction, reach * 2, BOARDS[id]) < reach * 2) return id;
    }
    return null;
  }

  private healthOf(id: BarricadeId): number {
    return this.world.state.barricades.get(id) ?? 0;
  }

  /** Never lowers what is there already. */
  private add(id: BarricadeId, amount: number, limit: number): void {
    const before = this.healthOf(id);
    this.set(id, Math.max(before, Math.min(limit, before + amount)));
  }

  private set(id: BarricadeId, health: number): void {
    const before = this.healthOf(id);
    const after = Math.max(0, health);
    this.world.state.barricades.set(id, after);
    if (before > 0 === after > 0) return;
    this.version += 1;
    this.colliders = TOWN.with(
      BARRICADE_IDS.filter((other) => this.isStanding(other)).map((other) => BARRICADES[other]),
    );
  }
}

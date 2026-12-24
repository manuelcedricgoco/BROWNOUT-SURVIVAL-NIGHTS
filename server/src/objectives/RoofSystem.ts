import {
  BITE_HEIGHT,
  hasFallen,
  heightAbove,
  NOISE,
  ROOFS,
  roofUnder,
  type Roof,
  type Standing,
} from '@brownout/shared';
import type { World } from '../rooms/World.js';
import type { LadderSystem } from './LadderSystem.js';

/** What is left of the roofs that the dead strike at from below. Nothing makes one whole again. */
export class RoofSystem {
  constructor(
    private readonly world: World,
    private readonly ladders: LadderSystem,
  ) {}

  /** The roof someone is on, or over. */
  under(at: Standing & { readonly y: number }): Roof | null {
    return heightAbove(at) > BITE_HEIGHT ? roofUnder(at, at.y, this.world.surroundings) : null;
  }

  /** Whoever stands on it when nothing is left falls into the house; see `stepMovement`. */
  damage(id: string, amount: number): void {
    const { roofs } = this.world.state;
    const roof = ROOFS.get(id);
    if (!roof || hasFallen(roofs, id)) return;
    const left = Math.max(0, (roofs.get(id) ?? roof.strength) - amount);
    roofs.set(id, left);
    if (left > 0) return;
    this.ladders.fallWith(id);
    this.world.makeNoise(roof.area, NOISE.collapse);
  }
}

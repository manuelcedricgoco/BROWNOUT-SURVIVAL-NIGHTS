import {
  climbableAhead,
  FALL,
  ladderAt,
  roofUnder,
  surroundings,
  type PlayerState,
  type StructureKind,
  type SurvivalState,
} from '@brownout/shared';
import { FallWatch } from '../player/FallWatch';
import type { SoundName } from './SoundBoard';

/** Metres between two rungs, two grips and two steps. */
const RUNG = 0.42;
const STEP = 1.2;
/** The beginning of a fall is too slow to be told from a step down. In metres. */
const UNNOTICED = 0.6;
const WIRE: ReadonlySet<StructureKind> = new Set<StructureKind>(['fence', 'car', 'jeepney']);

/** What one player's hands and feet sound like, on ladders, fences and roofs. */
export class Footing {
  private last: { readonly x: number; readonly y: number; readonly z: number } | null = null;
  private way = 0;
  private readonly falls = new FallWatch();

  update(state: SurvivalState, player: PlayerState, deltaSeconds: number): SoundName | null {
    const { x, y, z, vehicle, status, climbing, yaw } = player;
    const last = this.last;
    this.last = { x, y, z };
    if (!last || vehicle !== '' || status === 'dead') {
      this.last = vehicle === '' && status !== 'dead' ? this.last : null;
      return null;
    }
    const fallen = this.falls.update(y, deltaSeconds);
    if (fallen > FALL.audible - UNNOTICED) return 'landing';

    if (climbing) {
      this.way += Math.abs(y - last.y);
      if (this.way < RUNG) return null;
      this.way = 0;
      const around = surroundings(state);
      if (ladderAt(player, around)) return 'rung';
      const kind = climbableAhead(player, yaw, around);
      return kind && WIRE.has(kind) ? 'wire' : 'grip';
    }
    const roof = roofUnder(player, y, surroundings(state));
    if (!roof) {
      this.way = 0;
      return null;
    }
    this.way += Math.hypot(x - last.x, z - last.z);
    if (this.way < STEP) return null;
    this.way = 0;
    if (roof.shape.kind === 'flat') return 'grip';
    return roof.strength > THATCH ? 'sheet' : 'rustle';
  }
}

/** Thatched roofs are not as strong as this. */
const THATCH = 400;

import {
  directionFromAngles,
  floorHeight,
  PLAYER_EYE_HEIGHT,
  raycastStructures,
  surroundings,
  type Changes,
  type SurvivalState,
} from '@brownout/shared';
import type { CameraView } from '../scenes/TownScene';

const DISTANCE = 3.4;
/** Further back and higher, to see over the vehicle. */
const RIDING = { distance: 6, higher: 0.9 };

/** Lets a dead player follow the teammates who are still standing. */
export class Spectator {
  private target: string | null = null;

  /** The teammate being watched, or null when there is nobody left to watch. */
  pickTarget(state: SurvivalState, next = false): string | null {
    const standing: string[] = [];
    state.players.forEach((player, id) => {
      if (player.connected && player.status !== 'dead') standing.push(id);
    });
    const index = this.target === null ? -1 : standing.indexOf(this.target);
    if (index < 0 || next) this.target = standing[(index + 1) % standing.length] ?? null;
    return this.target;
  }

  /** Behind and above the teammate, but never on the other side of a wall. */
  view(
    state: Changes,
    position: { readonly x: number; readonly y: number; readonly z: number },
    yaw: number,
    pitch: number,
    riding = false,
  ): CameraView {
    const above = PLAYER_EYE_HEIGHT + 0.35 + (riding ? RIDING.higher : 0);
    const eye = { x: position.x, y: position.y + above, z: position.z };
    const forward = directionFromAngles(yaw, pitch);
    const back = { x: -forward.x, y: -forward.y, z: -forward.z };
    const distance = Math.max(
      0.3,
      raycastStructures(
        ...([eye, back, riding ? RIDING.distance : DISTANCE, surroundings(state)] as const),
      ) - 0.3,
    );
    const [x, z] = [eye.x + back.x * distance, eye.z + back.z * distance];
    return {
      x,
      y: Math.max(floorHeight({ x, z }) + 0.3, eye.y + back.y * distance),
      z,
      yaw,
      pitch,
    };
  }
}

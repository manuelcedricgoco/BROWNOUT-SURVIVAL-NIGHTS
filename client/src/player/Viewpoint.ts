import { seatPosition, type PlayerState } from '@brownout/shared';
import type { Controls } from '../controls/Controls';
import { angleBetween, smoothing } from '../environment/interpolation';
import type { VehiclePoses } from '../vehicles/VehiclePoses';
import { Offset } from './Offset';

interface Position {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** How fast someone who gets in turns to the front. */
const TURN_RATE = 8;

/** Where the local player sees from: on foot, or from a seat that turns the view along with it. */
export class Viewpoint {
  private last: Position | null = null;
  private place = '';
  private vehicleYaw = 0;
  /** How far the view still has to turn to the front. */
  private turning = 0;
  private readonly offset = new Offset();

  constructor(private readonly controls: Pick<Controls, 'yaw' | 'turnWith'>) {}

  /** The height of a player's feet, as if everyone in a seat were standing. */
  update(
    { vehicle, seat }: Pick<PlayerState, 'vehicle' | 'seat'>,
    onFoot: Position,
    poses: Pick<VehiclePoses, 'get'>,
    deltaSeconds: number,
  ): Position {
    const pose = poses.get(vehicle);
    const target = vehicle !== '' && pose ? seatPosition(vehicle, pose, seat) : onFoot;
    const place = pose ? `${vehicle} ${seat}` : '';
    this.offset.fade(deltaSeconds);
    if (this.last && place !== this.place) {
      this.offset.clear();
      this.offset.absorb({
        x: target.x - this.last.x,
        y: target.y - this.last.y,
        z: target.z - this.last.z,
      });
    }
    if (pose) {
      if (this.place === '') {
        this.vehicleYaw = pose.yaw;
        this.turning = this.last ? angleBetween(this.controls.yaw, pose.yaw) : 0;
      }
      const turned = this.turning * smoothing(TURN_RATE, deltaSeconds);
      this.turning -= turned;
      this.controls.turnWith(angleBetween(this.vehicleYaw, pose.yaw) + turned);
      this.vehicleYaw = pose.yaw;
    }
    this.place = place;
    const { offset } = this;
    this.last = { x: target.x + offset.x, y: target.y + offset.y, z: target.z + offset.z };
    return this.last;
  }
}

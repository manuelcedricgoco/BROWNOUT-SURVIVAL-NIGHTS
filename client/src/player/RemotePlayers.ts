import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import {
  heldWeapon,
  isDriver,
  seatPosition,
  type PlayerState,
  type Pose,
  type SurvivalState,
} from '@brownout/shared';
import { angleBetween, smoothing, turnTowards } from '../environment/interpolation';
import type { SoftShadows } from '../environment/SoftShadows';
import type { ModelLibrary } from '../models/ModelLibrary';
import { shownName } from '../multiplayer/blocking';
import type { VehiclePoses } from '../vehicles/VehiclePoses';
import { NameTag } from './NameTag';
import { Offset } from './Offset';
import { SimpleSurvivors } from './SimpleSurvivors';
import type { SurvivorBody } from './survivorBody';
import { SurvivorCrowd } from './SurvivorCrowd';

interface PlayerView {
  readonly root: TransformNode;
  /** Which of the players they are, for their looks. */
  readonly index: number;
  body: SurvivorBody;
  readonly tag: NameTag;
  /** The seat they were drawn in last, and what is left of the way there. */
  place: string;
  readonly offset: Offset;
  /** 1 right after an attack, fading to 0. */
  kick: number;
}

/** Draws teammates. A lamp in their hand shows which way they face and stands out in the dark. */
export class RemotePlayers {
  private readonly simple: SimpleSurvivors;
  private crowd: SurvivorCrowd | null = null;
  private readonly views = new Map<string, PlayerView>();

  constructor(
    private readonly scene: Scene,
    private readonly localSessionId: string,
    models?: ModelLibrary,
  ) {
    this.simple = new SimpleSurvivors(scene);
    if (!models) return;
    void SurvivorCrowd.load(scene, models).then((crowd) => {
      this.crowd = crowd;
      if (!crowd) return;
      // Those already here change their looks where they stand.
      for (const view of this.views.values()) {
        view.body.dispose();
        view.body = this.createBody(view.root, view.index);
      }
    });
  }

  /** Where a teammate is drawn right now, for spectating. */
  positionOf(sessionId: string): { x: number; y: number; z: number } | null {
    return this.views.get(sessionId)?.root.position ?? null;
  }

  playAttack(sessionId: string): void {
    const view = this.views.get(sessionId);
    if (view) view.kick = 1;
  }

  update(
    state: SurvivalState,
    poses: Pick<VehiclePoses, 'get'>,
    deltaSeconds: number,
    shadows: SoftShadows,
  ): void {
    const blend = smoothing(12, deltaSeconds);
    let next = 0;
    state.players.forEach((player, sessionId) => {
      const index = next++;
      if (sessionId === this.localSessionId) return;
      let view = this.views.get(sessionId);
      if (!view) {
        view = this.createView(sessionId, index);
        view.root.position.set(player.x, player.y, player.z);
        this.views.set(sessionId, view);
      }
      const { root, tag } = view;
      const visible = player.status !== 'dead' && player.connected;
      root.setEnabled(visible);

      const pose = poses.get(player.vehicle);
      const seated = pose !== null && player.vehicle !== '';
      const before = { x: root.position.x, y: root.position.y, z: root.position.z };
      let seat: number | null = null;
      if (seated) seat = sit(view, player, pose, deltaSeconds, blend);
      else {
        view.place = '';
        root.position.x += (player.x - root.position.x) * blend;
        root.position.y += (player.y - root.position.y) * blend;
        root.position.z += (player.z - root.position.z) * blend;
        root.rotation.y = turnTowards(root.rotation.y, player.yaw, blend);
        if (visible) shadows.place(root.position.x, root.position.y, root.position.z, 0.6);
      }

      view.kick = Math.max(0, view.kick - deltaSeconds * 4.5);
      const [dx, dz] = [root.position.x - before.x, root.position.z - before.z];
      const [sin, cos] = [Math.sin(root.rotation.y), Math.cos(root.rotation.y)];
      // Both hands on the wheel.
      const driving = isDriver(player);
      view.body.update({
        player,
        weapon: driving ? 'fists' : heldWeapon(player),
        driving,
        seat,
        legs: pose ? angleBetween(root.rotation.y, pose.yaw) : 0,
        ahead: dx * sin + dz * cos,
        aside: dx * cos - dz * sin,
        climbed: player.climbing && !seated ? root.position.y - before.y : null,
        kick: view.kick,
        deltaSeconds,
      });

      const downed = player.status === 'downed';
      const name = shownName(sessionId, player);
      tag.set(downed ? `${name} is down` : name, downed ? '#ff7a5c' : '#e9e2cf');
    });
    for (const [sessionId, { root, tag, body }] of this.views) {
      tag.update();
      if (state.players.has(sessionId)) continue;
      tag.dispose();
      body.dispose();
      root.dispose();
      this.views.delete(sessionId);
    }
    this.crowd?.update();
  }

  private createView(sessionId: string, index: number): PlayerView {
    const root = new TransformNode(`teammate-${sessionId}`, this.scene);
    return {
      root,
      index,
      body: this.createBody(root, index),
      tag: new NameTag(this.scene, sessionId, root),
      place: '',
      offset: new Offset(),
      kick: 0,
    };
  }

  private createBody(root: TransformNode, index: number): SurvivorBody {
    return this.crowd?.join(root, index) ?? this.simple.join(root, index);
  }
}

/** Puts someone in their seat, gliding there when they have just got in. Returns its height. */
function sit(
  view: PlayerView,
  player: PlayerState,
  pose: Pose,
  deltaSeconds: number,
  blend: number,
): number {
  if (player.vehicle === '') return 0;
  const { root, offset } = view;
  const seat = seatPosition(player.vehicle, pose, player.seat);
  const place = `${player.vehicle} ${player.seat}`;
  offset.fade(deltaSeconds);
  if (place !== view.place) {
    view.place = place;
    offset.clear();
    const { x, y, z } = root.position;
    offset.absorb({ x: seat.x - x, y: seat.y - y, z: seat.z - z });
  }
  root.position.set(seat.x + offset.x, seat.y + offset.y, seat.z + offset.z);
  // Drivers face the road. Passengers turn to what they look at, but their legs stay where they are.
  const facing = isDriver(player) ? pose.yaw : player.yaw;
  root.rotation.y = turnTowards(root.rotation.y, facing, isDriver(player) ? 1 : blend);
  return seat.y;
}

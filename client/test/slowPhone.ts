import { Decoder, Encoder } from '@colyseus/schema';
import {
  inputSchema,
  SurvivalState,
  TICK_MS,
  type PlayerInput,
  type PlayerState,
  type Pose,
  type VehicleKind,
} from '@brownout/shared';
// Only a helper for tests: nothing from the server may ever be imported in client/src.
import { seeded, simulation, type ana } from '../../server/test/garage.js';
import { Controls } from '../src/controls/Controls';
import { LocalPlayer } from '../src/player/LocalPlayer';
import { Viewpoint } from '../src/player/Viewpoint';
import { VehiclePoses } from '../src/vehicles/VehiclePoses';

export const FRAME = 1 / 60;

interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * A player's device on mobile data. Everything it sends reaches the match late, and what it knows is
 * decoded from what the match sent a while ago, as in a real room.
 */
export class SlowPhone {
  readonly controls = new Controls(() => undefined);
  readonly state = new SurvivalState();
  readonly player: LocalPlayer;
  readonly poses = new VehiclePoses();
  /** Where the player's feet are drawn. */
  eyes: Spot;
  /** How far the prediction was off, for every state that arrived. */
  corrections: number[] = [];
  private readonly encoder = new Encoder(simulation.world.state);
  private readonly decoder = new Decoder(this.state);
  private readonly view = new Viewpoint(this.controls);
  private readonly up = new Line<PlayerInput>();
  private readonly down = new Line<Uint8Array>();
  private readonly random = seeded(5);
  private now = 0;
  private nextTick = 0;

  /** `delay` is for each way, in milliseconds. A fifth of it varies. */
  constructor(
    private readonly session: typeof ana,
    private readonly delay: number,
  ) {
    this.decoder.decode(this.encoder.encodeAll().slice());
    this.encoder.discardChanges();
    this.controls.face(this.server.yaw, this.server.pitch);
    this.player = new LocalPlayer(this.server, this.controls, (input) => {
      this.up.send(inputSchema.parse(input), this.arrival());
    });
    this.player.reconcile(this.state, this.server);
    this.eyes = this.look(0);
  }

  /** The player as this device knows them. */
  get server(): PlayerState {
    return this.state.players.get(this.session.sessionId)!;
  }

  pose(kind: VehicleKind): Pose {
    return this.poses.get(kind)!;
  }

  /** One frame of the device, with everything that happens in the match meanwhile. */
  frame(): void {
    this.now += FRAME * 1000;
    while (this.nextTick <= this.now) {
      for (const input of this.up.receive(this.nextTick)) {
        simulation.players.queueInput(this.session, input);
      }
      simulation.step();
      this.down.send(this.encoder.encode().slice(), this.arrival());
      this.encoder.discardChanges();
      this.nextTick += TICK_MS;
    }
    for (const bytes of this.down.receive(this.now)) {
      this.decoder.decode(bytes);
      const before = this.position;
      this.player.reconcile(this.state, this.server);
      const { x, z } = this.position;
      this.corrections.push(Math.hypot(x - before.x, z - before.z));
    }
    this.player.update(FRAME, this.state, this.server.status === 'alive');
    this.eyes = this.look(FRAME);
  }

  run(seconds: number, eachFrame: (time: number) => void = () => undefined): void {
    for (let frame = 0; frame < seconds / FRAME; frame += 1) {
      eachFrame(frame * FRAME);
      this.frame();
    }
  }

  /** Where the prediction is: of the vehicle for a driver, else of the player. */
  private get position(): { x: number; z: number } {
    return this.player.driver?.motion ?? this.player.movement;
  }

  private look(deltaSeconds: number): Spot {
    this.poses.update(this.state, this.player.driving, deltaSeconds);
    const { renderPosition } = this.player;
    return this.view.update(this.server, renderPosition, this.poses, deltaSeconds);
  }

  private arrival(): number {
    return this.now + this.delay * (1 + 0.2 * this.random());
  }
}

/** Messages on their way. They arrive in the order in which they were sent. */
class Line<T> {
  private readonly messages: { readonly message: T; readonly due: number }[] = [];

  send(message: T, due: number): void {
    this.messages.push({ message, due: Math.max(due, this.messages.at(-1)?.due ?? 0) });
  }

  receive(now: number): T[] {
    const late = this.messages.findIndex(({ due }) => due > now);
    return this.messages.splice(0, late < 0 ? Infinity : late).map(({ message }) => message);
  }
}

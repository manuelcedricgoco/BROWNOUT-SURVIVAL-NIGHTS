import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import {
  ServerMessage,
  stepFlight,
  surroundings,
  SurvivalState,
  throwFrom,
  type ItemKind,
} from '@brownout/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { ana, newMatch, play, simulation } from '../../server/test/garage.js';
import { FireRenderer } from '../src/combat/FireRenderer';
import { ThrowRenderer } from '../src/combat/ThrowRenderer';
import { ItemRenderer } from '../src/environment/ItemRenderer';

const engine = new NullEngine();
afterAll(() => engine.dispose());

const FEET = { x: 5, y: 0, z: 0 };
let scene: Scene;
let state: SurvivalState;
let thrown: ThrowRenderer;
let fires: FireRenderer;
beforeEach(() => {
  scene = new Scene(engine);
  state = new SurvivalState();
  thrown = new ThrowRenderer(scene, new ItemRenderer(scene).templates);
  thrown.setLimit(20);
  fires = new FireRenderer(scene, undefined, (fire) => thrown.land('molotov', fire));
});

const update = (deltaSeconds = 1 / 60): void => thrown.update(surroundings(state), deltaSeconds);
const flying = () =>
  scene.meshes.filter((mesh) => mesh.name.startsWith('thrown-') && mesh.isEnabled());

/** Throws what is in the first slot, or what was put in it, and returns what everybody is told. */
function throwIt(kind: ItemKind, pitch = 0) {
  newMatch();
  Object.assign(ana.state, FEET);
  Object.assign(ana.state.slots[0]!, { kind, quantity: 1 });
  if (kind !== 'molotov') simulation.throwing.ready(ana, 0);
  simulation.drainEvents();
  simulation.combat.attack(ana, { yaw: 0, pitch });
  const event = simulation.drainEvents().find(({ type }) => type === ServerMessage.ItemThrown);
  if (event?.type !== ServerMessage.ItemThrown) throw new Error('Nothing was thrown');
  return event.payload;
}

describe('something in the air', () => {
  it('takes the same way as on the server', () => {
    thrown.throw('sardines', FEET, 0.4, -0.5);
    let flight = throwFrom(FEET, 0.4, -0.5);
    let compared = 0;
    for (let frame = 1; frame < 120; frame += 1) {
      update();
      if (frame % 3 !== 0) continue;
      const next = stepFlight(flight, 1 / 20);
      flight = next.flight;
      if (next.hit) break;
      const [can] = flying();
      if (!can) continue;
      const { x, y, z } = can.position;
      expect(Math.hypot(x - flight.x, y - flight.y, z - flight.z)).toBeLessThan(0.3);
      compared += 1;
    }
    expect(compared).toBeGreaterThan(20);
    for (let frame = 0; frame < 10; frame += 1) update();
    expect(flying()).toEqual([]);
  });

  it('is gone where the server says a bottle burns, also in front of a zombie', () => {
    const { kind, yaw, pitch, ...from } = throwIt('molotov');
    simulation.zombies.spawn('brute', { x: 5, z: 6 }, 1);
    // The event and the state reach this player 200 ms late.
    thrown.throw(kind, from, yaw, pitch);
    const burning = simulation.world.state.fires;
    let seen = 0;
    for (let tick = 0; tick < 40; tick += 1) {
      play(1 / 20);
      for (let frame = 0; frame < 3; frame += 1) {
        update();
        fires.update({ fires: burning, camera: FEET, visibility: 80, deltaSeconds: 1 / 60 });
      }
      if (burning.size === 0) seen += flying().length;
      else expect(flying()).toEqual([]);
    }
    expect(seen).toBeGreaterThan(3);
    expect(burning.size).toBe(1);
  });

  it('ends where the server says it landed, and leaves other things in the air', () => {
    thrown.throw('sardines', FEET, 0, 0.3);
    thrown.throw('scrap', FEET, 0, 0.3);
    for (let frame = 0; frame < 12; frame += 1) update();
    expect(flying()).toHaveLength(2);
    const { position } = flying()[0]!;
    thrown.land('sardines', { x: position.x, z: position.z + 1 });
    expect(flying()).toHaveLength(1);
    // Far from it something else of the kind has landed.
    thrown.land('scrap', { x: 80, z: 80 });
    expect(flying()).toHaveLength(1);
  });

  it('leaves nothing behind', () => {
    const { length } = scene.meshes;
    for (let index = 0; index < 30; index += 1) {
      thrown.throw('scrap', FEET, index, 0.2);
      for (let frame = 0; frame < 120; frame += 1) update();
    }
    expect(scene.meshes.length).toBe(length);
  });
});

import '@babylonjs/core/Culling/ray';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import {
  CONTAINERS,
  countOf,
  findInteraction,
  openingAt,
  OPENINGS,
  parkedAt,
  PLAYER_EYE_HEIGHT,
  safehouseOpening,
  TICK_SECONDS,
  type Target,
  type Vec3,
} from '@brownout/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { ana, ben, newMatch, play, simulation, vehicle } from '../../server/test/garage.js';
import { Controls } from '../src/controls/Controls';
import { Errand } from '../src/controls/Errand';
import { TapWatch } from '../src/controls/TapWatch';
import { directionThrough, pointedAt, type Pointed } from '../src/survival/pointing';

const FRONT = safehouseOpening('dalisay', 'front');
const door: Target = { kind: 'opening', id: FRONT };

beforeEach(() => {
  newMatch();
  Object.assign(ana.state, { x: 0, z: -14, y: 0, yaw: 0 });
  Object.assign(ben.state, { x: 44, z: -56 });
});

/** From Ana's eyes to a point of the world. */
function look(to: Vec3, finger = true): Pointed | null {
  const from = { x: ana.state.x, y: ana.state.y + PLAYER_EYE_HEIGHT, z: ana.state.z };
  const [x, y, z] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const length = Math.hypot(x, y, z);
  const direction = { x: x / length, y: y / length, z: z / length };
  return pointedAt(simulation.world.state, 'a', { from, direction }, finger);
}

/** The middle of the front door, at some height. */
function atDoor(y = 1.2, along = 0): Vec3 {
  const { passage } = OPENINGS.get(FRONT)!;
  return { x: passage.x + along, y, z: passage.z };
}

describe('the way through a point of the picture', () => {
  it('is the one that the camera draws there', () => {
    const engine = new NullEngine({
      ...{ renderWidth: 800, renderHeight: 360, textureSize: 512 },
      ...{ deterministicLockstep: false, lockstepMaxSteps: 1 },
    });
    const scene = new Scene(engine);
    const camera = new FreeCamera('eye', new Vector3(3, 1.6, -2), scene);
    camera.fov = 1.15;
    for (const [yaw, pitch] of [
      [0, 0],
      [1.1, 0.4],
      [4, -0.9],
    ] as const) {
      camera.rotation.set(pitch, yaw, 0);
      camera.computeWorldMatrix();
      scene.updateTransformMatrix();
      for (const [x, y] of [
        [0, 0],
        [-0.8, 0.5],
        [0.6, -0.9],
      ] as const) {
        const lens = { fov: camera.fov, aspect: engine.getAspectRatio(camera) };
        const ours = directionThrough({ yaw, pitch }, { x, y }, lens);
        const [across, down] = [((x + 1) / 2) * 800, ((1 - y) / 2) * 360];
        const { direction } = scene.createPickingRay(across, down, Matrix.Identity(), camera);
        const theirs = direction.normalize();
        expect(ours.x).toBeCloseTo(theirs.x, 4);
        expect(ours.y).toBeCloseTo(theirs.y, 4);
        expect(ours.z).toBeCloseTo(theirs.z, 4);
      }
    }
    engine.dispose();
  });
});

describe('what a tap points at', () => {
  it('is a closed door, and how far it is', () => {
    const pointed = look(atDoor());
    expect(pointed?.target).toEqual(door);
    expect(pointed?.distance).toBeCloseTo(2, 0);
    expect(look(atDoor(), false)?.target).toEqual(door);
    expect(look({ x: 0, y: 1.2, z: -25 })?.target ?? null).not.toEqual(door);
  });

  it('is an open doorway only for a finger, and only with nothing behind it', () => {
    simulation.openings.toggle(FRONT);
    expect(look(atDoor())?.target).toEqual(door);
    expect(look(atDoor(), false)).toBeNull();
    simulation.inventory.putDown({ x: 0, z: -10.5 }, 'scrap', 1);
    const [id] = [...simulation.world.state.items.keys()];
    expect(look({ x: 0, y: 0.2, z: -10.5 })?.target).toEqual({ kind: 'item', id });
    // The leaves stand at both ends of the doorway.
    const { width } = OPENINGS.get(FRONT)!.passage;
    expect(look(atDoor(1.2, width / 2 - 0.05), false)?.target).toEqual(door);
  });

  it('is never what one of the dead stands in front of', () => {
    simulation.zombies.spawn('walker', { x: 0, z: -13 }, 1);
    expect(look(atDoor())).toBeNull();
  });

  it('is an item, a teammate who is down, a vehicle or the table', () => {
    simulation.inventory.putDown({ x: 0.5, z: -14.8 }, 'wood', 1);
    const [id] = [...simulation.world.state.items.keys()];
    expect(look({ x: 0.5, y: 0.2, z: -14.8 })?.target).toEqual({ kind: 'item', id });
    Object.assign(ben.state, { x: -1, y: 0, z: -15, status: 'downed' });
    expect(look({ x: -1, y: 0.3, z: -15 })?.target).toEqual({ kind: 'player', id: 'b' });
    const { x, z } = parkedAt('tricycle', 'dalisay');
    Object.assign(vehicle('tricycle'), { x, z });
    Object.assign(ana.state, { x, z: z - 3 });
    expect(look({ x, y: 0.8, z })?.target).toEqual({ kind: 'vehicle', id: 'tricycle' });
    Object.assign(ana.state, { x: 3, z: -17 });
    expect(look({ x: 5.3, y: 0.8, z: -17 })?.target).toEqual({ kind: 'table', id: '' });
  });

  it('is every container on the island, from where hands get to it', () => {
    const { state } = simulation.world;
    let tried = 0;
    for (const { id, box } of CONTAINERS.values()) {
      const base = box.base ?? 0;
      const high = base + Math.min(1.2, (box.height - base) * 0.6);
      for (const [dx, dz] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ] as const) {
        const at = {
          x: box.x + dx * (box.width / 2 + 0.8),
          z: box.z + dz * (box.depth / 2 + 0.8),
        };
        Object.assign(ana.state, { ...at, y: base, yaw: 0 });
        const target: Target = { kind: 'container', id };
        if (!findInteraction(state, ana.state, 'a', target)) continue;
        tried += 1;
        expect(look({ x: box.x, y: high, z: box.z })?.target).toEqual(target);
        break;
      }
    }
    expect(tried).toBeGreaterThan(CONTAINERS.size * 0.9);
  });
});

describe('a tap', () => {
  const touch = (clientX: number, clientY: number, timeStamp: number, pointerId = 1) => ({
    ...{ clientX, clientY, timeStamp, pointerId },
  });

  it('is short and stays where it began', () => {
    const watch = new TapWatch();
    watch.down(touch(100, 80, 0));
    watch.move(touch(105, 82, 60));
    expect(watch.up(touch(105, 82, 200))).toEqual({ x: 100, y: 80 });
    expect(watch.up(touch(105, 82, 210))).toBeNull();
  });

  it('is not a finger that looks around, rests or was taken away', () => {
    const watch = new TapWatch();
    watch.down(touch(100, 80, 0));
    watch.move(touch(160, 80, 60));
    expect(watch.up(touch(100, 80, 120))).toBeNull();
    watch.down(touch(100, 80, 1000));
    expect(watch.up(touch(100, 80, 2500))).toBeNull();
    watch.down(touch(100, 80, 3000));
    watch.cancel();
    expect(watch.up(touch(100, 80, 3100))).toBeNull();
  });

  it('is also a finger that stays where it came down, once', () => {
    const watch = new TapWatch();
    watch.down(touch(100, 80, 0));
    expect(watch.rest(200)).toBeNull();
    expect(watch.rest(500)).toEqual({ x: 100, y: 80 });
    expect(watch.rest(900)).toBeNull();
    expect(watch.up(touch(100, 80, 1000))).toBeNull();
    watch.down(touch(100, 80, 2000));
    watch.move(touch(160, 80, 2100));
    expect(watch.rest(2600)).toBeNull();
  });

  it('belongs to one finger while another does something else', () => {
    const watch = new TapWatch();
    watch.down(touch(100, 80, 0));
    watch.down(touch(400, 80, 20, 2));
    expect(watch.up(touch(400, 80, 60, 2))).toBeNull();
    expect(watch.up(touch(100, 80, 100))).toEqual({ x: 100, y: 80 });
  });
});

describe('the button after a tap', () => {
  const controls = new Controls(() => undefined);
  /** Runs the game and the page together, as in GameSession, one tick after the other. */
  function run(errand: Errand, seconds: number): void {
    const { state } = simulation.world;
    for (let tick = 0; tick < Math.round(seconds / TICK_SECONDS); tick += 1) {
      const { target } = controls;
      play(TICK_SECONDS, [ana, target ? { interact: true, target } : {}]);
      const found = errand.target && findInteraction(state, ana.state, 'a', errand.target);
      errand.update(TICK_SECONDS, {
        doing: found ? `${found.type} ${'id' in found ? found.id : ''}` : null,
        done: ana.state.workProgress,
      });
    }
  }
  const isOpen = (): boolean => openingAt(simulation.world.state.openings, FRONT).open;

  it('opens a door once, and again with the next tap, however quickly that comes', () => {
    simulation.inventory.putDown(ana.state, 'wood', 1);
    const errand = new Errand(controls);
    errand.start(door, false);
    run(errand, 0.2);
    expect(isOpen()).toBe(true);
    errand.start(door, false);
    run(errand, 0.6);
    expect(isOpen()).toBe(false);
    run(errand, 1);
    expect(isOpen()).toBe(false);
    expect(errand.target).toBeUndefined();
  });

  it('is held until the work is done, and does it only once', () => {
    const { state } = simulation.world;
    Object.assign(ana.state, { x: 0, z: 3.6 });
    for (let piece = 0; piece < 3; piece += 1) {
      simulation.inventory.putDown(ana.state, 'scrap', 1);
      play(0.3, [ana, { interact: true }]);
    }
    play(0.1, [ana, {}]);
    const [before, delivered] = [countOf(ana.state, 'scrap'), state.scrapDelivered];
    const errand = new Errand(controls);
    errand.start({ kind: 'generator', id: '' }, true);
    run(errand, 8);
    expect(state.scrapDelivered).toBe(delivered + 1);
    expect(countOf(ana.state, 'scrap')).toBe(before - 1);
    expect(errand.target).toBeUndefined();
  });

  it('gives up when nothing comes of it, or something else lets go', () => {
    const errand = new Errand(controls);
    errand.start({ kind: 'item', id: 'gone' }, true);
    run(errand, 2);
    expect(errand.target).toBeUndefined();
    errand.start(door, true);
    run(errand, 0.1);
    controls.release();
    run(errand, 0.1);
    expect(errand.target).toBeUndefined();
    expect(controls.target).toBeNull();
  });
});

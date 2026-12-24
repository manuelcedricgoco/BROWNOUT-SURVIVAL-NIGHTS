import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import {
  distanceSquared,
  distanceToStructure,
  PLAYER_EYE_HEIGHT,
  PlayerState,
  STRUCTURES,
  surroundings,
  SurvivalState,
  VEHICLE_KINDS,
  VEHICLES,
  VehicleState,
  type VehicleKind,
} from '@brownout/shared';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { engineTone, loudestEngine } from '../src/audio/engines';
import { Lighting } from '../src/environment/Lighting';
import { MeshSketch } from '../src/environment/MeshSketch';
import { reshape, wholeOf } from '../src/models/kits';
import { ModelLibrary } from '../src/models/ModelLibrary';
import type { SoftShadows } from '../src/environment/SoftShadows';
import { RemotePlayers } from '../src/player/RemotePlayers';
import { Spectator } from '../src/player/Spectator';
import { headlightsFor } from '../src/vehicles/headlights';
import { VehiclePoses } from '../src/vehicles/VehiclePoses';
import { VehicleRenderer } from '../src/vehicles/VehicleRenderer';
import { VEHICLE_LOOKS } from '../src/vehicles/vehicleShapes';
import { fromDisk } from './assets';

const engine = new NullEngine();
const scene = new Scene(engine);
const material = new StandardMaterial('test', scene);
const shadows = { place: () => undefined } as unknown as SoftShadows;
vi.mock('../src/player/NameTag', () => ({
  NameTag: class {
    set = () => undefined;
    update = () => undefined;
    dispose = () => undefined;
  },
}));
afterAll(() => engine.dispose());

let state: SurvivalState;
let poses: VehiclePoses;
beforeEach(() => {
  state = new SurvivalState();
  for (const kind of VEHICLE_KINDS) {
    const { parked, health } = VEHICLES[kind];
    state.vehicles.set(kind, new VehicleState({ kind, ...parked, health, fuel: 45 }));
  }
  poses = new VehiclePoses();
  poses.update(state, null, 0);
});

const vehicle = (kind: VehicleKind): VehicleState => state.vehicles.get(kind)!;

function rider(id: string, kind: VehicleKind | '', seat = 0): PlayerState {
  const player = new PlayerState({ displayName: id, vehicle: kind, seat });
  state.players.set(id, player);
  return player;
}

const drivable = await new ModelLibrary(scene, fromDisk).kit('drivable');

function build(kind: VehicleKind, look: 'simple' | 'model') {
  const sketch = new MeshSketch();
  VEHICLE_LOOKS[kind].draw(sketch);
  const mesh = sketch.build(kind, scene, material);
  const model = wholeOf(drivable?.get(kind) ?? []);
  if (look === 'model' && model) reshape(mesh, model);
  return mesh;
}

const LOOKS = VEHICLE_KINDS.flatMap((kind) => [
  { kind, look: 'simple' as const },
  { kind, look: 'model' as const },
]);

describe('drawn vehicles', () => {
  it('have a model each, and wheels', () => {
    for (const kind of VEHICLE_KINDS) {
      expect(drivable?.has(kind), kind).toBe(true);
      expect(drivable?.has(`${kind}Wheel`), kind).toBe(true);
    }
  });

  it.each(LOOKS)(
    '$kind, $look, fills its length and width, and stands on its wheels',
    ({ kind, look }) => {
      const { length, width } = VEHICLES[kind];
      const { minimum, maximum } = build(kind, look).getBoundingInfo().boundingBox;
      expect(maximum.z).toBeLessThanOrEqual(length / 2 + 0.01);
      expect(minimum.z).toBeGreaterThanOrEqual(-length / 2 - 0.01);
      expect(maximum.x).toBeLessThanOrEqual(width / 2 + 0.01);
      expect(minimum.x).toBeGreaterThanOrEqual(-width / 2 - 0.01);
      expect(maximum.z - minimum.z).toBeGreaterThan(length * 0.85);
      expect(maximum.x - minimum.x).toBeGreaterThan(width * 0.8);
      expect(minimum.y).toBeGreaterThan(0.1);
      for (const { x, z, diameter } of VEHICLE_LOOKS[kind].wheels) {
        expect(Math.abs(z) + diameter / 2).toBeLessThanOrEqual(length / 2 + 0.01);
        expect(Math.abs(x)).toBeLessThan(width / 2);
      }
    },
  );

  it.each(LOOKS)('$kind, $look, leaves every seat a clear view ahead', ({ kind, look }) => {
    const mesh = build(kind, look);
    const positions = mesh.getVerticesData('position') ?? [];
    const indices = mesh.getIndices() ?? [];
    const corner = (at: number): Vector3 => Vector3.FromArray(positions, (indices[at] ?? 0) * 3);
    const triangles = Array.from({ length: indices.length / 3 }, (_, index) =>
      [0, 1, 2].map((point) => corner(index * 3 + point)),
    );
    /** Distance along a ray to the drawing, or Infinity. */
    const reach = (from: Vector3, direction: Vector3): number =>
      triangles.reduce((nearest, [a, b, c]) => {
        const [ab, ac] = [b!.subtract(a!), c!.subtract(a!)];
        const across = Vector3.Cross(direction, ac);
        const steep = Vector3.Dot(ab, across);
        if (Math.abs(steep) < 1e-9) return nearest;
        const offset = from.subtract(a!);
        const u = Vector3.Dot(offset, across) / steep;
        const side = Vector3.Cross(offset, ab);
        const v = Vector3.Dot(direction, side) / steep;
        const distance = Vector3.Dot(ac, side) / steep;
        const hit = u >= 0 && v >= 0 && u + v <= 1 && distance > 0;
        return hit ? Math.min(nearest, distance) : nearest;
      }, Infinity);
    VEHICLES[kind].seats.forEach(({ x, y, z }, seat) => {
      const eye = new Vector3(x, y + PLAYER_EYE_HEIGHT, z);
      for (let degrees = -10; degrees <= 10; degrees += 2) {
        const angle = (degrees * Math.PI) / 180;
        const ahead = new Vector3(0, Math.sin(angle), Math.cos(angle));
        // From the back one may just see the bonnet.
        const clear = z > -0.7 ? Infinity : 2.4;
        expect(reach(eye, ahead), `seat ${seat}, ${degrees} degrees`).toBeGreaterThanOrEqual(clear);
      }
      // Looking about, nothing is in their face either.
      for (let turn = 0; turn < Math.PI * 2; turn += 0.2) {
        const direction = new Vector3(Math.sin(turn), 0, Math.cos(turn));
        expect(reach(eye, direction), `seat ${seat}, turned ${turn}`).toBeGreaterThan(0.2);
      }
      // Posts beside the road ahead are thin enough to look past.
      let hidden = 0;
      for (let degrees = -55; degrees <= 55; degrees += 0.5) {
        const angle = (degrees * Math.PI) / 180;
        if (reach(eye, new Vector3(Math.sin(angle), 0, Math.cos(angle))) < 1) hidden += 0.5;
      }
      expect(hidden, `seat ${seat}, degrees hidden`).toBeLessThanOrEqual(8);
    });
  });

  it('stand where their poses are, roll their wheels, and disappear in the distance', () => {
    const renderer = new VehicleRenderer(scene);
    const show = (visibility = 60): void => {
      poses.update(state, null, 1 / 60);
      renderer.update({
        state,
        poses,
        camera: { x: 4, z: -4 },
        visibility,
        deltaSeconds: 1 / 60,
        shadows,
      });
    };
    show();
    const root = scene.getTransformNodeByName('vehicle-tricycle')!;
    expect(root.position.asArray()).toEqual([4, 0, -4]);
    expect(root.rotation.y).toBeCloseTo(Math.PI / 2);
    expect(root.isEnabled()).toBe(true);
    expect(scene.getTransformNodeByName('vehicle-sportsCar')!.isEnabled()).toBe(false);
    const wheel = root.getChildMeshes().find(({ name }) => name.includes('wheel'))!;
    const before = wheel.rotation.x;
    vehicle('tricycle').x += 0.3;
    for (let frame = 0; frame < 60; frame += 1) show();
    expect(root.position.x).toBeCloseTo(4.3, 1);
    expect(wheel.rotation.x).not.toBeCloseTo(before, 1);
  });

  it('are darker and smoke once they are wrecks, until they are repaired', () => {
    const renderer = new VehicleRenderer(scene);
    renderer.setParticleLimit(20);
    const show = (seconds: number): void => {
      for (let time = 0; time < seconds; time += 0.05) {
        renderer.update({
          state,
          poses,
          camera: { x: 4, z: -4 },
          visibility: 60,
          deltaSeconds: 0.05,
          shadows,
        });
      }
    };
    const smoke = (): number =>
      scene.meshes.filter((mesh) => mesh.name.startsWith('smoke-') && mesh.isEnabled()).length;
    const body = (): string => {
      const mesh = scene
        .getTransformNodesById('vehicle-tricycle')
        .at(-1)!
        .getChildMeshes()
        .find(({ name }) => name.includes('body')) as Mesh;
      // Without its colours nothing on it glows any more.
      return `${mesh.material!.name} ${mesh.useVertexColors ? 'coloured' : 'plain'}`;
    };
    show(1);
    const painted = body();
    expect(smoke()).toBe(0);
    vehicle('tricycle').health = 0;
    show(2);
    expect(smoke()).toBeGreaterThan(2);
    expect(painted).toBe('vehicles coloured');
    expect(body()).toBe('wrecks plain');
    vehicle('tricycle').health = 100;
    show(4);
    expect(smoke()).toBe(0);
    expect(body()).toBe(painted);
  });
});

describe('riders', () => {
  const draw = (players: RemotePlayers, seconds = 1 / 60): void => {
    for (let time = 0; time < seconds; time += 1 / 60) {
      poses.update(state, null, 1 / 60);
      players.update(state, poses, 1 / 60, shadows);
    }
  };

  it('sit in their seats, also while moving, and get out', () => {
    const players = new RemotePlayers(scene, 'me');
    const friend = rider('friend', 'policeCar', 1);
    const car = vehicle('policeCar');
    Object.assign(car, { x: 0, z: 0, yaw: 0, speed: 13 });
    draw(players, 2);
    for (let tick = 0; tick < 20; tick += 1) {
      car.z += 13 / 20;
      draw(players, 0.05);
      const at = players.positionOf('friend')!;
      const pose = poses.get('policeCar')!;
      expect(at.x - pose.x).toBeCloseTo(0.42, 2);
      expect(at.z - pose.z).toBeCloseTo(0.2, 2);
      expect(at.y).toBeCloseTo(-0.5, 2);
    }
    car.speed = 0;
    Object.assign(friend, { vehicle: '', seat: 0, x: 2, y: 0, z: car.z });
    draw(players, 1);
    expect(Math.sqrt(distanceSquared(players.positionOf('friend')!, friend))).toBeLessThan(0.05);
    expect(players.positionOf('friend')!.y).toBeCloseTo(0, 1);
  });

  it('glide into the seat instead of jumping there', () => {
    const players = new RemotePlayers(scene, 'me');
    const friend = rider('friend', '');
    const { x, z } = vehicle('tricycle');
    Object.assign(friend, { x: x - 1.5, z });
    draw(players);
    Object.assign(friend, { vehicle: 'tricycle', x, z });
    let last = players.positionOf('friend')!;
    last = { x: last.x, y: last.y, z: last.z };
    for (let frame = 0; frame < 60; frame += 1) {
      draw(players);
      const { x: nowX, y, z: nowZ } = players.positionOf('friend')!;
      expect(Math.hypot(nowX - last.x, nowZ - last.z)).toBeLessThan(0.35);
      last = { x: nowX, y, z: nowZ };
    }
    expect(last.y).toBeCloseTo(VEHICLES.tricycle.seats[0]!.y, 2);
  });

  it('are followed by spectators from behind and above, never from inside a wall', () => {
    const spectator = new Spectator();
    const state = new SurvivalState();
    for (const kind of VEHICLE_KINDS) {
      const { parked } = VEHICLES[kind];
      const seat = { x: parked.x, y: -0.5, z: parked.z };
      const near = STRUCTURES.filter((box) => distanceToStructure(parked, box) < 15);
      const ahead = spectator.view(state, seat, parked.yaw, 0.1, true);
      expect(ahead.y, kind).toBeGreaterThan(1.9);
      for (let yaw = 0; yaw < 6.2; yaw += 0.2) {
        const view = spectator.view(state, seat, yaw, 0.1, true);
        for (const box of near) {
          if (box.height > view.y) expect(distanceToStructure(view, box)).toBeGreaterThan(0.05);
        }
      }
    }
  });
});

describe('headlights', () => {
  it('shine for everyone inside while the driver has the light on and the engine runs', () => {
    const driver = rider('driver', 'policeCar', 0);
    const passenger = rider('passenger', 'policeCar', 2);
    const walker = rider('walker', '');
    expect(headlightsFor(state, driver, poses)).toBeNull();
    driver.flashlightOn = true;
    const beam = headlightsFor(state, driver, poses)!;
    const { x, z, yaw } = VEHICLES.policeCar.parked;
    expect(beam.yaw).toBeCloseTo(yaw);
    // From its front bumper.
    expect(Math.hypot(beam.x - x, beam.z - z)).toBeGreaterThan(1.8);
    expect(headlightsFor(state, passenger, poses)).toEqual(beam);
    expect(headlightsFor(state, walker, poses)).toBeNull();
    // Someone with a light of their own needs it to aim.
    passenger.flashlightOn = true;
    expect(headlightsFor(state, passenger, poses)).toBeNull();
    vehicle('policeCar').fuel = 0;
    expect(headlightsFor(state, driver, poses)).toBeNull();
  });

  it('are brighter, wider and reach further than a flashlight', () => {
    const lighting = new Lighting(scene, new StandardMaterial('glow', scene));
    const camera = new FreeCamera('eye', new Vector3(0, 1.6, 0), scene);
    camera.computeWorldMatrix();
    const update = (headlights: { x: number; y: number; z: number; yaw: number } | null): void =>
      lighting.update({
        around: surroundings(new SurvivalState()),
        phase: 'night',
        generatorOn: false,
        flashlightOn: true,
        headlights,
        underground: false,
        camera,
        deltaSeconds: 1,
      });
    const light = scene.lights.filter(({ name }) => name === 'flashlight').at(-1) as SpotLight;
    update(null);
    const hand = { angle: light.angle, range: light.range, z: light.position.z };
    const power = light.intensity;
    update({ x: 0, y: 0.7, z: 2, yaw: 1 });
    expect(light.angle).toBeGreaterThan(hand.angle);
    expect(light.range).toBeGreaterThan(hand.range);
    expect(light.intensity).toBeGreaterThan(power * 2);
    expect(light.position.asArray()).toEqual([0, 0.7, 2]);
    expect(Math.atan2(light.direction.x, light.direction.z)).toBeCloseTo(1);
    update(null);
    expect({ angle: light.angle, range: light.range, z: light.position.z }).toEqual(hand);
  });
});

describe('engines', () => {
  it('are heard while someone is at the wheel, the nearest one most', () => {
    const listener = { x: 0, z: 0 };
    expect(loudestEngine(state, listener)).toBeNull();
    // Not every vehicle is parked in the same town.
    Object.assign(vehicle('policeCar'), { x: 0, z: 25 });
    rider('a', 'tricycle');
    rider('b', 'policeCar');
    const engine = loudestEngine(state, listener)!;
    expect(engine.vehicle.kind).toBe('tricycle');
    expect(engine.loudness).toBeGreaterThan(0.5);
    vehicle('tricycle').fuel = 0;
    expect(loudestEngine(state, listener)!.vehicle.kind).toBe('policeCar');
    vehicle('policeCar').health = 0;
    expect(loudestEngine(state, listener)).toBeNull();
    vehicle('tricycle').fuel = 5;
    Object.assign(vehicle('tricycle'), { x: 100, z: 0 });
    expect(loudestEngine(state, listener)).toBeNull();
  });

  it('sound higher the faster they go', () => {
    for (const kind of VEHICLE_KINDS) {
      const { topSpeed } = VEHICLES[kind];
      const [idle, half, full] = [0, topSpeed / 2, topSpeed].map((speed) =>
        engineTone(kind, speed),
      );
      expect(half).toBeGreaterThan(idle! * 1.2);
      expect(full).toBeGreaterThan(half! * 1.2);
      expect(engineTone(kind, -4)).toBeGreaterThan(idle!);
    }
  });
});

import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import {
  CONTAINER_KINDS,
  CONTAINER_SIZES,
  CONTAINERS,
  ContainerState,
  KNOWN_BUILDINGS,
  OPENINGS,
  LadderState,
  OpeningState,
  STRONGROOMS,
  SurvivalState,
  type Opening,
  type Point,
} from '@brownout/shared';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { MatchAudio } from '../src/audio/MatchAudio';
import type { SoundBoard } from '../src/audio/SoundBoard';
import { Fittings, outwards } from '../src/environment/Fittings';
import { FITTING_SHAPES } from '../src/environment/fittingShapes';
import { createPaintedMaterial } from '../src/environment/materials';
import { MeshSketch } from '../src/environment/MeshSketch';

const engine = new NullEngine();
afterAll(() => engine.dispose());

const pick = (wanted: (opening: Opening) => boolean): Opening => {
  const found = [...OPENINGS.values()].find(wanted);
  if (!found) throw new Error('There is no such opening');
  return found;
};
const DOOR = pick(({ kind, building }) => kind === 'door' && building.startsWith('p'));
const WINDOW = pick(({ kind }) => kind === 'window');

function setUp() {
  const scene = new Scene(engine);
  const fittings = new Fittings(scene);
  const state = new SurvivalState();
  const show = (at: Point, seconds = 0.05): void => fittings.update(state, at, 200, seconds);
  /** Names of what is drawn within so many metres. */
  const seen = (at: Point, reach = 2.5): string[] =>
    scene.meshes
      .filter((mesh) => mesh.isAnInstance && mesh.isEnabled())
      .filter(({ position }) => Math.hypot(position.x - at.x, position.z - at.z) < reach)
      .map(({ name }) => name.replace('fitting-', ''))
      .sort();
  const set = (id: string, open: boolean, health: number, boards = 0): void => {
    state.openings.set(id, new OpeningState({ open, health, boards }));
  };
  return { scene, state, show, seen, set };
}

describe('ladders', () => {
  it('lean against their wall from the ground to over the roof, until someone takes them', () => {
    const { scene, state, show, seen } = setUp();
    const at = { x: 40, z: 40 };
    const ladder = { ...at, side: 1 as const, height: 3.2, roof: 'p0' };
    state.ladders.set('l', Object.assign(new LadderState(), ladder));
    show({ x: 0, z: 0 });
    expect(seen(at, 1)).toEqual(['ladder']);
    const mesh = scene.meshes.find(({ name }) => name === 'fitting-ladder');
    // Nearer to the wall in the east than whoever stands on it, with its front to them.
    expect(mesh?.position.x).toBeCloseTo(40.2);
    expect(Math.sin(mesh?.rotation.y ?? 0)).toBeCloseTo(-1);
    mesh?.computeWorldMatrix(true);
    const { minimumWorld, maximumWorld } = mesh!.getBoundingInfo().boundingBox;
    expect(minimumWorld.y).toBeCloseTo(0);
    expect(maximumWorld.y).toBeCloseTo(3.9);
    state.ladders.delete('l');
    show({ x: 0, z: 0 });
    expect(seen(at, 1)).toEqual([]);
  });
});

describe('doors and windows', () => {
  it('are whole until the room state says otherwise', () => {
    const { show, seen, set } = setUp();
    const { passage, material, id } = DOOR;
    show(passage);
    const leaf = `leaf-${material}`;
    expect(seen(passage).filter((name) => name === leaf)).toHaveLength(2);
    set(id, false, 0);
    show(passage);
    expect(seen(passage)).not.toContain(leaf);
    expect(seen(passage).filter((name) => name === `remains-${material}`)).toHaveLength(2);
  });

  it('lose their glass and keep the frame', () => {
    const { show, seen, set } = setUp();
    const at = WINDOW.passage;
    show(at);
    expect(seen(at, 0.1)).toEqual(['pane', 'windowFrame']);
    set(WINDOW.id, false, 0);
    show(at);
    expect(seen(at, 0.1)).toEqual(['shards', 'windowFrame']);
  });

  it('swing into the building, and only while someone watches', () => {
    const { scene, show, set } = setUp();
    const { passage, id, building, material } = DOOR;
    const leaves = () =>
      scene.meshes.filter(
        ({ name, position, isAnInstance }) =>
          isAnInstance &&
          name === `fitting-leaf-${material}` &&
          Math.hypot(position.x - passage.x, position.z - passage.z) < 2,
      );
    /** Where the free edge of a leaf is. */
    const edges = () =>
      leaves().map(({ position, rotation }) => ({
        x: position.x + Math.cos(rotation.y),
        z: position.z - Math.sin(rotation.y),
      }));
    const area = KNOWN_BUILDINGS.get(building)!.area;
    const fromMiddle = ({ x, z }: Point): number =>
      passage.width > passage.depth ? Math.abs(z - area.z) : Math.abs(x - area.x);
    show(passage);
    const closed = edges().map(fromMiddle);
    set(id, true, DOOR.health);
    show(passage, 0.05);
    const moving = edges().map(fromMiddle);
    show(passage, 1);
    const open = edges().map(fromMiddle);
    expect(open).toHaveLength(2);
    open.forEach((distance, index) => {
      expect(distance).toBeLessThan(closed[index]! - 0.8);
      expect(moving[index]).toBeGreaterThan(distance + 0.1);
    });
    // Whoever comes along later finds it open.
    show({ x: passage.x + 500, z: passage.z });
    show(passage, 0.001);
    expect(edges().map(fromMiddle)[0]).toBeCloseTo(open[0]!);
  });

  it('show the boards that are left, and the plate on top of them', () => {
    const { show, seen, set } = setUp();
    const { passage, id, health } = pick((opening) => opening.id === 'dalisay.side');
    const boards = (left: number): string[] => {
      set(id, false, health, left);
      show(passage);
      return seen(passage).filter((name) => /^pla(nk|te)/.test(name));
    };
    expect(boards(0)).toEqual([]);
    expect(boards(50)).toEqual(['plank-0']);
    expect(boards(180)).toEqual(['plank-0', 'plank-1', 'plank-2']);
    expect(boards(181)).toEqual(['plank-0', 'plank-1', 'plank-2', 'plate']);
    expect(boards(300)).toEqual(['plank-0', 'plank-1', 'plank-2', 'plate']);
  });

  it('are boarded up on the outside', () => {
    const { scene, show, set } = setUp();
    for (const { id, health, passage, building } of [DOOR, WINDOW]) {
      set(id, false, health, 60);
      show(passage);
      const plank = scene.meshes.find(
        ({ name, position }) =>
          name === 'fitting-plank-0' &&
          Math.hypot(position.x - passage.x, position.z - passage.z) < 1,
      )!;
      const { area } = KNOWN_BUILDINGS.get(building)!;
      const away = ({ x, z }: Point): number => Math.hypot(x - area.x, z - area.z);
      expect(away(plank.position)).toBeGreaterThan(away(passage));
    }
  });

  it('show how they are locked', () => {
    const { state, show, seen } = setUp();
    const { passage, building } = DOOR;
    state.locks.set(building, 'key');
    show(passage);
    expect(seen(passage)).toContain('padlock');
    state.locks.delete(building);
    show(passage);
    expect(seen(passage)).not.toContain('padlock');

    const room = STRONGROOMS[0]!;
    const door = KNOWN_BUILDINGS.get(room)!.openings[0]!.passage;
    state.locks.set(room, 'pin');
    show(door);
    expect(seen(door, 4)).toContain('keypad-locked');
    state.locks.delete(room);
    show(door);
    expect(seen(door, 4)).toContain('keypad-open');
  });

  it('look away from their building', () => {
    for (const opening of OPENINGS.values()) {
      const { passage, building } = opening;
      const { area } = KNOWN_BUILDINGS.get(building)!;
      const turn = outwards(opening);
      const ahead = { x: passage.x + Math.sin(turn), z: passage.z + Math.cos(turn) };
      const inside = (at: Point): boolean =>
        Math.abs(at.x - area.x) < area.width / 2 && Math.abs(at.z - area.z) < area.depth / 2;
      expect(inside(ahead), opening.id).toBe(false);
    }
  });

  it('are only drawn nearby, and use their meshes again', () => {
    const { scene, show, seen } = setUp();
    show(DOOR.passage);
    show({ x: DOOR.passage.x + 1000, z: 0 });
    expect(seen(DOOR.passage)).toEqual([]);
    show(DOOR.passage);
    const count = scene.meshes.length;
    for (let round = 0; round < 5; round += 1) {
      show({ x: DOOR.passage.x + 1000, z: 0 });
      show(DOOR.passage);
    }
    expect(scene.meshes.length).toBe(count);
  });
});

describe('containers', () => {
  it('open once someone has looked inside', () => {
    const { state, show, seen } = setUp();
    const [id, { box, kind }] = [...CONTAINERS][0]!;
    show(box);
    expect(seen(box, 0.1)).toEqual([kind]);
    state.containers.set(id, new ContainerState());
    show(box);
    expect(seen(box, 0.1)).toEqual([`${kind}-open`]);
  });

  it.each(CONTAINER_KINDS)('%s is as large as what one bumps into', (kind) => {
    const scene = new Scene(engine);
    const { width, depth, height } = CONTAINER_SIZES[kind];
    const sketch = new MeshSketch();
    FITTING_SHAPES[kind]!(sketch);
    const mesh = sketch.build(kind, scene, createPaintedMaterial(scene, 'any'));
    const { minimum, maximum } = mesh.getBoundingInfo().boundingBox;
    expect(maximum.x - minimum.x).toBeCloseTo(width, 0);
    expect(maximum.z).toBeLessThan(depth / 2 + 0.1);
    expect(minimum.z).toBeGreaterThan(-depth / 2 - 0.1);
    expect(maximum.y).toBeCloseTo(height, 0);
  });
});

describe('the sounds of doors', () => {
  it('tell what has happened, but not what was so before', () => {
    const played: string[] = [];
    const audio = new MatchAudio({
      play: (name: string) => played.push(name),
      setListener: vi.fn(),
      setAmbience: vi.fn(),
      setEngine: vi.fn(),
      setHorn: vi.fn(),
    } as unknown as SoundBoard);
    const { state, set } = setUp();
    const heard = (): string[] => {
      played.length = 0;
      audio.update(state, { ...DOOR.passage, yaw: 0 }, 100, 0.01);
      return [...played];
    };
    set(DOOR.id, true, DOOR.health);
    expect(heard()).toEqual([]);
    state.openings.delete(DOOR.id);
    expect(heard()).toEqual(['doorClose']);
    set(DOOR.id, true, DOOR.health);
    expect(heard()).toEqual(['doorOpen']);
    set(DOOR.id, false, DOOR.health - 9);
    expect(heard()).toEqual(['crack']);
    set(DOOR.id, false, DOOR.health - 9, 60);
    expect(heard()).toEqual(['hammer']);
    set(DOOR.id, false, 0);
    expect(heard()).toEqual(expect.arrayContaining(['splinter']));
    set(WINDOW.id, false, 0);
    expect(heard()).toEqual(['glass']);
    state.containers.set('c0', new ContainerState());
    expect(heard()).toEqual(['container']);
    state.locks.set(DOOR.building, 'key');
    expect(heard()).toEqual([]);
    state.locks.delete(DOOR.building);
    expect(heard()).toEqual(['lock']);
  });
});

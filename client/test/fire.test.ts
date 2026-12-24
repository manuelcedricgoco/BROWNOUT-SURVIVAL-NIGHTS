import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { FireState, floorHeight, SurvivalState, type Point } from '@brownout/shared';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MatchAudio } from '../src/audio/MatchAudio';
import type { SoundBoard } from '../src/audio/SoundBoard';
import { FireRenderer } from '../src/combat/FireRenderer';

const engine = new NullEngine();
afterAll(() => engine.dispose());

let scene: Scene;
let state: SurvivalState;
let renderer: FireRenderer;
beforeEach(() => {
  scene = new Scene(engine);
  state = new SurvivalState();
  renderer = new FireRenderer(scene);
  renderer.setLimit(20);
});

const FEET = { x: 5, y: 0, z: 0 };
const update = (deltaSeconds = 1 / 60, fires = state.fires, camera: Point = FEET): void =>
  renderer.update({
    fires,
    camera,
    visibility: 80,
    deltaSeconds,
  });
const shown = (name: string) =>
  scene.meshes.filter((mesh) => mesh.name.startsWith(name) && mesh.isEnabled() && mesh.isVisible);
const light = (id: string, x = 5, z = 5): void => {
  state.fires.set(id, new FireState({ x, z }));
};

describe('fires', () => {
  it('are there for as long as the state says, on the floor they burn on', () => {
    light('a');
    light('b', -88, -86);
    update();
    const places = shown('flames').map(({ position }) => [position.x, position.z]);
    expect(places).toContainEqual([5, 5]);
    // Further away than one can see.
    expect(places).not.toContainEqual([-88, -86]);
    update(1 / 60, state.fires, { x: -88, z: -80 });
    const [below] = shown('flames').filter(({ position }) => position.x === -88);
    expect(below!.position.y).toBeCloseTo(floorHeight({ x: -88, z: -86 }), 1);
    state.fires.clear();
    update();
    expect(shown('flames')).toEqual([]);
  });

  it('leave nothing behind', () => {
    for (let index = 0; index < 4; index += 1) light(`${index}`);
    for (let frame = 0; frame < 60; frame += 1) update();
    const { length } = scene.meshes;
    for (let index = 4; index < 54; index += 1) {
      state.fires.delete(`${index - 4}`);
      light(`${index}`);
      for (let frame = 0; frame < 30; frame += 1) update();
    }
    expect(scene.meshes.length).toBeLessThanOrEqual(length + 3);
  });

  it('add no light', () => {
    light('a');
    update();
    expect(scene.lights).toEqual([]);
  });

  it('are heard when they start, but not by who arrives while they burn', () => {
    const played: string[] = [];
    const sounds = {
      play: (name: string) => played.push(name),
      setListener: vi.fn(),
      setAmbience: vi.fn(),
      setEngine: vi.fn(),
      setHorn: vi.fn(),
    } as unknown as SoundBoard;
    const audio = new MatchAudio(sounds);
    const listener = { x: 5, z: 0, yaw: 0 };
    light('a');
    audio.update(state, listener, 100, 0.01);
    expect(played).not.toContain('shatter');
    light('b');
    audio.update(state, listener, 100, 0.01);
    audio.update(state, listener, 100, 0.01);
    expect(played.filter((name) => name === 'shatter')).toHaveLength(1);
    for (let frame = 0; frame < 300; frame += 1) audio.update(state, listener, 100, 1 / 60);
    expect(played).toContain('crackle');
  });
});

import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { SurvivalState } from '@brownout/shared';
import { afterAll, expect, it } from 'vitest';
import { Safehouse } from '../src/environment/Safehouse';

const engine = new NullEngine();
afterAll(() => engine.dispose());

it('shows the boards that are left, and the plate on top of them', () => {
  const scene = new Scene(engine);
  const safehouse = new Safehouse(scene);
  const state = new SurvivalState();
  const shown = (health: number): string[] => {
    state.barricades.set('front', health);
    safehouse.update(state, 0, 0.05);
    return scene.meshes
      .filter((mesh) => mesh.name.endsWith('-front') || mesh.name.includes('-front-'))
      .filter((mesh) => mesh.isEnabled())
      .map((mesh) => mesh.name.split('-')[0] ?? '');
  };
  const boards = (count: number): string[] => Array.from({ length: count }, () => 'plank');
  expect(shown(0)).toEqual([]);
  expect(shown(50)).toEqual(boards(1));
  expect(shown(180)).toEqual(boards(3));
  expect(shown(181)).toEqual([...boards(3), 'plate']);
  expect(shown(300)).toEqual([...boards(3), 'plate']);
});

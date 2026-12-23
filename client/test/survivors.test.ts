import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import {
  MAX_SLOTS,
  PlayerState,
  SlotState,
  SurvivalState,
  WEAPON_IDS,
  type WeaponId,
} from '@brownout/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoftShadows } from '../src/environment/SoftShadows';
import { ItemRenderer } from '../src/environment/ItemRenderer';
import { ModelLibrary } from '../src/models/ModelLibrary';
import { RemotePlayers } from '../src/player/RemotePlayers';
import { VehiclePoses } from '../src/vehicles/VehiclePoses';
import { fromDisk } from './assets';

// Name tags are painted, which takes a browser.
vi.mock('../src/player/NameTag', () => ({
  NameTag: class {
    set(): void {}
    update(): void {}
    dispose(): void {}
  },
}));

const engine = new NullEngine();
const scene = new Scene(engine);
const library = new ModelLibrary(scene, fromDisk);
const shadows = { place: () => undefined } as unknown as SoftShadows;
const poses = new VehiclePoses();
let state: SurvivalState;
let players: RemotePlayers;

afterAll(() => engine.dispose());
beforeAll(async () => {
  await Promise.all([library.load('survivor'), library.kit('weapons')]);
});
beforeEach(async () => {
  state = new SurvivalState();
  players = new RemotePlayers(scene, 'me', library);
  await new Promise((resolve) => setTimeout(resolve));
});

function join(id: string, weapon: WeaponId | '' = ''): PlayerState {
  const player = new PlayerState({ displayName: id });
  for (let slot = 0; slot < MAX_SLOTS; slot += 1) player.slots.push(new SlotState({}));
  const [first] = player.slots;
  if (first && weapon !== '' && weapon !== 'fists')
    Object.assign(first, { kind: weapon, quantity: 1 });
  state.players.set(id, player);
  return player;
}
const draw = (frames = 1): void => {
  for (let frame = 0; frame < frames; frame += 1) players.update(state, poses, 1 / 30, shadows);
};
const partsOf = (id: string): AbstractMesh[] =>
  scene.getTransformNodeByName(`teammate-${id}`)?.getChildMeshes() ?? [];
const names = (id: string): string[] =>
  partsOf(id)
    .filter((mesh) => mesh.isEnabled())
    .map(({ name }) => name.replace('teammate-', '').replace(`-teammate-${id}`, ''));

describe('teammates with models', () => {
  it('show what they wear, and change it', () => {
    const player = join('wearer');
    draw();
    expect(names('wearer')).toEqual(expect.arrayContaining(['legs', 'shirt', 'smallBackpack']));
    Object.assign(player, { clothing: 'hoodie', vest: 'policeVest', backpack: 'militaryBackpack' });
    draw();
    expect(names('wearer')).toEqual(
      expect.arrayContaining(['hoodie', 'policeVest', 'militaryBackpack']),
    );
    expect(names('wearer')).not.toContain('smallBackpack');
  });

  it.each(WEAPON_IDS)('hold %s in front of them, in their right hand', (id) => {
    join(`with-${id}`, id);
    draw(20);
    const weapon = partsOf(`with-${id}`).find(({ name }) => name.startsWith(`teammate-${id}-`));
    if (id === 'fists') {
      expect(weapon).toBeUndefined();
      return;
    }
    const at = weapon?.position ?? Vector3.Zero();
    expect(at.x).toBeGreaterThan(0);
    expect(at.x).toBeLessThan(0.45);
    expect(at.y).toBeGreaterThan(0.95);
    expect(at.y).toBeLessThan(1.5);
    expect(at.z).toBeGreaterThan(0.2);
    expect(at.z).toBeLessThan(0.7);
  });

  it('put everything away when they are down', () => {
    const player = join('downed', 'shotgun');
    player.flashlightOn = true;
    draw();
    expect(names('downed')).toEqual(expect.arrayContaining(['shotgun', 'flashlight']));
    player.status = 'downed';
    draw();
    expect(names('downed')).not.toContain('shotgun');
    expect(names('downed')).not.toContain('flashlight');
  });

  it('leave nothing behind, so others can take their place', () => {
    for (let round = 0; round < 5; round += 1) {
      for (let index = 0; index < 7; index += 1) join(`${round}-${index}`, 'pistol');
      draw(2);
      expect(names(`${round}-6`)).toContain('legs');
      state.players.clear();
      draw();
      expect(partsOf(`${round}-6`)).toHaveLength(0);
    }
  });
});

describe('items with models', () => {
  it('replace the simple ones, also those that lie there already', async () => {
    const items = new ItemRenderer(scene, library);
    expect(await items.modelled).toBe(true);
    for (const mesh of Object.values(items.templates)) {
      expect(mesh.isVerticesDataPresent('uv'), mesh.name).toBe(true);
      const { extendSize } = mesh.getBoundingInfo().boundingBox;
      expect(Math.max(...extendSize.asArray()), mesh.name).toBeLessThan(0.7);
    }
  });

  it('keep their simple shapes when there are no models', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
    const missing = new ModelLibrary(scene, () => Promise.reject(new Error('404')));
    const items = new ItemRenderer(scene, missing);
    expect(await items.modelled).toBe(false);
    expect(items.templates.fuel.getTotalVertices()).toBeGreaterThan(0);
    warn.mockRestore();
  });
});

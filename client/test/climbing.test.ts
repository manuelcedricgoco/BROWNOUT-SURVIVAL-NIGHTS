import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import {
  HEARTS,
  LadderState,
  PLAN_BUILDINGS,
  PlayerState,
  roofHeight,
  ROOFS,
  SlotState,
  STRUCTURES,
  SurvivalState,
  type PlanId,
  type Roof,
} from '@brownout/shared';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { Footing } from '../src/audio/Footing';
import { MatchAudio } from '../src/audio/MatchAudio';
import type { SoundBoard, SoundName } from '../src/audio/SoundBoard';
import { paintSlopes } from '../src/environment/interiors';
import { MeshSketch } from '../src/environment/MeshSketch';
import { buildTown } from '../src/environment/Town';
import { build, loadTownKit } from '../src/environment/townModels';
import { districtsOf, keyOf, piecesIn, roofOver } from '../src/environment/townPieces';
import { ModelLibrary } from '../src/models/ModelLibrary';
import { FallWatch } from '../src/player/FallWatch';
import { Shake } from '../src/scenes/Shake';
import { ClimbHint } from '../src/survival/ClimbHint';
import { interactionPrompt, roofWarning } from '../src/survival/prompts';
import { fromDisk } from './assets';

const engine = new NullEngine();
const scene = new Scene(engine);
afterAll(() => engine.dispose());

function first(plan: PlanId): Roof {
  const roof = ROOFS.get(`p${PLAN_BUILDINGS.findIndex((building) => building.plan === plan)}`);
  if (!roof) throw new Error(`No roof on any ${plan}`);
  return roof;
}

/** The highest of what is drawn at a point, in the middle of a triangle or not. */
function topAt(
  { positions, indices }: Pick<VertexData, 'positions' | 'indices'>,
  { x, z }: { x: number; z: number },
): number {
  let top = -Infinity;
  if (!positions || !indices) return top;
  for (let index = 0; index < indices.length; index += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => {
      const at = (indices[index + corner] ?? 0) * 3;
      return [positions[at] ?? 0, positions[at + 1] ?? 0, positions[at + 2] ?? 0] as const;
    });
    if (!a || !b || !c) continue;
    const area = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(area) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / area;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / area;
    if (u < 0 || v < 0 || u + v > 1) continue;
    top = Math.max(top, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
  }
  return top;
}

/** Points all over a roof, away from its ridge, where things such as antennas stand. */
function* over({ area }: Roof): Generator<{ x: number; z: number }> {
  for (const across of [-0.45, -0.31, -0.17, 0.17, 0.31, 0.45]) {
    for (const along of [-0.45, -0.31, -0.17, 0.17, 0.31, 0.45]) {
      yield { x: area.x + across * area.width, z: area.z + along * area.depth };
    }
  }
}

describe('a roof', () => {
  const kinds: PlanId[] = ['kubo', 'smallHouse', 'largeHouse', 'clinic', 'shop', 'workshop'];

  it('is as high as people walk on it, in simple shapes', () => {
    for (const plan of kinds.slice(0, 4)) {
      const roof = first(plan);
      const sketch = new MeshSketch();
      paintSlopes(sketch, roof, '#ffffff');
      const mesh = sketch.build('roof', scene, new StandardMaterial('roof', scene));
      const data = { positions: mesh.getVerticesData('position'), indices: mesh.getIndices() };
      for (const point of over(roof)) {
        const off = topAt(data, point) - roofHeight(roof, point);
        // A hipped one ends in a point there, and feet on a flat top.
        const most = roof.shape.kind === 'hip' ? 0.65 : 0.05;
        expect(off, plan).toBeGreaterThan(-0.05);
        expect(off, plan).toBeLessThan(most);
      }
      mesh.dispose();
    }
  });

  it('is as high as people walk on it, as a model, whichever way the house is turned', async () => {
    const kit = await loadTownKit(new ModelLibrary(scene, fromDisk));
    if (!kit) throw new Error('No models');
    const wanted = new Map<string, Roof>();
    PLAN_BUILDINGS.forEach(({ plan, turn }, index) => {
      const roof = ROOFS.get(`p${index}`);
      if (roof) wanted.set(`${plan} ${turn}`, roof);
    });
    for (const id of ['hospital', 'barracks', 'armory', 'stores', 'dalisay']) {
      const roof = ROOFS.get(id);
      if (roof) wanted.set(id, roof);
    }
    expect(wanted.size).toBeGreaterThan(20);
    for (const [name, roof] of wanted) {
      const { x, z } = roof.area;
      const pieces = districtsOf(roof.id)
        .flatMap((key) => [...piecesIn(key, 'buildings')])
        .filter((piece) => /Roof$/.test(piece.piece.kind))
        .filter((piece) => Math.hypot(piece.x - x, piece.z - z) < 12);
      const data = build(kit, pieces).solid;
      if (!data) throw new Error(`${name} is not drawn`);
      const wrong = [...over(roof)]
        .map((point) => topAt(data, point) - roofHeight(roof, point))
        // Steps of a hipped roof, curbs, tyres and sandbags. Feet sink into nothing deeper than that.
        .filter((off) => off < -0.2 || off > 0.3);
      expect(wrong.length, `${name}: ${wrong.join(' ')}`).toBeLessThan(3);
    }
  });

  it('leaves beams and rubble when it comes down, and the walls stay', () => {
    const house = PLAN_BUILDINGS.find(({ plan }) => plan === 'smallHouse');
    const roof = house && roofOver(house);
    if (!house || !roof) throw new Error('No house');
    const key = keyOf(house);
    const kinds = (fallen?: ReadonlySet<string>): string[] =>
      [...piecesIn(key, 'buildings', fallen)]
        .filter(({ x, z }) => x === house.x && z === house.z)
        .map(({ piece }) => piece.kind);
    expect(kinds()).toEqual(['smallHousePlan', 'smallHouseRoof']);
    expect(kinds(new Set([roof.id]))).toEqual(['smallHousePlan', 'ruin']);
  });

  it('is drawn anew where it comes down, and nowhere else', () => {
    const own = new Scene(engine);
    const town = buildTown(own);
    const roof = first('smallHouse');
    const look = (): void => {
      // The clock stands still, so all of it is built within one frame, however busy the computer is.
      const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
      town.show(roof.area, 50, 0);
      clock.mockRestore();
    };
    look();
    const [key = ''] = districtsOf(roof.id);
    const before = [...town.meshes()].filter(({ name }) => name.startsWith('district-'));
    const nothing = { felled: new Map<string, number>(), stripped: new Map() };
    town.follow({ ...nothing, roofs: new Map([[roof.id, 50]]) });
    look();
    expect([...town.meshes()].filter(({ name }) => name.startsWith('district-'))).toEqual(before);
    town.follow({ ...nothing, roofs: new Map([[roof.id, 0]]) });
    look();
    const after = [...town.meshes()].filter(({ name }) => name.startsWith('district-'));
    const fresh = after.filter((mesh) => !before.includes(mesh));
    expect(fresh.map(({ name }) => name)).toEqual([`district-${key}`]);
    own.dispose();
  });
});

function setUp() {
  const state = new SurvivalState();
  state.town = 'dalisay';
  state.phase = 'day';
  const ana = new PlayerState();
  state.players.set('ana', ana);
  return { state, ana };
}

describe('what hands and feet sound like', () => {
  function heard(
    move: (step: number, player: PlayerState) => void,
    steps: number,
    prepare: (state: SurvivalState, player: PlayerState) => void,
  ): Set<SoundName> {
    const { state, ana } = setUp();
    prepare(state, ana);
    const footing = new Footing();
    const sounds = new Set<SoundName>();
    for (let step = 0; step < steps; step += 1) {
      move(step, ana);
      // Three frames for every tick.
      for (let frame = 0; frame < 3; frame += 1) {
        const sound = footing.update(state, ana, 1 / 60);
        if (sound) sounds.add(sound);
      }
    }
    return sounds;
  }

  it('is wire on a fence, rungs on a ladder and iron on a roof', () => {
    const fence = STRUCTURES.find(({ kind, width }) => kind === 'fence' && width > 3);
    if (!fence) throw new Error('No fence');
    const atFence = heard(
      (_, player) => (player.y += 0.08),
      18,
      (_, player) => {
        Object.assign(player, { x: fence.x, z: fence.z - 0.5, yaw: 0, climbing: true });
      },
    );
    expect([...atFence]).toEqual(['wire']);

    const roof = first('smallHouse');
    const onLadder = heard(
      (_, player) => (player.y += 0.11),
      18,
      (state, player) => {
        const ladder = Object.assign(new LadderState(), { x: 5, z: 5, height: 3.2, roof: roof.id });
        state.ladders.set('l', ladder);
        Object.assign(player, { x: 5, z: 5, climbing: true });
      },
    );
    expect([...onLadder]).toEqual(['rung']);

    const walk = (on: Roof): Set<SoundName> =>
      heard(
        (step, player) => {
          player.x = on.area.x - 1 + step * 0.1;
          player.z = on.area.z + 1;
          player.y = roofHeight(on, player);
        },
        20,
        (_, player) => Object.assign(player, { ...on.area, y: on.base }),
      );
    expect([...walk(roof)]).toEqual(['sheet']);
    expect([...walk(first('kubo'))]).toEqual(['rustle']);
  });

  it('is a thud after a fall, once, and silence on the grass', () => {
    const fall = heard(
      (step, player) => {
        player.y = Math.max(0, 4 - 0.025 * 0.5 * 20 * (step * step) * 0.1);
      },
      40,
      (_, player) => Object.assign(player, { x: 0, z: 0, y: 4 }),
    );
    expect([...fall]).toEqual(['landing']);
    const stroll = heard(
      (step, player) => (player.x = step * 0.3),
      40,
      () => undefined,
    );
    expect(stroll.size).toBe(0);
  });

  it('tells of roofs that are struck and come down, but not of those that already had', () => {
    const { state } = setUp();
    const sounds = { play: vi.fn(), setListener: vi.fn(), setAmbience: vi.fn() };
    const board = { ...sounds, setEngine: vi.fn(), setHorn: vi.fn() } as unknown as SoundBoard;
    const audio = new MatchAudio(board);
    const roof = first('smallHouse');
    const listen = (): unknown[] => {
      sounds.play.mockClear();
      audio.update(state, { x: 0, z: 0, yaw: 0 }, 100, 0.05);
      return sounds.play.mock.calls.map(([name]: unknown[]) => name);
    };
    state.roofs.set('hospital', 0);
    expect(listen()).toEqual([]);
    state.roofs.set(roof.id, roof.strength - 50);
    expect(listen()).toEqual(['creak']);
    expect(listen()).toEqual([]);
    state.roofs.set(roof.id, 0);
    expect(listen()).toEqual(['collapse']);
  });
});

describe('falls', () => {
  it('are told from walking down a steep roof', () => {
    const watch = new FallWatch();
    let y = 5;
    for (let step = 0; step < 20; step += 1) expect(watch.update((y -= 0.17), 0.05)).toBe(0);
    for (let step = 0; step < 10; step += 1) expect(watch.update(y, 0.05)).toBe(0);
  });

  it('shake the view for a moment only', () => {
    const shake = new Shake();
    expect(shake.update(0.1)).toEqual({ pitch: 0, yaw: 0 });
    shake.add(3);
    const most = Math.max(...[1, 2, 3].map(() => Math.abs(shake.update(1 / 60).pitch)));
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThan(0.05);
    shake.update(1);
    expect(shake.update(0.1)).toEqual({ pitch: 0, yaw: 0 });
  });
});

describe('what a player is told', () => {
  it('is how to climb, three times and not for as long as they stand there', () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    const hint = new ClimbHint(storage);
    expect([true, true, false, true].map((there) => hint.update(there))).toEqual([
      ...[true, false, false, true],
    ]);
    const later = new ClimbHint(storage);
    expect([true, false, true].map((there) => later.update(there))).toEqual([true, false, false]);
  });

  it('is that the roof below gives way, from half its health on', () => {
    const { state, ana } = setUp();
    const roof = first('smallHouse');
    Object.assign(ana, { x: roof.area.x, z: roof.area.z });
    ana.y = roofHeight(roof, ana);
    expect(roofWarning(state, ana)).toBe('');
    state.roofs.set(roof.id, roof.strength / 2);
    expect(roofWarning(state, ana)).toBe('The roof is giving way');
    ana.y = 0;
    expect(roofWarning(state, ana)).toBe('');
  });

  it('is what to do with a ladder', () => {
    const { state, ana } = setUp();
    const { x, z, width, height } = HEARTS.dalisay.safehouse;
    const slot = new SlotState();
    ana.slots.push(slot);
    Object.assign(slot, { kind: 'ladder', quantity: 1 });
    // At the wall of the safehouse in the east, looking at it.
    Object.assign(ana, { x: x + width / 2 + 0.8, z: z + 2.5, yaw: -Math.PI / 2 });
    expect(interactionPrompt(state, ana, 'ana')).toEqual({
      text: 'Put up',
      item: 'ladder',
      hold: true,
      available: true,
    });
    slot.kind = '';
    slot.quantity = 0;
    const ladder = { x: x + width / 2 + 0.62, z: z + 2.5, side: 3, height, roof: 'dalisay' };
    state.ladders.set('l', Object.assign(new LadderState(), ladder));
    expect(interactionPrompt(state, ana, 'ana')).toEqual({
      text: 'Take',
      item: 'ladder',
      available: true,
    });
  });
});

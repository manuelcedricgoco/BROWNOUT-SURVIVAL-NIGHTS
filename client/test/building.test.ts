import { Ray } from '@babylonjs/core/Culling/ray';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import {
  areaOfBuilt,
  BUILD,
  BUILD_IDS,
  BUILD_NEEDS,
  BUILD_SECONDS,
  constructions,
  ITEMS,
  openingAt,
  OpeningState,
  PART_IDS,
  PARTS,
  placeOfBuilt,
  SALVAGE,
  SurvivalState,
  TREES_BY_ID,
  type BuildId,
  type PartId,
  type Point,
} from '@brownout/shared';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { findField } from '../../shared/test/field.js';
import { ana, ben, newMatch, play, simulation } from '../../server/test/garage.js';
import { MatchAudio } from '../src/audio/MatchAudio';
import type { SoundBoard } from '../src/audio/SoundBoard';
import { Constructions } from '../src/environment/Constructions';
import { Fittings } from '../src/environment/Fittings';
import { buildTown } from '../src/environment/Town';
import { districtsOf } from '../src/environment/townPieces';
import { ModelLibrary } from '../src/models/ModelLibrary';
import { Building, describeBuild } from '../src/survival/Building';
import { fromDisk } from './assets';

const engine = new NullEngine();
afterAll(() => engine.dispose());

/** What the view says is drawn, by name, as parts and as the outline. */
const drawnIn = (own: Scene, wanted: RegExp): string[] =>
  own.meshes
    .filter((mesh) => mesh.isAnInstance && wanted.test(mesh.name))
    .map(({ name }) => name)
    .sort();

describe('the outline', () => {
  let field: Point;
  beforeEach(() => {
    newMatch();
    field ??= findField('dalisay');
    Object.assign(ana.state, { ...field, y: 0, yaw: 0 });
    Object.assign(ben.state, { x: 0, z: -13.6 });
    play(0.1, [ana, {}]);
  });
  /** In the stash, which is near enough. */
  const give = (what: BuildId): void => {
    const { stash } = simulation.world.state;
    for (const { kind, quantity } of BUILD_NEEDS[what]) stash.set(kind, quantity);
  };

  it.each(BUILD_IDS.filter((id) => id !== 'woodRoof' && id !== 'sheetRoof'))(
    'of a %s is where the server builds it, whichever way it is turned',
    (what) => {
      for (const turns of [0, 1, 2, 3]) {
        newMatch();
        Object.assign(ana.state, { ...field, y: 0, yaw: 0 });
        Object.assign(ben.state, { x: 0, z: -13.6 });
        play(0.1, [ana, {}]);
        const { state } = simulation.world;
        const building = new Building();
        building.choose(what);
        for (let turn = 0; turn < turns; turn += 1) building.turnOn();
        give(what);
        const view = building.view(state, ana.state, ana.state, 0)!;
        expect(view).toMatchObject({ isPossible: true, canTurn: true });
        const message = building.message;
        simulation.building.choose(ana, message.what, message.turn);
        play(BUILD_SECONDS[what] + 0.1, [ana, { interact: true }]);
        play(0.1, [ana, {}]);
        expect([...state.built].sort()).toEqual(
          view.parts.map(({ id, part }) => [id, part]).sort(),
        );
      }
    },
  );

  it('says what is missing, what is in the way, and what would happen', () => {
    const { state } = simulation.world;
    const building = new Building();
    expect(building.view(state, ana.state, ana.state, 0)).toBeNull();
    building.choose('woodWall');
    const see = (now = 0) => building.view(state, ana.state, ana.state, now)!;
    expect(see()).toMatchObject({ isPossible: false });
    for (const { kind, quantity } of BUILD_NEEDS.woodWall) {
      expect(see().text).toContain(`${quantity} ${ITEMS[kind].name.toLowerCase()}`);
    }
    give('woodWall');
    expect(see()).toMatchObject({ isPossible: true, text: 'Build the wooden wall' });
    building.choose('woodRoof');
    expect(see()).toMatchObject({
      ...{ isPossible: false, text: 'A roof needs walls on two sides.' },
    });
    building.choose('takeDown');
    expect(see()).toMatchObject({ isPossible: false, parts: [], canTurn: false });
  });

  it('shows what would be taken down', () => {
    const { state } = simulation.world;
    const building = new Building();
    building.choose('barricade');
    give('barricade');
    const { id } = building.view(state, ana.state, ana.state, 0)!.parts[0]!;
    simulation.building.choose(ana, 'barricade', 0);
    play(BUILD_SECONDS.barricade + 0.1, [ana, { interact: true }]);
    expect(state.built.get(id)).toBe('barricade');
    building.choose('takeDown');
    const view = building.view(state, ana.state, ana.state, 1000)!;
    expect(view.parts.map((part) => part.id)).toEqual([id]);
    expect(view).toMatchObject({ isPossible: true, text: 'Take down the barricade' });
  });

  it('ends with a whole house, but not with a wall', () => {
    const { state } = simulation.world;
    const building = new Building();
    const finish = (what: BuildId): boolean[] => {
      building.choose(what);
      give(what);
      const see = () => building.view(state, ana.state, ana.state, 0)!;
      const seen = [building.isFinished(state, see(), false)];
      simulation.building.choose(ana, what, 0);
      for (let left = BUILD_SECONDS[what] + 0.2; left > 0; left -= 0.1) {
        play(0.1, [ana, { interact: true }]);
        seen.push(building.isFinished(state, see(), ana.state.workProgress > 0));
      }
      return seen;
    };
    expect(finish('barricade')).not.toContain(true);
    simulation.openings.damage([...state.built.keys()][0]!, 10_000);
    expect(state.built.size).toBe(0);
    const seen = finish('hut');
    expect(seen.filter((isDone) => isDone)).toHaveLength(1);
    // Choosing it again in the same place does not end at once.
    expect(finish('hut')).not.toContain(true);
  });

  it('starts with the same turn whenever something else is chosen', () => {
    const building = new Building();
    building.choose('hut');
    building.turnOn();
    expect(building.message).toEqual({ what: 'hut', turn: 1 });
    building.choose('cabin');
    expect(building.message).toEqual({ what: 'cabin', turn: 0 });
    for (let turn = 0; turn < 4; turn += 1) building.turnOn();
    expect(building.turn).toBe(0);
    building.choose(null);
    expect(building.message).toEqual({ what: null, turn: 0 });
  });

  it('comes from a list that counts the stash only beside it', () => {
    const { state } = simulation.world;
    const [need] = BUILD_NEEDS.woodWall;
    const { kind, quantity } = need!;
    state.stash.set(kind, 40);
    const free = [...ana.state.slots].find((slot) => slot.kind === '')!;
    Object.assign(free, { kind, quantity: 1 });
    const row = () => describeBuild('woodWall', state, ana.state).needs[0];
    const shown = (own: number) => {
      const count = `${own}/${quantity}`;
      return { kind, count, text: `${ITEMS[kind].name} ${count}` };
    };
    expect(row()).toEqual({ ...shown(41), enough: true });
    ana.state.x += 2 * BUILD.stashWithin;
    ana.state.z += 2 * BUILD.stashWithin;
    expect(row()).toEqual({ ...shown(1), enough: false });
  });
});

describe('what players built', () => {
  /** A part alone at the middle, looked at from the front at a height. */
  const isHit = (own: Scene, part: PartId, y: number, x = 0): boolean => {
    const mesh = own.meshes.find(({ name }) => name === part)!;
    return mesh.intersects(new Ray(new Vector3(x, y, 5), new Vector3(0, 0, -1), 10)).hit;
  };

  describe.each(['simple shape', 'model'] as const)('as a %s', (kind) => {
    const own = new Scene(engine);
    const ready = (async () => {
      const models = kind === 'model' ? new ModelLibrary(own, fromDisk) : undefined;
      new Constructions(own, models);
      await models?.kit('parts');
      await Promise.resolve();
    })();

    it.each(PART_IDS)('%s is as large as what stops people, with its gap', async (part) => {
      await ready;
      const { shape } = PARTS[part];
      const mesh = own.meshes.find(({ name }) => name === part)!;
      const { minimum, maximum } = mesh.getBoundingInfo().boundingBox;
      const [wide, deep] = [maximum.x - minimum.x, maximum.z - minimum.z];
      if (shape === 'roof') {
        expect(wide).toBeGreaterThan(BUILD.square - 0.05);
        expect(wide).toBeLessThan(BUILD.square + 0.3);
        expect(deep).toBeLessThan(BUILD.square + 0.3);
        expect(minimum.y).toBeGreaterThan(2.4);
        expect(maximum.y).toBeLessThan(BUILD.height + 0.25);
        const down = new Ray(new Vector3(0.3, 5, 0.3), new Vector3(0, -1, 0), 10);
        expect(mesh.intersects(down).hit).toBe(true);
        return;
      }
      expect(wide).toBeGreaterThan(BUILD.square);
      expect(wide).toBeLessThan(BUILD.square + 0.3);
      expect(minimum.y).toBeCloseTo(0, 1);
      expect(deep).toBeLessThan(shape === 'barricade' ? 0.8 : 0.4);
      const high = shape === 'barricade' ? BUILD.barricade : BUILD.height;
      expect(maximum.y).toBeCloseTo(high, 0);
      expect(isHit(own, part, 0.5)).toBe(shape !== 'door');
      expect(isHit(own, part, 1.6)).toBe(shape === 'wall');
      if (shape !== 'barricade') expect(isHit(own, part, 1.6, 1.4)).toBe(true);
    });
  });

  it('appears where it is, tells of what is new, and vanishes', () => {
    const own = new Scene(engine);
    const told: (readonly [PartId, boolean])[] = [];
    const drawing = new Constructions(own, undefined, (_, part, isThere) => {
      told.push([part, isThere]);
    });
    const state = new SurvivalState();
    const put = (id: string, part: PartId | null): void => {
      if (part) state.built.set(id, part);
      else state.built.delete(id);
      state.builtVersion += 1;
      drawing.update(state, null, 0.1);
    };
    const building = new Building();
    building.choose('hut');
    newMatch();
    const { parts } = building.view(state, ana.state, ana.state, 0)!;
    const [first, second] = [parts[0]!, parts[1]!];
    put(first.id, first.part);
    expect(told).toEqual([]);
    put(second.id, second.part);
    expect(told).toEqual([[second.part, true]]);
    expect(drawnIn(own, /^fitting-/)).toEqual(
      [first, second].map(({ part }) => `fitting-${part}`).sort(),
    );
    const { x, z } = areaOfBuilt(placeOfBuilt(first.id)!);
    const mesh = own.meshes.find(({ position }) => position.x === x && position.z === z);
    expect(mesh?.name).toBe(`fitting-${first.part}`);
    put(first.id, null);
    expect(told).toHaveLength(2);
    expect(drawnIn(own, /^fitting-/)).toHaveLength(1);
    // The outline comes and goes without touching the rest.
    drawing.update(state, { parts, isGood: true }, 0.1);
    expect(drawnIn(own, /^outline$/)).toHaveLength(parts.length);
    drawing.update(state, null, 0.1);
    expect(drawnIn(own, /^outline$/)).toHaveLength(0);
    own.dispose();
  });

  it('gets its doors and panes from the fittings', () => {
    const own = new Scene(engine);
    const fittings = new Fittings(own);
    newMatch();
    const field = findField('dalisay');
    Object.assign(ana.state, { ...field, y: 0, yaw: 0 });
    const state = new SurvivalState();
    const building = new Building();
    const at = (what: BuildId) => {
      building.choose(what);
      return building.view(state, ana.state, ana.state, 0)!.parts[0]!;
    };
    const { id } = at('woodDoor');
    const seen = (): string[] => {
      fittings.update(state, field, 200, 0.05);
      return drawnIn(own, /./).length === 0
        ? []
        : own.meshes
            .filter((mesh) => mesh.isAnInstance && mesh.isEnabled())
            .filter(({ position }) => {
              const { x, z } = areaOfBuilt(placeOfBuilt(id)!);
              return Math.hypot(position.x - x, position.z - z) < 2;
            })
            .map(({ name }) => name.replace('fitting-', ''));
    };
    const before = seen();
    state.built.set(id, 'woodDoor');
    state.builtVersion += 1;
    expect(constructions(state).openings.has(id)).toBe(true);
    expect(seen().length).toBeGreaterThan(before.length);
    state.openings.set(id, new OpeningState({ open: false, health: 0, boards: 0 }));
    const broken = seen();
    expect(broken).not.toContain('door');
    expect(openingAt(state.openings, id).health).toBe(0);
    own.dispose();
  });
});

describe('what is gathered', () => {
  const [treeId, tree] = [...TREES_BY_ID][0]!;
  const heap = [...SALVAGE.values()].find(({ kind }) => kind === 'heap')!;
  const wreck = [...SALVAGE.values()].find(({ kind }) => kind === 'wreck')!;
  const nothing = () => ({
    roofs: new Map<string, number>(),
    felled: new Map<string, number>(),
    stripped: new Map<string, boolean>(),
  });

  it('changes only its own district, and a felled tree tips over before it goes', () => {
    const own = new Scene(engine);
    const town = buildTown(own);
    const districtsAt = (at: Point) => {
      // The clock stands still, so all of it is built within one frame, however busy the computer is.
      const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
      town.show(at, 50, 0);
      clock.mockRestore();
      return [...town.meshes()].filter(({ name }) => name.startsWith('district-'));
    };
    const falling = () => own.meshes.filter(({ name }) => name === 'district-falling');
    const state = nothing();
    town.follow(state);
    let before = districtsAt(tree);
    state.felled.set(treeId, 64);
    town.follow(state, 0.1);
    expect(falling()).toHaveLength(1);
    let after = districtsAt(tree);
    const [treeKey] = districtsOf(treeId);
    expect(after.filter((mesh) => !before.includes(mesh)).map(({ name }) => name)).toEqual([
      `district-${treeKey}`,
    ]);
    town.follow(state, 1.6);
    const { minimumWorld, maximumWorld } = (() => {
      const [mesh] = falling();
      mesh!.computeWorldMatrix(true);
      return mesh!.getBoundingInfo().boundingBox;
    })();
    // It lies to the east now, where 64 of 256 points.
    expect(maximumWorld.x - tree.x).toBeGreaterThan(tree.height * 0.6);
    expect(tree.x - minimumWorld.x).toBeLessThan(tree.height * 0.6);
    for (let second = 0; second < 8; second += 1) town.follow(state, 1);
    expect(falling()).toHaveLength(0);

    before = districtsAt(heap.box);
    state.stripped.set(wreck.id, true);
    town.follow(state, 0.1);
    expect(districtsAt(heap.box)).toEqual(before);
    state.stripped.set(heap.id, true);
    town.follow(state, 0.1);
    after = districtsAt(heap.box);
    expect(after.filter((mesh) => !before.includes(mesh)).map(({ name }) => name)).toEqual([
      `district-${districtsOf(heap.id)[0]}`,
    ]);
    own.dispose();
  });

  it('does not fall again for whoever joins later', () => {
    const own = new Scene(engine);
    const town = buildTown(own);
    const state = nothing();
    state.felled.set(treeId, 64);
    town.follow(state, 0.1);
    expect(own.meshes.filter(({ name }) => name === 'district-falling')).toHaveLength(0);
    own.dispose();
  });

  it('is heard, but not what was so before', () => {
    const played: string[] = [];
    const audio = new MatchAudio({
      play: (name: string) => played.push(name),
      setListener: vi.fn(),
      setAmbience: vi.fn(),
      setEngine: vi.fn(),
      setHorn: vi.fn(),
    } as unknown as SoundBoard);
    const state = new SurvivalState();
    const heard = (): string[] => {
      played.length = 0;
      audio.update(state, { x: 0, z: 0, yaw: 0 }, 100, 0.01);
      return [...played];
    };
    const [other] = [...TREES_BY_ID.keys()].filter((id) => id !== treeId);
    state.felled.set(other!, 1);
    expect(heard()).toEqual([]);
    state.felled.set(treeId, 1);
    expect(heard()).toEqual(['timber']);
    state.stripped.set(heap.id, true);
    expect(heard()).toEqual(['salvage']);
    expect(heard()).toEqual([]);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import {
  BITE_HEIGHT,
  BLEEDOUT_SECONDS,
  directionFromAngles,
  distanceToStructure,
  FALL,
  findInteraction,
  HEARTS,
  LADDER,
  LadderState,
  roofHeight,
  ROOFS,
  TICK_RATE,
  WORK_SECONDS,
  ZOMBIES,
  type Point,
  type Roof,
  type ZombieKind,
} from '@brownout/shared';
import { addItem } from '../src/inventory/bag.js';
import type { PlayerSession } from '../src/players/PlayerSession.js';
import type { ZombieEntity } from '../src/rooms/World.js';
import {
  ana,
  ben,
  darken,
  newMatch,
  openEverything,
  play,
  press,
  send,
  simulation,
} from './garage.js';

beforeEach(newMatch);

const HOME = ROOFS.get('dalisay')!;
const SOUTH = Math.PI;
/** In front of the free piece of wall beside the front door. */
const WALL = { x: -3.5, z: HOME.area.z + HOME.area.depth / 2 + 0.9 };

function put({ state }: PlayerSession, at: Point & { y?: number; yaw?: number }): void {
  Object.assign(state, { y: 0, velocityY: 0, ...at });
}
function climbOnto(session: PlayerSession, roof: Roof, at: Point = roof.area): void {
  put(session, { x: at.x, z: at.z, y: roofHeight(roof, at) });
  session.peak = session.state.y;
}
function appear(kind: ZombieKind, at: Point): ZombieEntity {
  return simulation.zombies.spawn(kind, at, 1);
}
const roofs = () => simulation.world.state.roofs;
const ladders = () => [...simulation.world.state.ladders.values()];

/** Puts the ladder from the bag up beside the front door. */
function raise(session = ana, at: Point & { yaw?: number } = WALL): void {
  addItem(session.state, 'ladder', 1);
  put(session, { yaw: SOUTH, ...at });
  play(WORK_SECONDS.ladder + 0.1, [session, { interact: true }]);
  send(session);
  simulation.step();
}

describe('a fall', () => {
  /** Drops someone in an empty field and returns what it cost them. */
  function drop(session: PlayerSession, height: number): number {
    const { state } = session;
    state.health = 100;
    put(session, { x: -61, z: -63, y: height });
    session.peak = height;
    play(1.6, [session, {}]);
    expect(state.y).toBe(0);
    return 100 - state.health;
  }

  it.each([
    [1, 0],
    [FALL.harmless, 0],
    [3.6, 13],
    [4, 19],
    [4.5, 27],
    [5.6, 43],
  ])('of %f m costs %i health, with or without a vest', (height, damage) => {
    expect(drop(ana, height)).toBeCloseTo(damage, 0);
    ana.state.vest = 'militaryVest';
    expect(drop(ana, height)).toBeCloseTo(damage, 0);
  });

  it('counts from the highest point, and a jump on the ground is none', () => {
    put(ana, { x: -61, z: -63 });
    play(2, [ana, { jump: true }]);
    expect(ana.state.health).toBe(100);
    put(ana, { x: -61, z: -63, y: 3.6 });
    ana.peak = 4.7;
    play(1.5, [ana, {}]);
    expect(100 - ana.state.health).toBeCloseTo(30, 0);
  });

  it('is heard, slows for three seconds and can bring someone down', () => {
    put(ana, { x: -61, z: -63, y: 4 });
    ana.peak = 4;
    let loudest = 0;
    for (let tick = 0; tick < 1.2 * TICK_RATE; tick += 1) {
      play(0.05, [ana, {}]);
      loudest = Math.max(loudest, ana.state.noise);
    }
    expect(loudest).toBe(12);
    expect(ana.state.slowed).toBe(true);
    play(FALL.limpSeconds, [ana, {}]);
    expect(ana.state.slowed).toBe(false);
    ana.state.health = 10;
    put(ana, { x: -61, z: -63, y: 4 });
    ana.peak = 4;
    play(1.2, [ana, {}]);
    expect(ana.state.status).toBe('downed');
  });

  it('also ends on the ground for the unconscious and those without a connection', () => {
    for (const session of [ana, ben])
      put(session, { x: session === ana ? -61 : -58, z: -63, y: 2 });
    ana.state.status = 'downed';
    ana.state.bleedout = BLEEDOUT_SECONDS;
    simulation.setConnected('b', false);
    play(1);
    expect([ana.state.y, ben.state.y]).toEqual([0, 0]);
    // On a ladder nobody holds on in their sleep.
    simulation.world.state.ladders.set(
      'x',
      new LadderState({ x: -61, z: -63, height: 4, roof: 'p0' }),
    );
    put(ana, { x: -61, z: -63, y: 2 });
    ana.state.climbing = true;
    play(1);
    expect(ana.state).toMatchObject({ y: 0, climbing: false });
  });
});

describe('a ladder', () => {
  it('goes from the bag to the wall in a second and a half, and up it goes', () => {
    raise();
    expect(ladders()).toHaveLength(1);
    expect(ladders()[0]).toMatchObject({ roof: 'dalisay', side: 2, health: LADDER.health });
    expect(ana.state.slots.some(({ kind }) => kind === 'ladder')).toBe(false);
    play(HOME.base / LADDER.speed + 0.45, [ana, { yaw: SOUTH, moveZ: 1 }]);
    expect(ana.state.y).toBeGreaterThanOrEqual(HOME.base);
    expect(ana.state.health).toBe(100);
    // Taken up behind her, and let down on the other side.
    expect(findInteraction(simulation.world.state, ana.state, 'a')?.type).toBe('takeLadder');
    press(ana);
    expect(ladders()).toHaveLength(0);
    const north = HOME.area.z - HOME.area.depth / 2;
    const at = { x: -2, z: north + 0.4 };
    put(ana, { ...at, y: roofHeight(HOME, at), yaw: SOUTH });
    play(WORK_SECONDS.ladder + 0.1, [ana, { interact: true }]);
    expect(ladders()[0]).toMatchObject({ roof: 'dalisay', side: 0 });
    play(HOME.base / LADDER.speed + 1.5, [ana, { moveZ: 1, yaw: SOUTH }]);
    expect(ana.state).toMatchObject({ y: 0, health: 100 });
  });

  it('keeps hands busy', () => {
    raise();
    play(1, [ana, { yaw: SOUTH, moveZ: 1 }]);
    expect(ana.state.climbing).toBe(true);
    addItem(ana.state, 'pistol', 1, 7);
    const slot = [...ana.state.slots].findIndex(({ kind }) => kind === 'pistol');
    ana.state.activeSlot = slot;
    const { loaded } = ana.state.slots[slot]!;
    simulation.combat.attack(ana, { yaw: 0, pitch: 0 });
    simulation.reload(ana);
    expect(ana.state.slots[slot]!.loaded).toBe(loaded);
    expect(ana.state.reloading).toBe(false);
    expect(findInteraction(simulation.world.state, ana.state, 'a')).toBeNull();
  });

  it('is not pulled away from under anyone', () => {
    raise();
    play(1, [ana, { yaw: SOUTH, moveZ: 1 }]);
    put(ben, { ...WALL, z: WALL.z + 0.6, yaw: SOUTH });
    press(ben);
    expect(ladders()).toHaveLength(1);
    put(ana, { x: 0, z: -14 });
    ana.state.climbing = false;
    press(ben);
    expect(ladders()).toHaveLength(0);
    expect(ben.state.slots.some(({ kind }) => kind === 'ladder')).toBe(true);
  });

  it('cannot be put where another one stands, even at the same moment', () => {
    for (const session of [ana, ben]) {
      addItem(session.state, 'ladder', 1);
      put(session, { ...WALL, yaw: SOUTH });
    }
    play(WORK_SECONDS.ladder + 0.1, [ana, { interact: true }], [ben, { interact: true }]);
    expect(ladders()).toHaveLength(1);
    const left = [ana, ben].filter(({ state }) =>
      state.slots.some(({ kind }) => kind === 'ladder'),
    );
    expect(left).toHaveLength(1);
  });

  it('makes the oldest one go when there are sixteen', () => {
    const { ladders: all } = simulation.world.state;
    for (let index = 0; index < LADDER.most; index += 1) {
      all.set(`old${index}`, new LadderState({ x: 100 + index, z: 300, height: 4, roof: 'p0' }));
    }
    raise();
    expect(all.size).toBe(LADDER.most);
    expect(all.has('old0')).toBe(false);
    expect(ladders().at(-1)).toMatchObject({ roof: 'dalisay' });
  });
});

describe('someone on a roof', () => {
  it.each(['walker', 'dog', 'brute', 'spitter' in ZOMBIES ? 'brute' : 'runner'] as const)(
    'is out of reach of a %s',
    (kind) => {
      darken(simulation);
      climbOnto(ana, HOME, { x: 0, z: HOME.area.z });
      appear(kind, { x: 0, z: HOME.area.z });
      play(3, [ana, {}]);
      expect(ana.state.health).toBe(100);
    },
  );

  it('is seen from below, also over a car and from behind the house', () => {
    darken(simulation);
    climbOnto(ana, HOME);
    const north = appear('walker', { x: 0, z: HOME.area.z - 14 });
    north.state.yaw = 0;
    play(1, [ana, {}]);
    expect(north.target).toBe('a');
  });

  it('has the dead strike at it until it falls, with everyone on it', () => {
    darken(simulation);
    climbOnto(ana, HOME, { x: 1, z: HOME.area.z });
    climbOnto(ben, HOME, { x: -3, z: HOME.area.z + 2 });
    for (let index = 0; index < 5; index += 1) {
      appear('walker', { x: -4 + index * 2, z: HOME.area.z + HOME.area.depth / 2 + 1.2 });
    }
    play(4, [ana, {}], [ben, {}]);
    const left = roofs().get('dalisay')!;
    expect(left).toBeLessThan(HOME.strength);
    expect(left).toBeGreaterThan(HOME.strength / 2);
    expect([ana.state.health, ben.state.health]).toEqual([100, 100]);
    let seconds = 4;
    while (roofs().get('dalisay') !== 0 && seconds < 60) {
      play(0.5, [ana, {}], [ben, {}]);
      seconds += 0.5;
    }
    expect(seconds).toBeGreaterThan(12);
    expect(seconds).toBeLessThan(45);
    simulation.zombies.clear();
    play(1.5, [ana, {}], [ben, {}]);
    for (const { state } of [ana, ben]) {
      expect(state.y).toBeLessThan(1.5);
      expect(state.health).toBeLessThan(90);
    }
    // For the rest of the match nobody puts a ladder there.
    raise(ana);
    expect(ladders()).toHaveLength(0);
  });

  it('is left alone by day, unless they make a noise', () => {
    climbOnto(ana, HOME);
    appear('walker', { x: 0, z: HOME.area.z + HOME.area.depth / 2 + 1.2 });
    play(6, [ana, {}]);
    expect(roofs().size).toBe(0);
    for (let shout = 0; shout < 3; shout += 1) {
      simulation.calls.shout(ana);
      play(3.2, [ana, {}]);
    }
    expect(roofs().get('dalisay')).toBeLessThan(HOME.strength);
  });

  it('loses the ladder first', () => {
    darken(simulation);
    raise();
    climbOnto(ana, HOME);
    // It looks that way already, or it might stroll off first.
    appear('walker', { x: WALL.x, z: WALL.z + 1 }).state.yaw = SOUTH;
    let seconds = 0;
    while (ladders().length > 0 && seconds < 40) {
      play(0.5, [ana, {}]);
      seconds += 0.5;
    }
    expect(seconds).toBeGreaterThan(10);
    expect(seconds).toBeLessThan(30);
    expect(roofs().size).toBe(0);
  });

  it('uses nothing in the house below, and nobody below helps them', () => {
    const { table, stash, generator } = HEARTS.dalisay;
    for (const thing of [table, stash, generator]) {
      climbOnto(ana, HOME, thing);
      if (ana.state.y <= BITE_HEIGHT) continue;
      expect(findInteraction(simulation.world.state, ana.state, 'a')).toBeNull();
    }
    climbOnto(ana, HOME, { x: 0, z: HOME.area.z });
    simulation.inventory.putDown({ x: 0, z: HOME.area.z }, 'wood', 1);
    expect(findInteraction(simulation.world.state, ana.state, 'a')).toBeNull();
    ana.state.status = 'downed';
    ana.state.bleedout = BLEEDOUT_SECONDS;
    put(ben, { x: 0.5, z: HOME.area.z });
    expect(findInteraction(simulation.world.state, ben.state, 'b')?.type).toBe('pickUp');
    climbOnto(ben, HOME, { x: 0.8, z: HOME.area.z });
    expect(findInteraction(simulation.world.state, ben.state, 'b')).toEqual({
      type: 'revive',
      id: 'a',
    });
  });

  it('drops and throws things onto the ground beside the house', () => {
    openEverything(simulation);
    for (const roof of [HOME, ROOFS.get('stores')!, ROOFS.get('p3')!]) {
      for (let turn = 0; turn < 8; turn += 1) {
        simulation.world.state.items.clear();
        climbOnto(ana, roof, { x: roof.area.x + 1, z: roof.area.z - 0.5 });
        ana.state.yaw = (turn / 4) * Math.PI;
        addItem(ana.state, 'wood', 2);
        const wood = (): number => [...ana.state.slots].findIndex(({ kind }) => kind === 'wood');
        simulation.inventory.drop(ana, wood());
        simulation.throwing.ready(ana, wood());
        simulation.world.now += 5000;
        simulation.combat.attack(ana, { yaw: ana.state.yaw, pitch: 0.9 });
        play(1.5, [ana, { pitch: 0.9 }]);
        const lying = [...simulation.world.state.items.values()];
        expect(lying).toHaveLength(2);
        for (const item of lying) {
          expect(distanceToStructure(item, roof.area), roof.id).toBeGreaterThan(0.2);
          expect(distanceToStructure(item, roof.area), roof.id).toBeLessThan(12);
        }
      }
    }
  });

  it('shoots over the edge, but not through the roof', () => {
    darken(simulation);
    const edge = { x: 0, z: HOME.area.z + HOME.area.depth / 2 - 0.2 };
    climbOnto(ana, HOME, edge);
    const aim = (target: Point): { yaw: number; pitch: number } => {
      const [dx, dz] = [target.x - ana.state.x, target.z - ana.state.z];
      return {
        yaw: Math.atan2(dx, dz),
        pitch: Math.atan2(ana.state.y + 1.65 - 1, Math.hypot(dx, dz)),
      };
    };
    expect(directionFromAngles(0, 0.5).y).toBeLessThan(0);
    const outside = appear('brute', { x: 0, z: edge.z + 6 });
    const inside = appear('brute', { x: 0, z: edge.z - 4 });
    addItem(ana.state, 'pistol', 1, 7);
    ana.state.activeSlot = [...ana.state.slots].findIndex(({ kind }) => kind === 'pistol');
    ana.state.slots[ana.state.activeSlot]!.loaded = 7;
    const before = [outside.health, inside.health];
    simulation.combat.attack(ana, aim(outside.state));
    simulation.world.now += 2000;
    simulation.combat.attack(ana, aim(inside.state));
    expect(outside.health).toBeLessThan(before[0]!);
    expect(inside.health).toBe(before[1]);
  });
});

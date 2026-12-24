import {
  NOISE,
  openingAt,
  OPENINGS,
  OpeningState,
  SurvivalState,
  VehicleState,
  ZombieState,
  type ZombieKind,
  type ZombieMode,
} from '@brownout/shared';
import { describe, expect, it, vi } from 'vitest';
import { loudestHorn } from '../src/audio/engines';
import { MatchAudio } from '../src/audio/MatchAudio';
import { zombieBreath, zombieSound, type SoundBoard } from '../src/audio/SoundBoard';

interface Played {
  readonly name: string;
  readonly muffled: boolean;
}

function setUp() {
  const played: Played[] = [];
  const setHorn = vi.fn();
  const audio = new MatchAudio({
    play: (name: string, _at: unknown, muffled = false) => played.push({ name, muffled }),
    setListener: vi.fn(),
    setAmbience: vi.fn(),
    setEngine: vi.fn(),
    setHorn,
  } as unknown as SoundBoard);
  const state = new SurvivalState();
  const listener = { x: 5, z: 0, yaw: 0 };
  const zombies: ZombieState[] = [];
  return {
    ...{ played, setHorn, state, listener, zombies },
    add: (kind: ZombieKind, mode: ZombieMode, x: number, z: number): ZombieState => {
      const zombie = new ZombieState();
      Object.assign(zombie, { kind, mode, x, z });
      state.zombies.set(`z${zombies.length}`, zombie);
      zombies.push(zombie);
      return zombie;
    },
    hear: (seconds = 0.01): Played[] => {
      played.length = 0;
      for (let left = seconds; left > 0; left -= 1 / 60) audio.update(state, listener, 100, 1 / 60);
      return [...played];
    },
  };
}

describe('the dead', () => {
  it('are heard close by, also while they only stand there', () => {
    const match = setUp();
    const near = match.add('walker', 'idle', 5, 6);
    match.hear();
    const breaths = match.hear(30).filter(({ name }) => name === zombieBreath('walker'));
    expect(breaths.length).toBeGreaterThan(5);
    near.z = 14;
    expect(match.hear(30).filter(({ name }) => name === zombieBreath('walker'))).toEqual([]);
  });

  it('scream once when a group of them notices somebody', () => {
    const match = setUp();
    for (let index = 0; index < 6; index += 1) match.add('walker', 'idle', index, 40);
    match.hear();
    for (const zombie of match.zombies) zombie.mode = 'detect';
    expect(match.hear().filter(({ name }) => name === 'scream')).toHaveLength(1);
    // A later one is a new warning.
    match.hear(2);
    match.add('walker', 'idle', 3, 30);
    match.hear();
    match.zombies.at(-1)!.mode = 'detect';
    expect(match.hear().filter(({ name }) => name === 'scream')).toHaveLength(1);
  });

  it('scream in their own ways', () => {
    const screams = (['walker', 'runner', 'brute', 'mushroom', 'dog'] as const).map((kind) =>
      zombieSound(kind, 'detect'),
    );
    expect(new Set(screams).size).toBe(5);
  });

  it('tell with a low sound that they gave up', () => {
    const match = setUp();
    const zombie = match.add('walker', 'search', 5, 12);
    match.hear();
    zombie.mode = 'idle';
    expect(match.hear().map(({ name }) => name)).toContain('sigh');
    zombie.mode = 'attack';
    match.hear();
    zombie.mode = 'chase';
    expect(match.hear().map(({ name }) => name)).not.toContain('sigh');
  });

  it('sound dull behind a closed door and clear through an open one', () => {
    const door = [...OPENINGS.values()].find(({ kind }) => kind === 'door')!;
    const match = setUp();
    const { x, z, width, depth } = door.passage;
    const across = width > depth ? { x: 0, z: 1.5 } : { x: 1.5, z: 0 };
    Object.assign(match.listener, { x: x - across.x, z: z - across.z });
    const zombie = match.add('walker', 'idle', x + across.x, z + across.z);
    match.hear();
    zombie.mode = 'detect';
    expect(match.hear().find(({ name }) => name === 'scream')?.muffled).toBe(true);
    zombie.mode = 'idle';
    match.hear(2);
    const { health } = openingAt(match.state.openings, door.id);
    match.state.openings.set(door.id, Object.assign(new OpeningState(), { open: true, health }));
    zombie.mode = 'detect';
    expect(match.hear().find(({ name }) => name === 'scream')?.muffled).toBe(false);
  });
});

describe('horns', () => {
  it('are heard as far as the dead hear them, the nearest first', () => {
    const { state, setHorn, hear, listener } = setUp();
    const add = (id: string, z: number, horn: boolean): VehicleState => {
      const vehicle = Object.assign(new VehicleState(), { kind: 'policeCar', x: 5, z, horn });
      state.vehicles.set(id, vehicle);
      return vehicle;
    };
    const far = add('far', 60, true);
    add('silent', 5, false);
    expect(loudestHorn(state, listener)?.vehicle).toBe(far);
    hear();
    expect(setHorn).toHaveBeenLastCalledWith(expect.objectContaining({ at: far }));
    const near = add('near', 20, true);
    expect(loudestHorn(state, listener)?.vehicle).toBe(near);
    near.horn = false;
    far.z = NOISE.horn + 1;
    hear();
    expect(setHorn).toHaveBeenLastCalledWith(null);
  });
});

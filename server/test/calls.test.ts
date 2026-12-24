import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NOISE, ServerMessage, VEHICLE_KINDS, type VoiceLevel } from '@brownout/shared';
import { ana, ben, board, newMatch, play, simulation, vehicle } from './garage.js';

beforeEach(() => {
  newMatch();
  simulation.world.state.phaseRemaining = 1e6;
  Object.assign(ana.state, { x: -12, z: -4, y: 0 });
  Object.assign(ben.state, { x: 100, z: 100, y: 0 });
});

const shouts = () => simulation.drainEvents().filter(({ type }) => type === ServerMessage.Called);

/** How often a noise that loud was made in this time. */
function heard(radius: number, seconds: number): number {
  const makeNoise = vi.spyOn(simulation.world, 'makeNoise');
  play(seconds);
  const { length } = makeNoise.mock.calls.filter(([, other]) => other === radius);
  makeNoise.mockRestore();
  return length;
}

describe('a shout', () => {
  it('calls the dead and shows the others where it came from, every three seconds', () => {
    const near = simulation.zombies.spawn('walker', { x: -12, z: 12 }, 1);
    simulation.drainEvents();
    simulation.calls.shout(ana);
    simulation.calls.shout(ana);
    expect(shouts()).toEqual([
      { type: ServerMessage.Called, payload: { sessionId: 'a', x: -12, z: -4 } },
    ]);
    play(0.1);
    expect(near).toMatchObject({ target: 'a', state: { mode: 'detect' } });
    expect(ana.state.noise).toBe(NOISE.shout);
    play(2.8);
    simulation.calls.shout(ana);
    expect(shouts()).toEqual([]);
    play(0.2);
    simulation.calls.shout(ana);
    expect(shouts()).toHaveLength(1);
  });

  it('is for those who are down too, but not for the dead, the absent or the lobby', () => {
    const tries = (change: object): number => {
      Object.assign(ana.state, { status: 'alive', connected: true }, change);
      ana.nextShoutAt = 0;
      simulation.drainEvents();
      simulation.calls.shout(ana);
      return shouts().length;
    };
    expect(tries({ status: 'downed' })).toBe(1);
    expect(tries({ status: 'dead' })).toBe(0);
    expect(tries({ connected: false })).toBe(0);
    simulation.world.state.phase = 'lobby';
    expect(tries({})).toBe(0);
  });
});

describe('a horn', () => {
  it.each(VEHICLE_KINDS.map((kind) => [kind] as const))(
    'of a %s sounds while its driver holds it, without fuel too',
    (kind) => {
      board(kind, ana);
      vehicle(kind).fuel = 0;
      simulation.calls.honk(ana, true);
      expect(heard(NOISE.horn, 2)).toBeGreaterThanOrEqual(4);
      expect(vehicle(kind).horn).toBe(true);
      simulation.calls.honk(ana, false);
      expect(heard(NOISE.horn, 1)).toBe(0);
      expect(vehicle(kind).horn).toBe(false);
    },
  );

  it('is heard at once, however briefly it is pressed', () => {
    board('tricycle', ana);
    play(0.1);
    simulation.calls.honk(ana, true);
    expect(heard(NOISE.horn, 0.05)).toBe(1);
  });

  it('is only for whoever drives', () => {
    board('policeCar', ana, ben);
    simulation.calls.honk(ben, true);
    play(0.1);
    expect(vehicle('policeCar').horn).toBe(false);
  });

  it('stops when the driver leaves, falls or loses the connection, and in a wreck', () => {
    const start = (): void => {
      newMatch();
      board('policeCar', ana);
      simulation.calls.honk(ana, true);
      play(0.1);
      expect(vehicle('policeCar').horn).toBe(true);
    };
    const stops = (): void => {
      play(0.1);
      expect(vehicle('policeCar').horn).toBe(false);
    };
    start();
    simulation.vehicles.exit(ana);
    stops();
    start();
    ana.state.status = 'downed';
    stops();
    start();
    simulation.setConnected('a', false);
    stops();
    // Nor does it go on by itself afterwards.
    simulation.setConnected('a', true);
    stops();
    start();
    simulation.vehicles.damage('policeCar', 1e6);
    stops();
    start();
    simulation.removePlayer('a');
    stops();
  });
});

describe('a voice', () => {
  const says = (level: VoiceLevel, microphone = true): number => {
    ana.state.microphone = microphone;
    simulation.calls.speak(ana, level);
    return heard(level === 'shouting' ? NOISE.cry : NOISE.talk, 2);
  };

  it('is heard while the microphone is on, louder when it shouts', () => {
    expect(says('quiet')).toBe(0);
    expect(says('talking')).toBeGreaterThanOrEqual(4);
    expect(says('shouting')).toBeGreaterThanOrEqual(4);
    expect(says('shouting', false)).toBe(0);
  });

  it('ends with the connection, and with the life of whoever it belongs to', () => {
    ana.state.microphone = true;
    simulation.calls.speak(ana, 'talking');
    simulation.setConnected('a', false);
    simulation.setConnected('a', true);
    expect(heard(NOISE.talk, 1)).toBe(0);
    ana.state.status = 'dead';
    expect(says('talking')).toBe(0);
  });

  it('never switches a microphone', () => {
    for (const level of ['talking', 'shouting', 'quiet'] as const) {
      simulation.calls.speak(ana, level);
      expect(ana.state).toMatchObject({ microphone: false, speaker: false });
    }
  });
});

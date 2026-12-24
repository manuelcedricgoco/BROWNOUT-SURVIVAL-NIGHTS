import { KNOWN_BUILDINGS, LOCKED_CASES, STRONGROOMS } from '@brownout/shared';
import { describe, expect, it } from 'vitest';
import { clueLines, clueText, lockedThing } from '../src/survival/locks';
import { PinEntry } from '../src/survival/PinEntry';

describe('what a lock belongs to', () => {
  it('has a name and a place on the map', () => {
    for (const lock of [...STRONGROOMS, ...LOCKED_CASES, ...KNOWN_BUILDINGS.keys()]) {
      const thing = lockedThing(lock);
      expect(thing?.name, lock).toMatch(/\w/);
      expect(Number.isFinite(thing?.x), lock).toBe(true);
    }
    expect(lockedThing('nowhere')).toBeNull();
  });

  it('is told to everyone when its key or code is found', () => {
    expect(clueText(STRONGROOMS[0]!, '4821')).toMatch(
      /^Code found: 4821, for the .+ on the map\.$/,
    );
    expect(clueText(LOCKED_CASES[0]!, 'key')).toMatch(/^Key found: the .+ on the map\.$/);
  });
});

describe('the list below the map', () => {
  it('tells how far and which way, nearest first', () => {
    const [far, near] = [lockedThing(STRONGROOMS[0]!)!, lockedThing(LOCKED_CASES[0]!)!];
    const clues = [
      [STRONGROOMS[0]!, '4821'],
      [LOCKED_CASES[0]!, 'key'],
    ] as const;
    const lines = clueLines(clues, { x: near.x - 20, z: near.z });
    expect(lines[0]).toMatch(new RegExp(`^Key: ${near.name}.*, 20 m east$`));
    expect(lines[1]).toMatch(new RegExp(`^Code 4821: ${far.name}.*, \\d+ m \\w+$`));
    expect(clueLines(clues, { x: far.x, z: far.z + 40 })[0]).toMatch(/, 40 m south$/);
  });
});

describe('typing a code', () => {
  function entry() {
    let time = 0;
    const pin = new PinEntry(() => time);
    const type = (code: string): (string | null)[] => [...code].map((digit) => pin.type(digit));
    return { pin, type, wait: (ms: number) => void (time += ms) };
  }

  it('is complete after four digits, and then waits for the answer', () => {
    const { pin, type, wait } = entry();
    expect(pin.shown).toBe('– – – –');
    expect(type('12')).toEqual([null, null]);
    expect(pin.shown).toBe('1 2 – –');
    expect(type('x34')).toEqual([null, null, '1234']);
    expect(pin.isPaused).toBe(true);
    expect(pin.type('5')).toBeNull();
    wait(3000);
    expect(pin.isPaused).toBe(false);
  });

  it('starts over when the code was wrong', () => {
    const { pin, type } = entry();
    type('1234');
    pin.refuse({ triesLeft: 1, pause: 0 });
    expect(pin.hint(undefined)).toBe('Wrong code. 1 try left.');
    expect(type('9876').at(-1)).toBe('9876');
  });

  it('stops during the alarm, also for who comes back to it', () => {
    const { pin, type, wait } = entry();
    pin.refuse({ triesLeft: 0, pause: 20 });
    expect(pin.hint('4821')).toBe('Alarm! Locked for 20 s.');
    pin.clear();
    expect(type('4821')).toEqual([null, null, null, null]);
    wait(20_000);
    expect(pin.hint('4821')).toBe('The note says 4821.');
    expect(type('4821').at(-1)).toBe('4821');
  });
});

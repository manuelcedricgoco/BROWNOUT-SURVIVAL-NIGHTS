import { describe, expect, it } from 'vitest';
import { Controls, type ControlAction } from '../src/controls/Controls';
import { readStick } from '../src/controls/stick';

describe('movement stick', () => {
  const RADIUS = 50;

  it('ignores a resting thumb', () => {
    expect(readStick(0, 0, RADIUS)).toMatchObject({ moveX: 0, moveZ: 0, pushed: false });
    expect(readStick(4, -4, RADIUS)).toMatchObject({ moveX: 0, moveZ: 0, pushed: false });
  });

  it('turns up into forward and right into right, at full speed on the rim', () => {
    const forward = readStick(0, -RADIUS, RADIUS);
    expect(forward.moveZ).toBeCloseTo(1);
    expect(forward.moveX).toBeCloseTo(0);
    expect(readStick(RADIUS, 0, RADIUS).moveX).toBeCloseTo(1);
    expect(readStick(0, RADIUS, RADIUS).moveZ).toBeCloseTo(-1);
  });

  it('allows walking slowly and never asks for more than full speed', () => {
    const slow = readStick(0, -RADIUS / 2, RADIUS);
    expect(slow.moveZ).toBeGreaterThan(0.2);
    expect(slow.moveZ).toBeLessThan(0.6);
    const far = readStick(300, -300, RADIUS);
    expect(Math.hypot(far.moveX, far.moveZ)).toBeCloseTo(1);
    expect(Math.hypot(far.knobX, far.knobY)).toBeCloseTo(RADIUS);
  });

  it('sprints when pushed well past the rim, but only forward', () => {
    expect(readStick(0, -RADIUS * 1.2, RADIUS).pushed).toBe(false);
    expect(readStick(0, -RADIUS * 1.6, RADIUS).pushed).toBe(true);
    expect(readStick(0, RADIUS * 1.6, RADIUS).pushed).toBe(false);
    expect(readStick(RADIUS * 1.6, 0, RADIUS).pushed).toBe(false);
  });
});

describe('controls', () => {
  it('counts a tap that is shorter than a frame exactly once', () => {
    const controls = new Controls(() => undefined);
    controls.setAttack(true);
    controls.setAttack(false);
    controls.setJump(true);
    controls.setJump(false);
    expect(controls.takeAttack()).toEqual({ active: true, pressed: true });
    expect(controls.takeAttack()).toEqual({ active: false, pressed: false });
    expect(controls.takeJump()).toBe(true);
    expect(controls.takeJump()).toBe(false);
  });

  it('lets go of everything at once', () => {
    const controls = new Controls(() => undefined);
    Object.assign(controls, { moveX: 1, moveZ: 1, sprint: true, interact: true });
    controls.setAttack(true);
    controls.setJump(true);
    controls.release();
    expect(controls).toMatchObject({ moveX: 0, moveZ: 0, sprint: false, interact: false });
    expect(controls.takeAttack().active).toBe(false);
    expect(controls.takeJump()).toBe(false);
  });

  it('keeps the view inside the range the server accepts', () => {
    const controls = new Controls(() => undefined);
    controls.look(-1, -100);
    expect(controls.yaw).toBeGreaterThanOrEqual(0);
    expect(controls.yaw).toBeLessThan(Math.PI * 2);
    expect(controls.pitch).toBeGreaterThan(-Math.PI / 2);
    const before = controls.yaw;
    controls.sensitivity = 2;
    controls.look(0.1, 0);
    expect(controls.yaw - before).toBeCloseTo(0.2);
  });

  it('passes actions on', () => {
    const seen: ControlAction[] = [];
    new Controls((action) => seen.push(action)).act({ type: 'reload' });
    expect(seen).toEqual([{ type: 'reload' }]);
  });
});

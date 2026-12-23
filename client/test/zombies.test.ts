import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Scene } from '@babylonjs/core/scene';
import { ZOMBIE_KINDS, ZOMBIES, type ZombieKind } from '@brownout/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { zombieSound, zombieVoice } from '../src/audio/SoundBoard';
import { MeshSketch } from '../src/environment/MeshSketch';
import { conditionText } from '../src/survival/prompts';
import { BODIES, SKINS } from '../src/zombies/zombieShapes';

const engine = new NullEngine();
const scene = new Scene(engine);
const material = new StandardMaterial('test', scene);
afterAll(() => engine.dispose());

/** A whole body, standing still. */
function build(kind: ZombieKind) {
  const { torso, reach, leg, torsoAt, reachAt, legsAt } = BODIES[kind];
  const sketch = new MeshSketch().include(torso, { y: torsoAt }).include(reach, reachAt);
  for (const at of legsAt) sketch.include(leg, at);
  return sketch.build(kind, scene, material);
}

describe('infected bodies', () => {
  it.each(ZOMBIE_KINDS)('%s has gray skin and glowing red eyes', (kind) => {
    const { r, g, b } = Color3.FromHexString(SKINS[kind]);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(0.06);
    const colors = build(kind).getVerticesData('color') ?? [];
    let skin = 0;
    let eyes = 0;
    for (let at = 0; at < colors.length; at += 4) {
      const [red = 0, green = 0, blue = 0] = [colors[at], colors[at + 1], colors[at + 2]];
      if (Math.hypot(red - r, green - g, blue - b) < 0.01) skin += 1;
      // Brighter than white, so they show without any light.
      if (red > 2 && green < 0.6 && blue < 0.6) eyes += 1;
    }
    expect(skin).toBeGreaterThan(0);
    expect(eyes).toBeGreaterThan(0);
  });

  it.each(ZOMBIE_KINDS.filter((kind) => BODIES[kind].stance !== 'lying'))(
    '%s stands on the ground, as tall as the server thinks',
    (kind) => {
      const { minimum, maximum } = build(kind).getBoundingInfo().boundingBox;
      const { height } = ZOMBIES[kind];
      expect(Math.abs(minimum.y)).toBeLessThan(0.03);
      expect(maximum.y).toBeGreaterThan(height * 0.85);
      // Horns, ears and caps may stick out.
      expect(maximum.y).toBeLessThan(height * 1.15 + 0.25);
    },
  );

  it('have two legs, or four', () => {
    for (const kind of ZOMBIE_KINDS) {
      const { stance, legsAt } = BODIES[kind];
      expect(legsAt, kind).toHaveLength(stance === 'fourLegged' ? 4 : 2);
    }
  });

  it('look different from each other', () => {
    const looks = ZOMBIE_KINDS.map((kind) => {
      const mesh = build(kind);
      return JSON.stringify([
        mesh.getVerticesData('position'),
        [...(mesh.getVerticesData('color') ?? [])],
      ]);
    });
    expect(new Set(looks).size).toBe(ZOMBIE_KINDS.length);
  });
});

describe('sounds of the infected', () => {
  it('warn of what is coming', () => {
    expect(zombieSound('walker', 'detect')).toBe('scream');
    expect(zombieSound('dog', 'detect')).toBe('bark');
    expect(zombieSound('carabao', 'aim')).toBe('bellow');
    expect(zombieSound('mutation', 'aim')).toBe('bellow');
    expect(zombieSound('walker', 'dead')).toBe('death');
    expect(zombieSound('mushroom', 'dead')).toBe('puff');
    expect(zombieSound('walker', 'chase')).toBeNull();
  });

  it('differ between dogs and people', () => {
    expect(zombieVoice('dog')).toBe('snarl');
    expect(zombieVoice('walker')).toBe('groan');
  });
});

describe('the condition line', () => {
  it.each([
    [{ infected: false, bandaged: false, slowed: false }, ''],
    [{ infected: true, bandaged: false, slowed: false }, 'Infected'],
    [{ infected: false, bandaged: false, slowed: true }, 'Slowed'],
    [{ infected: true, bandaged: true, slowed: true }, 'Infected, bandaged · Slowed'],
  ])('for %o says "%s"', (player, text) => {
    expect(conditionText(player)).toBe(text);
  });
});

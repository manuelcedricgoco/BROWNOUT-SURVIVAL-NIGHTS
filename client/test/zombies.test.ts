import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { ZOMBIE_KINDS, ZOMBIES, type SurvivalState, type ZombieKind } from '@brownout/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { zombieSound, zombieVoice } from '../src/audio/SoundBoard';
import { MeshSketch } from '../src/environment/MeshSketch';
import { conditionText } from '../src/survival/prompts';
import type { SoftShadows } from '../src/environment/SoftShadows';
import { ZombieRenderer } from '../src/zombies/ZombieRenderer';
import { BODIES, SKINS } from '../src/zombies/zombieShapes';

const engine = new NullEngine();
const scene = new Scene(engine);
const material = new StandardMaterial('test', scene);
afterAll(() => engine.dispose());

/** A whole body, standing still. */
function build(kind: ZombieKind): { corners: Vector3[]; colors: number[]; positions: number[] } {
  const { torso, reach, leg, limbScale, torsoAt, reachAt, legsAt } = BODIES[kind];
  const whole = { corners: [] as Vector3[], colors: [] as number[], positions: [] as number[] };
  const add = (draw: (sketch: MeshSketch) => void, at: Partial<Vector3>, scale = Vector3.One()) => {
    const sketch = new MeshSketch();
    draw(sketch);
    const mesh = sketch.build(kind, scene, material);
    mesh.position.set(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    mesh.scaling.copyFrom(scale);
    mesh.computeWorldMatrix(true);
    const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
    whole.corners.push(minimumWorld, maximumWorld);
    whole.colors.push(...(mesh.getVerticesData('color') ?? []));
    whole.positions.push(...(mesh.getVerticesData('position') ?? []));
  };
  const limb = new Vector3(limbScale.x, limbScale.y, limbScale.z);
  add(torso, { y: torsoAt });
  add(reach, reachAt, limb);
  for (const at of legsAt) add(leg, at, limb);
  return whole;
}

describe('drawn infected', () => {
  it('look around with the head when they have four legs, and otherwise with the body', () => {
    const renderer = new ZombieRenderer(scene);
    const kinds = ['dog', 'carabao', 'walker'] as const;
    const zombies = new Map(
      kinds.map((kind) => [kind, { kind, x: 0, z: 0, yaw: 0, mode: 'idle' }]),
    );
    const turned = new Map<string, number>();
    for (let time = 0; time < 7; time += 0.1) {
      renderer.update({
        state: { zombies } as unknown as SurvivalState,
        time,
        deltaSeconds: 0.1,
        camera: { x: 0, z: 0 },
        visibility: 50,
        animationDistance: 50,
        shadows: { place: () => undefined } as unknown as SoftShadows,
      });
      for (const kind of kinds) {
        for (const part of scene.getTransformNodeByName(`zombie-${kind}`)?.getChildMeshes() ?? []) {
          const at = `${kind} ${part.name.includes('torso') ? 'torso' : part.position.z}`;
          turned.set(at, Math.max(turned.get(at) ?? 0, Math.abs(part.rotation.y)));
        }
      }
    }
    for (const kind of ['dog', 'carabao'] as const) {
      expect(turned.get(`${kind} torso`), kind).toBe(0);
      expect(turned.get(`${kind} ${BODIES[kind].reachAt.z}`), kind).toBeGreaterThan(0.3);
    }
    expect(turned.get('walker torso')).toBeGreaterThan(0.3);
  });
});

describe('infected bodies', () => {
  it.each(ZOMBIE_KINDS)('%s has gray skin and glowing red eyes', (kind) => {
    const { r, g, b } = Color3.FromHexString(SKINS[kind]);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(0.06);
    const { colors } = build(kind);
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
      const heights = build(kind).corners.map(({ y }) => y);
      const [bottom, top] = [Math.min(...heights), Math.max(...heights)];
      const { height } = ZOMBIES[kind];
      expect(Math.abs(bottom)).toBeLessThan(0.03);
      expect(top).toBeGreaterThan(height * 0.85);
      // Horns, ears and caps may stick out.
      expect(top).toBeLessThan(height * 1.15 + 0.25);
    },
  );

  it.each(ZOMBIE_KINDS.filter((kind) => BODIES[kind].stance !== 'lying'))(
    '%s has its eyes where bullets hit it',
    (kind) => {
      const { positions, colors } = build(kind);
      const { radius, hitRadius = radius } = ZOMBIES[kind];
      const { x, z } = BODIES[kind].reachAt as { x?: number; z?: number };
      for (let vertex = 0; vertex * 4 < colors.length; vertex += 1) {
        if ((colors[vertex * 4] ?? 0) <= 2) continue;
        // Eyes are drawn with the head, which for four-legged bodies is the part that reaches.
        const inHead = BODIES[kind].stance === 'fourLegged';
        const side = (positions[vertex * 3] ?? 0) + (inHead ? (x ?? 0) : 0);
        const ahead = (positions[vertex * 3 + 2] ?? 0) + (inHead ? (z ?? 0) : 0);
        expect(Math.hypot(side, ahead)).toBeLessThan(hitRadius + 0.05);
      }
    },
  );

  it('have two legs, or four', () => {
    for (const kind of ZOMBIE_KINDS) {
      const { stance, legsAt } = BODIES[kind];
      expect(legsAt, kind).toHaveLength(stance === 'fourLegged' ? 4 : 2);
    }
  });

  it('share limbs, because every shape is a draw call', () => {
    const shapes = ZOMBIE_KINDS.flatMap((kind) => {
      const { torso, reach, leg } = BODIES[kind];
      return [torso, reach, leg];
    });
    expect(new Set(shapes).size).toBeLessThanOrEqual(19);
  });

  it('look different from each other', () => {
    const looks = ZOMBIE_KINDS.map((kind) => {
      const { positions, colors } = build(kind);
      return JSON.stringify([positions, colors]);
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

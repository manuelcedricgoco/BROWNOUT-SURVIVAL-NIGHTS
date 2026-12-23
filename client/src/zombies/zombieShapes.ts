import { ZOMBIES, type ZombieKind } from '@brownout/shared';
import type { MeshSketch, Placement } from '../environment/MeshSketch';

type Draw = (sketch: MeshSketch) => void;
type Spot = { readonly x: number; readonly y: number; readonly z: number };

/**
 * A body in three meshes. Each is drawn around the joint it turns on, facing +z. Bodies that use the
 * same function share a mesh, and so a draw call.
 */
export interface Body {
  readonly torso: Draw;
  /** The arms, or the head of a four-legged body. */
  readonly reach: Draw;
  readonly leg: Draw;
  /** Stretches the arms or head, and the legs. */
  readonly limbScale: Spot;
  /** Height of the joint. */
  readonly torsoAt: number;
  readonly reachAt: { readonly y: number; readonly z: number };
  /** Left and right, front legs first. */
  readonly legsAt: readonly Spot[];
  readonly stance: 'upright' | 'lying' | 'fourLegged';
}

/** Dried out, with hardly any colour left. */
export const SKINS: Readonly<Record<ZombieKind, string>> = {
  walker: '#8d8e8a',
  runner: '#a09e9b',
  brute: '#737573',
  crawler: '#86847f',
  dog: '#7f7c79',
  mushroom: '#a3a29b',
  root: '#75766f',
  carabao: '#5f6061',
  mutation: '#716f6e',
};

/** Little green and blue: glowing multiplies them as well. */
const EYES = '#ff0a06';
/** Sunken skin, torn flesh, mouths and the hollows around the eyes. */
const SHRIVELLED = '#4c4a47';
const FLESH = '#4a1613';
const HOLLOW = '#15100f';
const BONE = '#c9c2ae';
const HOOF = '#1c1a18';
const RAGS = '#3f3a35';
const TROUSERS = '#33343a';
const BARK = '#4a3d30';
const BARK_LIGHT = '#6a5a47';
const CAP = '#8c4a3c';
const CAP_PALE = '#d8cdb8';
const STALK = '#cfc8b6';

const SIDES = [-1, 1] as const;
const UNCHANGED: Spot = { x: 1, y: 1, z: 1 };

/** Eyes in dark hollows, `apart` metres from each other, on a face at `z`. */
function eyes(sketch: MeshSketch, size: number, apart: number, y: number, z: number): void {
  for (const side of SIDES) {
    const x = (side * apart) / 2;
    sketch.box(HOLLOW, size * 1.9, size * 1.6, size, { x, y, z: z - size * 0.3 });
    sketch.glow(EYES, size, size * 0.8, size, { x, y, z });
  }
}

function mushroom(sketch: MeshSketch, size: number, at: Placement, cap = CAP): void {
  const { x = 0, y = 0, z = 0 } = at;
  sketch.cylinder(STALK, { height: size, bottom: size * 0.35, top: size * 0.25 }, at);
  sketch.cylinder(
    cap,
    { height: size * 0.45, bottom: size * 1.3, top: size * 0.4, sides: 8 },
    {
      ...at,
      x: x - Math.sin(at.rotateZ ?? 0) * size * 0.6,
      y: y + size * 0.6,
      z: z + Math.sin(at.rotateX ?? 0) * size * 0.6,
    },
  );
}

/** A crooked root that hangs down from `at` and gets thinner. */
function hangingRoot(sketch: MeshSketch, length: number, thick: number, at: Spot): void {
  const joints = 4;
  for (let index = 0; index < joints; index += 1) {
    const bend = index % 2 === 0 ? 0.16 : -0.16;
    const width = thick * (1 - (index / joints) * 0.6);
    sketch.cylinder(
      index % 2 === 0 ? BARK : BARK_LIGHT,
      { height: (length / joints) * 1.08, bottom: width * 0.8, top: width, sides: 5 },
      {
        x: at.x,
        y: at.y - (length * (index + 0.5)) / joints,
        z: at.z,
        rotateX: bend,
        rotateZ: bend,
      },
    );
  }
}

interface Person {
  readonly kind: ZombieKind;
  readonly height: number;
  readonly shirt: string;
  readonly wide?: number;
  readonly stance?: 'upright' | 'lying';
  /** Drawn on top, around the same joints. `unit` is 1 for a body of 1.75 m. */
  readonly growths?: (sketch: MeshSketch, unit: number) => void;
  /** In place of human ones, drawn at their real size. */
  readonly limbs?: { readonly reach: Draw; readonly leg: Draw };
}

const HUMAN_HEIGHT = 1.75;
/** Heights of the hips and shoulders, as a share of the whole. */
const HIPS = 0.47;
const SHOULDERS = 0.79;

/** The arms of every human body, stretched to its size. */
const humanArms: Draw = (sketch) => {
  for (const side of SIDES) {
    const x = side * 0.27;
    // One arm is torn and shorter, which makes the silhouette less regular.
    const length = side > 0 ? 0.64 : 0.54;
    sketch
      .box(RAGS, 0.12, 0.2, 0.12, { x, y: -0.08 })
      .box(SKINS.walker, 0.075, length, 0.075, { x, y: -length / 2 })
      .box(SHRIVELLED, 0.085, 0.05, 0.085, { x, y: -length * 0.55 });
  }
};

const humanLeg: Draw = (sketch) => {
  const length = HUMAN_HEIGHT * HIPS;
  sketch
    .box(TROUSERS, 0.14, length * 0.7, 0.16, { y: -length * 0.35 })
    .box(SKINS.walker, 0.09, length * 0.35, 0.09, { y: -length * 0.8 })
    .box(HOOF, 0.13, 0.08, 0.25, { y: -length + 0.04, z: 0.05 });
};

/** A dried-out human body. */
function person(options: Person): Body {
  const { kind, height, shirt, limbs, wide = 1, stance = 'upright' } = options;
  const skin = SKINS[kind];
  const unit = height / HUMAN_HEIGHT;
  const hip = height * HIPS;
  const headY = height * 0.43;

  const torso: Draw = (sketch) => {
    sketch
      .box(shirt, 0.4 * unit * wide, 0.32 * unit, 0.24 * unit * wide, { y: 0.42 * unit })
      // The shirt is torn off below the chest, where the belly has fallen in.
      .box(skin, 0.32 * unit * wide, 0.28 * unit, 0.17 * unit * wide, { y: 0.14 * unit })
      .box(FLESH, 0.16 * unit, 0.18 * unit, 0.25 * unit * wide, { x: 0.09 * unit, y: 0.36 * unit })
      .box(skin, 0.11 * unit, 0.14 * unit, 0.11 * unit, { y: 0.62 * unit })
      .blob(skin, 0.25 * unit, 0.33 * unit, { y: headY, z: 0.03 * unit })
      .box(HOLLOW, 0.12 * unit, 0.07 * unit, 0.05 * unit, {
        y: headY - 0.09 * unit,
        z: 0.13 * unit,
      });
    for (const rib of [0.08, 0.15, 0.22]) {
      sketch.box(SHRIVELLED, 0.28 * unit * wide, 0.02 * unit, 0.18 * unit * wide, {
        y: rib * unit,
      });
    }
    for (const side of SIDES) {
      sketch.box(SHRIVELLED, 0.03 * unit, 0.07 * unit, 0.08 * unit, {
        x: side * 0.1 * unit,
        y: headY - 0.04 * unit,
        z: 0.08 * unit,
      });
    }
    eyes(sketch, 0.042 * unit, 0.115 * unit, headY + 0.03 * unit, 0.145 * unit);
    options.growths?.(sketch, unit);
  };

  const step = height * 0.075 * Math.min(wide, 1.3);
  return {
    torso,
    ...(limbs ?? { reach: humanArms, leg: humanLeg }),
    limbScale: limbs ? UNCHANGED : { x: unit * wide, y: unit, z: unit * wide },
    torsoAt: hip,
    reachAt: { y: height * SHOULDERS, z: 0 },
    legsAt: SIDES.map((side) => ({ x: side * step, y: hip, z: 0 })),
    stance,
  };
}

function horns(sketch: MeshSketch, size: number, at: Spot): void {
  for (const side of SIDES) {
    // Out, then up and back, like a crescent.
    sketch
      .cylinder(
        BONE,
        { height: size, bottom: size * 0.3, top: size * 0.22 },
        {
          x: at.x + side * size * 0.55,
          y: at.y + size * 0.08,
          z: at.z,
          rotateZ: -side * 1.35,
        },
      )
      .cylinder(
        BONE,
        { height: size, bottom: size * 0.22, top: size * 0.04 },
        {
          x: at.x + side * size * 1.12,
          y: at.y + size * 0.5,
          z: at.z - size * 0.12,
          rotateZ: -side * 0.25,
          rotateX: -0.35,
        },
      );
  }
}

function dog(): Body {
  const skin = SKINS.dog;
  return {
    torso: (sketch) => {
      sketch
        .box(skin, 0.2, 0.25, 0.32, { z: 0.06 })
        .box(skin, 0.15, 0.16, 0.36, { y: 0.03, z: -0.24 })
        .box(SHRIVELLED, 0.05, 0.03, 0.66, { y: 0.13, z: -0.1 })
        .box(FLESH, 0.16, 0.1, 0.12, { x: 0.02, y: 0.02, z: -0.22 })
        .cylinder(
          skin,
          { height: 0.32, bottom: 0.05, top: 0.02 },
          { y: 0.02, z: -0.52, rotateX: -2.2 },
        );
      for (const z of [-0.04, 0.04, 0.12]) sketch.box(SHRIVELLED, 0.21, 0.17, 0.02, { z });
    },
    reach: (sketch) => {
      sketch
        .box(skin, 0.11, 0.13, 0.22, { y: 0.03, z: 0.06, rotateX: -0.5 })
        .box(skin, 0.16, 0.14, 0.16, { y: 0.11, z: 0.2 })
        .box(skin, 0.08, 0.06, 0.18, { y: 0.09, z: 0.35 })
        .box(BONE, 0.07, 0.025, 0.15, { y: 0.05, z: 0.35 })
        .box(FLESH, 0.07, 0.03, 0.17, { y: 0, z: 0.33, rotateX: 0.35 });
      for (const side of SIDES) {
        sketch.box(SHRIVELLED, 0.05, 0.1, 0.03, {
          x: side * 0.06,
          y: 0.21,
          z: 0.16,
          rotateZ: -side * 0.3,
        });
      }
      eyes(sketch, 0.032, 0.09, 0.13, 0.285);
    },
    leg: (sketch) => {
      sketch
        .box(skin, 0.075, 0.22, 0.1, { y: -0.1 })
        .box(SHRIVELLED, 0.045, 0.22, 0.05, { y: -0.29, z: 0.01 })
        .box(HOOF, 0.055, 0.03, 0.09, { y: -0.395, z: 0.03 });
    },
    limbScale: UNCHANGED,
    torsoAt: 0.48,
    reachAt: { y: 0.52, z: 0.2 },
    legsAt: [0.14, -0.36].flatMap((z) => SIDES.map((side) => ({ x: side * 0.08, y: 0.41, z }))),
    stance: 'fourLegged',
  };
}

function carabao(): Body {
  const skin = SKINS.carabao;
  return {
    torso: (sketch) => {
      sketch
        .box(skin, 0.74, 0.7, 0.72, { y: 0.02, z: 0.01 })
        .box(skin, 0.66, 0.6, 0.74, { y: 0, z: -0.67 })
        .blob(skin, 0.6, 0.46, { y: 0.32, z: 0.05 })
        .box(SHRIVELLED, 0.12, 0.05, 1.3, { y: 0.32, z: -0.4 })
        .box(FLESH, 0.7, 0.26, 0.3, { x: 0.02, y: 0.02, z: -0.65 })
        .cylinder(
          SHRIVELLED,
          { height: 0.6, bottom: 0.03, top: 0.06 },
          { y: -0.02, z: -1.09, rotateX: 0.2 },
        );
      // Ribs show through the wound.
      for (const z of [-0.75, -0.65, -0.55])
        sketch.box(BONE, 0.715, 0.3, 0.035, { x: 0.02, y: 0.02, z });
      for (const z of [-0.15, 0.01, 0.17]) sketch.box(SHRIVELLED, 0.75, 0.5, 0.03, { y: 0, z });
    },
    reach: (sketch) => {
      sketch
        .box(skin, 0.4, 0.44, 0.4, { y: -0.02, z: 0.1, rotateX: 0.3 })
        .box(skin, 0.36, 0.36, 0.34, { y: -0.04, z: 0.38 })
        .box(skin, 0.26, 0.24, 0.3, { y: -0.13, z: 0.62 })
        .box(BONE, 0.2, 0.05, 0.34, { y: 0.03, z: 0.56, rotateX: 0.35 })
        .box(HOLLOW, 0.2, 0.08, 0.05, { y: -0.12, z: 0.76 })
        .box(FLESH, 0.2, 0.05, 0.26, { y: -0.29, z: 0.6, rotateX: 0.25 });
      for (const side of SIDES) {
        sketch.box(SHRIVELLED, 0.2, 0.08, 0.05, {
          x: side * 0.26,
          y: 0,
          z: 0.3,
          rotateZ: side * 0.3,
        });
      }
      horns(sketch, 0.36, { x: 0, y: 0.12, z: 0.34 });
      eyes(sketch, 0.055, 0.3, 0.02, 0.555);
    },
    leg: (sketch) => {
      sketch
        .box(skin, 0.21, 0.36, 0.25, { y: -0.14 })
        .box(SHRIVELLED, 0.13, 0.42, 0.14, { y: -0.48 })
        .box(HOOF, 0.17, 0.11, 0.19, { y: -0.695, z: 0.02 });
    },
    limbScale: UNCHANGED,
    torsoAt: 1.02,
    reachAt: { y: 1.16, z: 0.37 },
    legsAt: [0.15, -0.85].flatMap((z) => SIDES.map((side) => ({ x: side * 0.24, y: 0.75, z }))),
    stance: 'fourLegged',
  };
}

/** Human, carabao and roots in one, bent over under its own weight. */
function mutation(): Body {
  const skin = SKINS.mutation;
  const hip = 1.05;
  return {
    torso: (sketch) => {
      sketch
        .box(skin, 0.72, 0.5, 0.5, { y: 0.2 })
        .box(skin, 1.12, 0.66, 0.72, { y: 0.72, z: 0.1, rotateX: 0.25 })
        .blob(skin, 1, 0.7, { y: 1.02, z: -0.08 })
        .box(FLESH, 0.4, 0.42, 0.74, { x: 0.22, y: 0.66, z: 0.13, rotateX: 0.25 })
        .box(BARK, 0.76, 0.1, 0.54, { y: 0.02, rotateZ: 0.12 })
        .box(BARK_LIGHT, 0.1, 0.9, 0.08, { x: -0.3, y: 0.55, z: 0.42, rotateZ: 0.35 })
        // The head hangs in front of the shoulders.
        .box(skin, 0.32, 0.3, 0.4, { y: 0.98, z: 0.46 })
        .box(skin, 0.36, 0.38, 0.36, { y: 1.02, z: 0.68 })
        .box(HOLLOW, 0.24, 0.12, 0.06, { y: 0.9, z: 0.85 })
        .box(BONE, 0.22, 0.03, 0.08, { y: 0.945, z: 0.85 });
      for (const y of [0.52, 0.64, 0.76]) {
        sketch.box(BONE, 0.42, 0.035, 0.76, { x: 0.22, y, z: 0.13, rotateX: 0.25 });
      }
      horns(sketch, 0.4, { x: 0, y: 1.2, z: 0.66 });
      eyes(sketch, 0.06, 0.18, 1.08, 0.865);
      mushroom(sketch, 0.3, { x: -0.28, y: 1.32, z: -0.18, rotateZ: 0.3 });
      mushroom(sketch, 0.22, { x: 0.05, y: 1.4, z: -0.24, rotateX: -0.3 }, CAP_PALE);
      mushroom(sketch, 0.26, { x: 0.32, y: 1.28, z: -0.14, rotateZ: -0.35 });
    },
    reach: (sketch) => {
      sketch
        .box(skin, 0.3, 0.6, 0.32, { x: 0.68, y: -0.22 })
        .box(SHRIVELLED, 0.24, 0.6, 0.26, { x: 0.7, y: -0.76 })
        .box(skin, 0.3, 0.24, 0.3, { x: 0.7, y: -1.12 })
        .blob(BARK, 0.46, 0.5, { x: -0.66, y: -0.05 });
      for (const [x, z] of [
        [-0.74, 0.06],
        [-0.6, 0.08],
        [-0.66, -0.08],
      ] as const) {
        hangingRoot(sketch, 1.45, 0.2, { x, y: -0.1, z });
      }
    },
    leg: (sketch) => {
      sketch
        .box(skin, 0.34, 0.55, 0.38, { y: -0.24 })
        .box(SHRIVELLED, 0.24, 0.46, 0.26, { y: -0.72 })
        .box(HOOF, 0.32, 0.14, 0.4, { y: -hip + 0.07, z: 0.05 });
    },
    limbScale: UNCHANGED,
    torsoAt: hip,
    reachAt: { y: 1.98, z: 0.12 },
    legsAt: SIDES.map((side) => ({ x: side * 0.24, y: hip, z: 0 })),
    stance: 'upright',
  };
}

/** Everything a kind looks like. How it moves is up to ZombieRenderer. */
export const BODIES: Readonly<Record<ZombieKind, Body>> = {
  walker: person({
    kind: 'walker',
    height: ZOMBIES.walker.height,
    shirt: '#5a4a44',
  }),
  runner: person({
    kind: 'runner',
    height: ZOMBIES.runner.height,
    shirt: '#6a2f28',
    wide: 0.85,
  }),
  brute: person({
    kind: 'brute',
    height: ZOMBIES.brute.height,
    shirt: '#3d4a3a',
    wide: 1.5,
  }),
  // The size of a walker, lying down.
  crawler: person({
    kind: 'crawler',
    height: ZOMBIES.walker.height,
    shirt: '#4a4438',
    stance: 'lying',
  }),
  dog: dog(),
  mushroom: person({
    kind: 'mushroom',
    height: ZOMBIES.mushroom.height,
    shirt: '#5b5546',
    growths: (sketch, unit) => {
      const head = 0.43 * ZOMBIES.mushroom.height;
      sketch
        .cylinder(CAP, { height: 0.16, bottom: 0.62, top: 0.2, sides: 9 }, { y: head + 0.17 })
        .cylinder(CAP_PALE, { height: 0.03, bottom: 0.56, sides: 9 }, { y: head + 0.08 });
      for (const [x, z] of [
        [0.14, 0.08],
        [-0.12, 0.12],
        [0.02, -0.17],
      ] as const) {
        sketch.box(CAP_PALE, 0.07, 0.03, 0.07, { x, y: head + 0.215, z });
      }
      mushroom(sketch, 0.17 * unit, { x: -0.21, y: 0.63, rotateZ: 0.5 });
      mushroom(sketch, 0.13 * unit, { x: 0.2, y: 0.62, z: -0.05, rotateZ: -0.4 }, CAP_PALE);
      mushroom(sketch, 0.12 * unit, { x: 0.08, y: 0.42, z: 0.16, rotateX: 1.2 });
      mushroom(sketch, 0.16 * unit, { x: -0.05, y: 0.4, z: -0.17, rotateX: -1.1 });
    },
  }),
  root: person({
    kind: 'root',
    height: ZOMBIES.root.height,
    shirt: BARK,
    growths: (sketch, unit) => {
      const head = 0.43 * ZOMBIES.root.height;
      for (const [x, tilt] of [
        [-0.16, 0.5],
        [0.02, -0.25],
        [0.15, -0.6],
      ] as const) {
        sketch.box(BARK_LIGHT, 0.07, 0.72 * unit, 0.3 * unit, {
          x,
          y: 0.3 * unit,
          rotateZ: tilt * 0.5,
        });
        // Twigs in place of hair.
        sketch.cylinder(
          BARK,
          { height: 0.3, bottom: 0.06, top: 0.01, sides: 4 },
          {
            x: x * 0.8,
            y: head + 0.2,
            z: -0.04,
            rotateZ: -x * 3,
          },
        );
      }
    },
    limbs: {
      reach: (sketch) => {
        const unit = ZOMBIES.root.height / HUMAN_HEIGHT;
        for (const side of SIDES) {
          for (const [aside, z] of [
            [0.24, 0.04],
            [0.32, -0.03],
          ] as const) {
            hangingRoot(sketch, 1.05 * unit, 0.12, { x: side * aside * unit, y: 0.04, z });
          }
        }
      },
      leg: (sketch) => {
        const length = ZOMBIES.root.height * HIPS;
        hangingRoot(sketch, length - 0.03, 0.2, { x: 0, y: 0, z: 0 });
        for (const turn of [-0.7, 0, 0.7]) {
          sketch.box(BARK, 0.06, 0.05, 0.3, {
            y: -length + 0.025,
            z: 0.08,
            x: turn * 0.1,
            rotateY: turn,
          });
        }
      },
    },
  }),
  carabao: carabao(),
  mutation: mutation(),
};

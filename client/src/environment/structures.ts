import type { Structure, StructureKind } from '@brownout/shared';
import type { MeshSketch } from './MeshSketch';

/**
 * How each kind of structure looks. Placeholder art made of simple shapes, kept inside or right
 * against the box the server collides with, so nothing visible can be walked through. To use a real
 * model later, load it here and place it on the same box.
 */
type Painter = (sketch: MeshSketch, glow: MeshSketch, box: Structure, index: number) => void;

const DOOR = '#3a2a1f';
const GLASS = '#1d2427';
const LIT_GLASS = '#ffc477';
const TYRE = '#161616';
const TRUNK = '#4b4030';

function pick(colors: readonly string[], index: number): string {
  return colors[index % colors.length] ?? '#888888';
}

function walls(sketch: MeshSketch, color: string, { x, z, width, depth, height }: Structure): void {
  sketch.box(color, width, height, depth, { x, y: height / 2, z });
  // A darker foot, as if splashed by years of rain.
  sketch.box('#4b463c', width + 0.06, 0.5, depth + 0.06, { x, y: 0.25, z });
}

/** Rows of windows on the two long sides. Every other one is lit while there is power. */
function windows(
  sketch: MeshSketch,
  glow: MeshSketch,
  { x, z, width, depth }: Structure,
  options: { y: number; spacing: number; size: readonly [number, number]; offset: number },
): void {
  const alongX = width >= depth;
  const length = alongX ? width : depth;
  const side = (alongX ? depth : width) / 2;
  const count = Math.max(1, Math.floor((length - 1.4) / options.spacing));
  const [wide, tall] = options.size;
  for (let index = 0; index < count; index += 1) {
    const along = (index - (count - 1) / 2) * options.spacing;
    for (const face of [-1, 1]) {
      const lit = (index + options.offset + (face > 0 ? 1 : 0)) % 2 === 0;
      const target = lit ? glow : sketch;
      const across = face * (side + 0.02);
      target.box(lit ? LIT_GLASS : GLASS, alongX ? wide : 0.08, tall, alongX ? 0.08 : wide, {
        x: x + (alongX ? along : across),
        y: options.y,
        z: z + (alongX ? across : along),
      });
    }
  }
}

/** Doors face the middle of town. */
function door(sketch: MeshSketch, box: Structure, wide = 1.1, tall = 2.1): void {
  const { x, z, width, depth } = box;
  if (Math.abs(x) > Math.abs(z)) {
    const face = x > 0 ? -1 : 1;
    sketch.box(DOOR, 0.1, tall, wide, { x: x + face * (width / 2 + 0.03), y: tall / 2, z });
  } else {
    const face = z > 0 ? -1 : 1;
    sketch.box(DOOR, wide, tall, 0.1, { x, y: tall / 2, z: z + face * (depth / 2 + 0.03) });
  }
}

function roof(sketch: MeshSketch, color: string, box: Structure, height: number, hip = 0): void {
  const { x, z } = box;
  const size = { width: box.width + 0.9, depth: box.depth + 0.9, height, hip };
  sketch.roof(color, size, { x, y: box.height, z });
}

/** Lets a vehicle be drawn as if it always faced +z. */
function vehicle(
  sketch: MeshSketch,
  { x, z, width, depth }: Structure,
): {
  length: number;
  breadth: number;
  part: (
    color: string,
    size: readonly [number, number, number],
    at: readonly [number, number, number],
  ) => void;
  wheels: (diameter: number, positions: readonly number[]) => void;
} {
  const alongX = width > depth;
  const part = (
    color: string,
    [wide, tall, long]: readonly [number, number, number],
    [side, up, ahead]: readonly [number, number, number],
  ): void => {
    sketch.box(color, alongX ? long : wide, tall, alongX ? wide : long, {
      x: x + (alongX ? ahead : side),
      y: up,
      z: z + (alongX ? side : ahead),
    });
  };
  const breadth = alongX ? depth : width;
  return {
    length: alongX ? width : depth,
    breadth,
    part,
    wheels: (diameter, positions) => {
      for (const ahead of positions) {
        for (const side of [-1, 1]) {
          const across = side * (breadth / 2 - 0.12);
          sketch.cylinder(
            TYRE,
            { height: 0.24, bottom: diameter, sides: 8 },
            {
              x: x + (alongX ? ahead : across),
              y: diameter / 2,
              z: z + (alongX ? across : ahead),
              ...(alongX ? { rotateX: Math.PI / 2 } : { rotateZ: Math.PI / 2 }),
            },
          );
        }
      }
    },
  };
}

const plain =
  (color: string): Painter =>
  (sketch, _glow, { x, z, width, depth, height, base = 0 }) => {
    sketch.box(color, width, height - base, depth, { x, y: (height + base) / 2, z });
  };

export const PAINTERS: Readonly<Record<StructureKind, Painter>> = {
  bunkerWall: plain('#6b6d66'),
  earth: plain('#3c4a2c'),
  church: (sketch, glow, box) => {
    const { x, z, width, depth, height } = box;
    walls(sketch, '#9a8f7a', box);
    roof(sketch, '#5a3a2c', box, 5);
    windows(sketch, glow, box, { y: 4.6, spacing: 4.4, size: [1, 2.6], offset: 0 });
    // Bell tower at the front, over the door.
    const front = z - depth / 2 + 2.2;
    sketch.box('#8d8370', 4.2, 15, 4.2, { x, y: 7.5, z: front });
    sketch.box('#241f1a', 4.3, 2, 2, { x, y: 12.6, z: front });
    sketch.box('#241f1a', 2, 2, 4.3, { x, y: 12.6, z: front });
    sketch.roof('#5a3a2c', { width: 5, depth: 5, height: 3, hip: 2.5 }, { x, y: 15, z: front });
    sketch.box('#cfc6ae', 0.18, 2, 0.18, { x, y: 18.8, z: front });
    sketch.box('#cfc6ae', 1.1, 0.18, 0.18, { x, y: 19.2, z: front });
    sketch.box(DOOR, 2.4, 3.6, 0.1, { x, y: 1.8, z: z - depth / 2 - 0.03 });
    for (const side of [-1, 1]) {
      sketch.box('#8d8370', 0.5, height, 0.25, {
        x: x + side * (width / 2 - 0.6),
        y: height / 2,
        z: z - depth / 2 - 0.1,
      });
    }
  },
  municipalHall: (sketch, glow, box) => {
    const { x, z, width, depth, height } = box;
    walls(sketch, '#a7a394', box);
    roof(sketch, '#4d5a52', box, 2.6, 3);
    windows(sketch, glow, box, { y: 2.2, spacing: 3.4, size: [1.3, 1.5], offset: 1 });
    windows(sketch, glow, box, { y: 5.8, spacing: 3.4, size: [1.3, 1.5], offset: 0 });
    for (let index = 0; index < 5; index += 1) {
      sketch.box('#c2bda9', 0.35, height, 0.35, {
        x: x + width / 2 + 0.1,
        y: height / 2,
        z: z + (index - 2) * (depth / 5),
      });
    }
    door(sketch, box, 2, 2.7);
  },
  market: (sketch, _glow, box) => {
    const { x, z, width, depth, height } = box;
    walls(sketch, '#6f6a5c', box);
    roof(sketch, '#7a4630', box, 1.7, 2);
    // Awnings above head height, over crates of produce painted against the wall.
    const colors = ['#8c3b32', '#b8a24c', '#3d6a5b', '#6d5a86'];
    for (let index = 0; index < 5; index += 1) {
      const along = (index - 2) * (width / 5);
      for (const face of [-1, 1]) {
        sketch.box(pick(colors, index + (face > 0 ? 2 : 0)), 3, 0.08, 1.5, {
          x: x + along,
          y: 2.75,
          z: z + face * (depth / 2 + 0.6),
          rotateX: face * 0.35,
        });
        sketch.box('#2a2620', 2.6, 1.6, 0.1, {
          x: x + along,
          y: 1.5,
          z: z + face * (depth / 2 + 0.02),
        });
      }
    }
    sketch.box('#d8d2bd', 5, 0.9, 0.12, {
      x: x - width / 2 - 0.05,
      y: height - 0.7,
      z,
      rotateY: Math.PI / 2,
    });
  },
  school: (sketch, glow, box) => {
    walls(sketch, '#8f9a80', box);
    roof(sketch, '#5d3b30', box, 1.9, 2);
    windows(sketch, glow, box, { y: 2.3, spacing: 2.6, size: [1.6, 1.2], offset: 0 });
    door(sketch, box);
  },
  clinic: (sketch, glow, box) => {
    const { x, z, depth } = box;
    walls(sketch, '#b9c0ba', box);
    roof(sketch, '#4e6b66', box, 1.4, 1.5);
    windows(sketch, glow, box, { y: 2, spacing: 3, size: [1.2, 1], offset: 0 });
    door(sketch, box);
    const sign = { x: x + 2.6, y: 3, z: z + depth / 2 + 0.08 };
    sketch.box('#e9efe9', 1.3, 1.3, 0.1, sign);
    sketch.box('#2f8a5b', 0.95, 0.28, 0.14, sign).box('#2f8a5b', 0.28, 0.95, 0.14, sign);
  },
  garage: (sketch, _glow, box) => {
    const { x, z, width, depth, height } = box;
    walls(sketch, '#5f6b70', box);
    sketch.box('#3e464a', width + 0.5, 0.25, depth + 0.5, { x, y: height + 0.1, z });
    for (const side of [-1, 1]) {
      for (let slat = 0; slat < 7; slat += 1) {
        sketch.box(slat % 2 ? '#7d858a' : '#6b7378', 3.6, 0.42, 0.08, {
          x: x + side * 2.3,
          y: 0.25 + slat * 0.44,
          z: z + depth / 2 + 0.03,
        });
      }
    }
    sketch.box('#c49a34', 5, 0.7, 0.1, { x, y: 3.8, z: z + depth / 2 + 0.06 });
  },
  sariSari: (sketch, glow, box, index) => {
    const { x, z, width, depth } = box;
    walls(sketch, pick(['#6d7f86', '#7f6d58'], index), box);
    roof(sketch, '#7d5a34', box, 0.9);
    const face = z > 0 ? -1 : 1;
    // The shop window with its grille and hanging sachets.
    glow.box(LIT_GLASS, width * 0.6, 1, 0.06, { x, y: 1.7, z: z + face * (depth / 2 + 0.02) });
    for (let bar = -3; bar <= 3; bar += 1) {
      sketch.box('#33302a', 0.05, 1.1, 0.06, {
        x: x + bar * 0.42,
        y: 1.7,
        z: z + face * (depth / 2 + 0.08),
      });
    }
    sketch.box('#a03a30', width, 0.5, 0.1, { x, y: 2.65, z: z + face * (depth / 2 + 0.1) });
  },
  house: (sketch, glow, box, index) => {
    walls(sketch, pick(['#8a8172', '#7c8a86', '#94806a', '#84876c'], index), box);
    roof(sketch, pick(['#5b4038', '#4a4f4c', '#6a4632'], index), box, 1.9, index % 2 ? 2 : 0);
    windows(sketch, glow, box, { y: 1.9, spacing: 3, size: [1.1, 1], offset: index });
    door(sketch, box);
  },
  bahayKubo: (sketch, glow, box, index) => {
    const { x, z, width, depth, height } = box;
    sketch.box('#7a6238', width, height - 0.8, depth, { x, y: 0.8 + (height - 0.8) / 2, z });
    // Raised on posts. The space underneath is dark and still solid.
    sketch.box('#2b2418', width - 0.5, 0.8, depth - 0.5, { x, y: 0.4, z });
    for (const [sideX, sideZ] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const) {
      sketch.box('#5d4a2a', 0.22, 0.9, 0.22, {
        x: x + sideX * (width / 2 - 0.12),
        y: 0.45,
        z: z + sideZ * (depth / 2 - 0.12),
      });
    }
    roof(sketch, '#8a733f', box, 2.8, 1.8);
    windows(sketch, glow, box, { y: 2.1, spacing: 2.4, size: [1.1, 0.9], offset: index });
  },
  safehouseWall: (sketch, _glow, { x, z, width, depth, height }) => {
    sketch.box('#8d9189', width, height, depth, { x, y: height / 2, z });
    sketch.box('#3f6257', width + 0.03, 1, depth + 0.03, { x, y: 0.5, z });
  },
  stash: (sketch, _glow, { x, z, width, depth, height }) => {
    sketch.box('#4a5a3a', width, height * 0.8, depth, { x, y: height * 0.4, z });
    sketch.box('#5d7049', width + 0.06, height * 0.2, depth + 0.06, { x, y: height * 0.9, z });
    for (const side of [-0.5, 0.5]) {
      sketch.box('#23281c', 0.1, height + 0.02, depth + 0.1, { x: x + side, y: height / 2, z });
    }
  },
  generator: (sketch, _glow, { x, z, width, depth, height }) => {
    sketch.box('#b5662a', width, height * 0.72, depth, { x, y: 0.15 + height * 0.36, z });
    sketch.box('#2a2a2a', width + 0.1, 0.2, depth + 0.1, { x, y: 0.1, z });
    sketch.box('#33373a', width * 0.5, height * 0.2, depth * 0.8, {
      x: x - 0.4,
      y: height * 0.9,
      z,
    });
    sketch.cylinder(
      '#1d1f20',
      { height: 0.9, bottom: 0.16 },
      { x: x + 0.9, y: height + 0.1, z: z + 0.4 },
    );
    for (let slot = 0; slot < 4; slot += 1) {
      sketch.box('#4b2c14', 0.9, 0.08, depth + 0.04, { x: x - 0.5, y: 0.5 + slot * 0.2, z });
    }
  },
  jeepney: (sketch, _glow, box, index) => {
    const { length, breadth, part, wheels } = vehicle(sketch, box);
    const color = pick(['#a83a32', '#2f6f7c'], index);
    part(color, [breadth, 0.9, length - 1.4], [0, 0.95, -0.7]);
    part('#c9ccd0', [breadth * 0.92, 0.8, 1.5], [0, 0.85, length / 2 - 0.75]);
    part(GLASS, [breadth + 0.02, 0.65, length - 2.4], [0, 1.72, -0.7]);
    part(color, [breadth, 0.22, length - 1.4], [0, 2.12, -0.7]);
    part('#d9b33c', [breadth + 0.04, 0.12, length - 1.2], [0, 1.36, -0.7]);
    part('#c9ccd0', [breadth * 0.8, 0.12, length - 2.6], [0, 2.34, -0.9]);
    part('#e8dfb0', [breadth * 0.7, 0.35, 0.06], [0, 1, length / 2]);
    wheels(0.75, [-length / 2 + 1, length / 2 - 0.9]);
  },
  car: (sketch, _glow, box, index) => {
    const { length, breadth, part, wheels } = vehicle(sketch, box);
    const color = pick(['#7d8790', '#59302c', '#8d8a78'], index);
    part(color, [breadth, 0.55, length], [0, 0.6, 0]);
    part(GLASS, [breadth * 0.88, 0.5, length * 0.5], [0, 1.1, -0.15]);
    part(color, [breadth * 0.86, 0.1, length * 0.42], [0, 1.4, -0.15]);
    part('#3b3f42', [breadth, 0.18, 0.1], [0, 0.45, length / 2]);
    wheels(0.62, [-length / 2 + 0.8, length / 2 - 0.8]);
  },
  tricycle: (sketch, _glow, box, index) => {
    const { length, breadth, part, wheels } = vehicle(sketch, box);
    part(pick(['#3d7a56', '#b0702c'], index), [breadth * 0.6, 0.8, length * 0.8], [0.35, 0.75, 0]);
    part('#d8d4c4', [breadth, 0.1, length * 0.9], [0, 1.65, 0]);
    part('#26292b', [0.3, 0.45, length * 0.8], [-0.65, 0.75, 0]);
    for (const ahead of [-0.4, 0.4]) {
      part('#8c9094', [0.06, 0.8, 0.06], [breadth / 2 - 0.12, 1.25, ahead * length]);
      part('#8c9094', [0.06, 0.8, 0.06], [-breadth / 2 + 0.3, 1.25, ahead * length]);
    }
    wheels(0.55, [-length / 2 + 0.45, length / 2 - 0.35]);
  },
  truck: (sketch, _glow, box) => {
    const { length, breadth, part, wheels } = vehicle(sketch, box);
    part('#4d5b45', [breadth, 1.7, 2], [0, 1.45, length / 2 - 1]);
    part(GLASS, [breadth * 0.9, 0.7, 0.08], [0, 1.9, length / 2 + 0.01]);
    part('#5a4b36', [breadth, 0.35, length - 2.1], [0, 0.95, -1]);
    for (const side of [-1, 1]) {
      part('#6b5a40', [0.1, 1.5, length - 2.1], [side * (breadth / 2 - 0.05), 1.85, -1]);
    }
    part('#6b5a40', [breadth, 1.5, 0.1], [0, 1.85, -length / 2 + 0.05]);
    part('#8a7a4e', [breadth * 0.85, 0.9, length - 2.6], [0, 1.55, -1]);
    wheels(0.95, [-length / 2 + 0.9, -length / 2 + 2, length / 2 - 1]);
  },
  wall: (sketch, _glow, { x, z, width, depth, height }) => {
    sketch.box('#77736a', width, height, depth, { x, y: height / 2, z });
    sketch.box('#8d897e', width + 0.15, 0.15, depth + 0.15, { x, y: height, z });
  },
  crate: (sketch, _glow, { x, z, width, depth, height }) => {
    sketch.box('#7a5c36', width - 0.08, height - 0.04, depth - 0.08, { x, y: height / 2, z });
    for (const up of [0.08, height - 0.06]) {
      sketch.box('#94724a', width, 0.12, depth, { x, y: up, z });
    }
  },
  tree: (sketch, _glow, { x, z, height }, index) => {
    if (index % 3 === 0) {
      paintPalm(sketch, x, z, height + 1.5, index);
      return;
    }
    const greens = ['#2c4222', '#34491f', '#273a20'];
    sketch.cylinder(TRUNK, { height, bottom: 0.6, top: 0.35 }, { x, y: height / 2, z });
    for (let part = 0; part < 3; part += 1) {
      const angle = index + part * 2.1;
      sketch.blob(pick(greens, index + part), 4.4 - part * 0.6, 2.8, {
        x: x + Math.sin(angle) * 1.1,
        y: height - 0.7 + part * 0.9,
        z: z + Math.cos(angle) * 1.1,
      });
    }
  },
};

export function paintPalm(
  sketch: MeshSketch,
  x: number,
  z: number,
  height: number,
  seed: number,
): void {
  sketch.cylinder(TRUNK, { height, bottom: 0.42, top: 0.22, sides: 5 }, { x, y: height / 2, z });
  for (let frond = 0; frond < 7; frond += 1) {
    const angle = seed + (frond / 7) * Math.PI * 2;
    sketch.box(frond % 2 ? '#2b4420' : '#35502a', 0.55, 0.06, 2.9, {
      x: x + Math.sin(angle) * 1.25,
      y: height - 0.25,
      z: z + Math.cos(angle) * 1.25,
      rotateY: angle,
      rotateX: 0.42,
    });
  }
}

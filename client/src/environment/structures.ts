import type { Structure, StructureKind } from '@brownout/shared';
import type { MeshSketch } from './MeshSketch';
import { biomeAt, type Biome } from './biomes';
import { PLACE_PAINTERS } from './interiors';

/**
 * How each kind of structure looks. Placeholder art made of simple shapes, kept inside or right
 * against the box the server collides with, so nothing visible can be walked through. To use a real
 * model later, load it here and place it on the same box.
 */
export type Painter = (sketch: MeshSketch, glow: MeshSketch, box: Structure, index: number) => void;

const DOOR = '#3a2a1f';
const GLASS = '#1d2427';
const LIT_GLASS = '#ffc477';
const TYRE = '#161616';
const TRUNK = '#4b4030';
/** The sides of a mountain and what covers its top. */
const ROCK: Readonly<Record<Biome, readonly [string, string]>> = {
  plains: ['#6f6450', '#4a5a30'],
  highland: ['#5f6259', '#3f5133'],
  city: ['#6d5a4c', '#59493c'],
  ash: ['#46443f', '#5b5a57'],
};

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

/** Fittings draws whatever can open, the buildings their roofs, and Constructions what players build. */
const nothing = (): void => undefined;

export const PAINTERS: Readonly<Record<StructureKind, Painter>> = {
  ...PLACE_PAINTERS,
  ...{ door: nothing, window: nothing, cabinet: nothing, drawers: nothing, freezer: nothing },
  ...{ medicineCabinet: nothing, weaponCase: nothing, crate: nothing, roof: nothing },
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
  craftingTable: (sketch, _glow, { x, z, width, depth, height }) => {
    sketch.box('#8a6a40', width, 0.09, depth, { x, y: height - 0.045, z });
    sketch.box('#6b4f2e', width - 0.1, 0.06, depth - 0.16, { x, y: 0.25, z });
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const at = { x: x + side * (width / 2 - 0.06), z: z + end * (depth / 2 - 0.06) };
        sketch.box('#6b4f2e', 0.1, height - 0.09, 0.1, { ...at, y: (height - 0.09) / 2 });
      }
    }
    // A vice, a saw, a hammer and a tin of nails.
    sketch.box('#4d565b', 0.2, 0.16, 0.12, { x: x - 0.2, y: height + 0.08, z: z - 0.75 });
    sketch.box('#8d9499', 0.06, 0.2, 0.2, { x: x - 0.28, y: height + 0.1, z: z - 0.75 });
    sketch.box('#aab2b7', 0.14, 0.012, 0.5, { x: x + 0.12, y: height + 0.006, z: z - 0.15 });
    sketch.box('#a3402a', 0.12, 0.03, 0.14, { x: x + 0.12, y: height + 0.015, z: z + 0.16 });
    sketch.box('#c9a878', 0.035, 0.03, 0.32, { x: x - 0.2, y: height + 0.015, z: z + 0.25 });
    sketch.box('#4d565b', 0.13, 0.05, 0.05, { x: x - 0.2, y: height + 0.025, z: z + 0.42 });
    const tin = { x: x + 0.15, y: height + 0.07, z: z + 0.7 };
    sketch.cylinder('#7d858a', { height: 0.14, bottom: 0.13, sides: 8 }, tin);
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
  // The ground is drawn with the sea around it.
  sea: () => undefined,
  mountain: (sketch, _glow, { x, z, width, depth, height }) => {
    const [rock, top] = ROCK[biomeAt(x, z)];
    sketch.box(rock, width, height, depth, { x, y: height / 2, z });
    sketch.box(top, width + 0.1, 0.6, depth + 0.1, { x, y: height - 0.28, z });
  },
  bulwark: (sketch, _glow, { x, z, width, depth, height }) => {
    sketch.box('#85847c', width, height, depth, { x, y: height / 2, z });
    sketch.box('#6f6e67', width, 0.6, depth + 0.2, { x, y: 0.3, z });
    sketch.box('#b58a2e', width, 0.35, depth + 0.06, { x, y: height - 0.6, z });
  },
  planWall: (sketch, _glow, box) => walls(sketch, '#9c9281', box),
  sill: (sketch, _glow, box) => walls(sketch, '#9c9281', box),
  silo: (sketch, _glow, { x, z, width, height }) => {
    const wall = height - 1.6;
    sketch.cylinder('#a9b0ae', { height: wall, bottom: width, sides: 12 }, { x, y: wall / 2, z });
    sketch.cylinder(
      '#7d858a',
      { height: 1.6, bottom: width, top: 0.5, sides: 12 },
      { x, y: wall + 0.8, z },
    );
  },
  lighthouse: (sketch, glow, { x, z, width, height }) => {
    const tower = height - 4;
    for (let band = 0; band < 6; band += 1) {
      const thick = width - band * 0.35;
      sketch.cylinder(
        band % 2 ? '#a5482f' : '#d9d4c2',
        { height: tower / 6, bottom: thick, top: thick - 0.35, sides: 12 },
        { x, y: ((band + 0.5) * tower) / 6, z },
      );
    }
    sketch.cylinder('#4b4f52', { height: 0.3, bottom: width - 1, sides: 12 }, { x, y: tower, z });
    glow.cylinder(LIT_GLASS, { height: 2, bottom: 1.6, sides: 8 }, { x, y: tower + 1.2, z });
    sketch.cylinder(
      '#a5482f',
      { height: 1.7, bottom: 2.4, top: 0.2, sides: 8 },
      { x, y: tower + 3.1, z },
    );
  },
  boat: (sketch, _glow, { x, z, width, depth, height }) => {
    const alongX = width > depth;
    const [length, across] = alongX ? [width, depth] : [depth, width];
    const part = (color: string, long: number, high: number, wide: number, y: number): void => {
      sketch.box(color, alongX ? long : wide, high, alongX ? wide : long, { x, y, z });
    };
    const hull = height * 0.5;
    part('#3f6f8a', length * 0.8, hull, across, hull / 2);
    part('#d9d4c2', length, hull * 0.3, across * 0.7, hull * 0.85);
    part('#c9c4b4', length * 0.3, height - hull, across * 0.6, (height + hull) / 2);
  },
  plane: (sketch, _glow, { x, z, width, depth, height }) => {
    sketch.box('#b9bfc0', width, height * 0.45, 1.6, { x, y: height * 0.45, z });
    sketch.box('#a5abac', 2, 0.2, depth, { x: x + width * 0.08, y: height * 0.62, z });
    sketch.box('#a5482f', 1.2, height * 0.5, 0.16, {
      x: x - width / 2 + 0.7,
      y: height * 0.75,
      z,
    });
  },
  tank: (sketch, _glow, { x, z, width, height }) => {
    sketch.cylinder('#c2bfb2', { height, bottom: width, sides: 14 }, { x, y: height / 2, z });
    sketch.cylinder(
      '#a5482f',
      { height: 0.5, bottom: width + 0.04, sides: 14 },
      { x, y: height * 0.7, z },
    );
  },
  rock: (sketch, _glow, { x, z, width, depth, height }) => {
    sketch.box('#77746a', width, height * 0.6, depth, { x, y: height * 0.3, z });
    sketch.box('#828074', width * 0.7, height, depth * 0.75, { x, y: height / 2, z });
  },
  builtWall: nothing,
  builtRoof: nothing,
  barricade: nothing,
  stump: (sketch, _glow, { x, z }) => {
    sketch.cylinder(TRUNK, { height: 0.35, bottom: 0.7, top: 0.6 }, { x, y: 0.17, z });
    sketch.cylinder('#a5865a', { height: 0.04, bottom: 0.56 }, { x, y: 0.36, z });
  },
  scrapHeap: (sketch, _glow, { x, z, width, depth, height }, index) => {
    const colors = ['#7c4a2f', '#6d7579', '#8b5a38', '#565e62'];
    sketch.box('#4b4640', width * 0.96, height * 0.35, depth * 0.96, { x, y: height * 0.17, z });
    for (let part = 0; part < 7; part += 1) {
      const angle = index + part * 0.9;
      const [across, along] = [Math.sin(part * 2.4) * 0.27, Math.cos(part * 3.7) * 0.27];
      sketch.box(pick(colors, index + part), width * 0.42, 0.06, depth * 0.34, {
        ...{ x: x + across * width, y: height * (0.36 + (part % 4) * 0.15), z: z + along * depth },
        ...{ rotateY: angle, rotateX: 0.35 - (part % 3) * 0.3 },
      });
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

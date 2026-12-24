import {
  BUILDINGS,
  CELL,
  CITY_BLOCK_SIZE,
  CITY_BLOCKS,
  HEARTS,
  isLand,
  mountainHeight,
  noise,
  OUTSIDE_SITES,
  PLACES,
  PLAN_BUILDINGS,
  ROADS,
  START_TOWN_IDS,
  STRUCTURES,
  WATER_SOURCES,
  type Rectangle,
} from '@brownout/shared';
import { biomeAt, isShore, type Biome } from './biomes';
import { fieldsIn } from './townPieces';

/**
 * Paints the ground seen from above, one square at a time: grass, sand, roads, fields and the sea. Made here instead of
 * downloaded, because pictures of the whole island would weigh more than everything else together.
 */

/** Pixels along each side of the picture of a square. */
export const PICTURE_SIZE = 256;
/** Rows painted before the game may draw a frame. */
const ROWS_AT_ONCE = 16;

/** The four bytes of a pixel as one number, because writing them one by one takes much longer. */
type Color = number;

function colors(...hex: readonly string[]): readonly Color[] {
  return hex.map((value) => {
    const all = parseInt(value.slice(1), 16);
    const bytes = Uint8Array.of(all >> 16, (all >> 8) & 255, all & 255, 255);
    return new Uint32Array(bytes.buffer)[0] ?? 0;
  });
}

const GRASS: Readonly<Record<Biome, readonly Color[]>> = {
  plains: colors('#4a5a30', '#526236', '#5a6b3a', '#61723e', '#6b7a44', '#76804a'),
  highland: colors('#38492e', '#3f5133', '#465937', '#4d603b', '#566843', '#626f4c'),
  city: colors('#4f4237', '#59493c', '#635143', '#6c5746', '#74604d', '#7c6a56'),
  ash: colors('#4a4947', '#535250', '#5b5a57', '#64625e', '#6c6a66', '#76736d'),
};
const DRY: Readonly<Record<Biome, readonly Color[]>> = {
  plains: colors('#7d7448', '#877c4e'),
  highland: colors('#66684f', '#707159'),
  city: colors('#7d5a44', '#87624a'),
  ash: colors('#3d3b3a', '#454341'),
};
const SAND = colors('#a89468', '#b39f72', '#bda97c', '#c5b288');
const WET_SAND = colors('#7f7252', '#8a7c5a', '#948663');
const SEA = colors('#2c5a63', '#2f606a', '#33666f', '#386d76', '#427983');
const STONES = colors('#6b675c', '#757165', '#7f7b6e', '#625e54');
const YARD = colors('#6f6040', '#7a6a48', '#857350');
const PAVED_YARD = colors('#6a6862', '#73716a', '#7c7a72');
const MUD = colors('#7d6f4c', '#8a7b56', '#978862');
const DEEP_MUD = colors('#4f4a34', '#59523a');
const CAMP = colors('#6f6a50', '#787258', '#827b60', '#6a6650');
const PADDY = colors('#4d4630', '#554d36', '#5c543c');
const RICE = colors('#6a7c3a', '#748642', '#7f914a');
const VERGE = colors('#75694c', '#7f7252', '#6c6146');
const ASPHALT = colors('#5d5c57', '#64635d', '#6b6963', '#58574f');
const LINES = colors('#a89a5a', '#b8a964');
const HOLES = colors('#4a453a', '#544e40');
const SLABS = colors('#7d786a', '#858072', '#8c8778');
const DARK_SLABS = colors('#746f62', '#7b7668', '#827d6e');
const BRICK = colors('#8a5a44', '#94634c', '#9d6b52');
const WEEDS = colors('#5f6b3e', '#6a7644');

const PLAZAS = START_TOWN_IDS.map((id) => HEARTS[id].plaza);
const BLOCKS: readonly Rectangle[] = CITY_BLOCKS.x.flatMap((x) =>
  CITY_BLOCKS.z.map((z) => ({ x, z, ...CITY_BLOCK_SIZE })),
);
const LANDMARKS: ReadonlySet<string> = new Set([
  'church',
  'municipalHall',
  'sariSari',
  'fillingStation',
]);
const YARDS: readonly Rectangle[] = [
  ...START_TOWN_IDS.map((id) => HEARTS[id].safehouse),
  ...BUILDINGS,
  ...PLAN_BUILDINGS,
  ...STRUCTURES.filter(({ kind }) => LANDMARKS.has(kind)),
];
const LAKES = WATER_SOURCES.filter(({ kind }) => kind === 'water');
const CAMPS: readonly Rectangle[] = [
  PLACES.base,
  OUTSIDE_SITES.navalBase,
  OUTSIDE_SITES.gate,
  OUTSIDE_SITES.refinery,
];

interface Surroundings {
  readonly sea: boolean;
  readonly mountain: boolean;
  /** Null where one biome runs into another. */
  readonly biome: Biome | null;
}

/** What lies in and next to each cell of a square, so that most pixels need not look around themselves. */
function surroundingsOf(fromX: number, fromZ: number, metres: number): readonly Surroundings[] {
  const cells = Math.ceil(metres / CELL);
  return Array.from({ length: cells * cells }, (_, index) => {
    const x = fromX + ((index % cells) + 0.5) * CELL;
    const z = fromZ + (Math.floor(index / cells) + 0.5) * CELL;
    let sea = false;
    let mountain = false;
    let mixed = false;
    const biome = biomeAt(x, z);
    // Biomes are mixed over up to 13 metres, and shores reach 7 metres inland.
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        mixed ||= biomeAt(x + dx * 8.5, z + dz * 8.5) !== biome;
        if (Math.abs(dx) > 1 || Math.abs(dz) > 1) continue;
        sea ||= !isLand(x + dx * CELL, z + dz * CELL);
        mountain ||= mountainHeight(x + dx * CELL, z + dz * CELL) > 0;
      }
    }
    return { sea, mountain, biome: mixed ? null : biome };
  });
}

/** The shade of one pixel, from -1 to 1. Only for looks, so it may be quicker than `noise` and not quite the same. */
function speck(x: number, z: number): number {
  let value = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) & 1023) / 511.5 - 1;
}

/** Soft spots of about `cell` pixels, from -1 to 1, that go on in the next square. */
function patches(x: number, z: number, cell: number, seed: number): number {
  const [column, row] = [Math.floor(x / cell), Math.floor(z / cell)];
  const [across, along] = [x / cell - column, z / cell - row];
  const [u, v] = [across * across * (3 - 2 * across), along * along * (3 - 2 * along)];
  const at = (dx: number, dz: number): number => noise(column + dx + seed, row + dz) * 2 - 1;
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

/** What `patches` gives for a whole row of pixels, without asking for the same corners again. */
function rowOf(row: Float32Array, fromX: number, z: number, step: number, cell: number): void {
  let column = NaN;
  let [low, high] = [0, 0];
  for (let index = 0; index < row.length; index += 1) {
    const x = (fromX + (index + 0.5) * step) / cell;
    const next = Math.floor(x);
    if (next !== column) {
      column = next;
      low = patches(next * cell, z, cell, cell);
      high = patches((next + 1) * cell, z, cell, cell);
    }
    const part = x - next;
    row[index] = low + (high - low) * part * part * (3 - 2 * part);
  }
}

/**
 * The picture of the square that begins in the southwest at a point, `metres` wide, as red, green, blue and alpha. Rows go
 * from south to north. Stops between some rows, for whoever has other things to do.
 */
export function* paintGround(
  fromX: number,
  fromZ: number,
  metres: number,
): Generator<undefined, Uint8Array> {
  const step = metres / PICTURE_SIZE;
  const picture = new Uint32Array(PICTURE_SIZE * PICTURE_SIZE);
  /** Close to the edge of what lies here, and fine grains, both from -1 to 1. */
  const middles = new Float32Array(PICTURE_SIZE * PICTURE_SIZE);
  const grains = new Float32Array(PICTURE_SIZE * PICTURE_SIZE);
  const broad = new Float32Array(PICTURE_SIZE);
  const put = (index: number, list: readonly Color[], share: number): void => {
    const last = list.length - 1;
    const shade = share <= 0 ? 0 : Math.min(last, (share * list.length) | 0);
    picture[index] = list[shade] ?? 0;
  };

  const [firstColumn, firstRow] = [Math.round(fromX / step), Math.round(fromZ / step)];
  const surroundings = surroundingsOf(fromX, fromZ, metres);
  const cells = Math.ceil(metres / CELL);
  for (let row = 0; row < PICTURE_SIZE; row += 1) {
    if (row > 0 && row % ROWS_AT_ONCE === 0) yield;
    const z = fromZ + (row + 0.5) * step;
    const cellRow = Math.floor((z - fromZ) / CELL) * cells;
    rowOf(broad, fromX, z, step, 28);
    const middle = middles.subarray(row * PICTURE_SIZE, (row + 1) * PICTURE_SIZE);
    rowOf(middle, fromX, z, step, 4.4);
    for (let column = 0; column < PICTURE_SIZE; column += 1) {
      const index = row * PICTURE_SIZE + column;
      const x = fromX + (column + 0.5) * step;
      const wide = broad[column] ?? 0;
      const near = middle[column] ?? 0;
      const grain = speck(firstColumn + column, firstRow + row);
      grains[index] = grain;
      const share = 0.45 + 0.26 * wide + 0.16 * near + 0.17 * grain;
      const around = surroundings[cellRow + Math.floor((x - fromX) / CELL)];
      if (around?.sea && !isLand(x, z)) {
        put(index, SEA, share + (Math.sin(z * 1.3 + near * 4) > 0.93 ? 0.35 : -0.08));
        continue;
      }
      const ragged = 0.55 * near + 0.45 * grain;
      // Biomes run into each other instead of ending at a line.
      const biome = around?.biome ?? biomeAt(x + near * 7 + grain * 4, z + wide * 9 + grain * 4);
      if (around?.sea && isShore(x, z, 5 + ragged * 2)) {
        put(index, isShore(x, z, 1 + ragged) ? WET_SAND : biome === 'ash' ? DRY.ash : SAND, share);
      } else if (around?.mountain && mountainHeight(x, z) === 0 && isFoot(x, z, 1.6 + ragged)) {
        put(index, biome === 'ash' ? DRY.ash : STONES, share);
      } else if (wide * 0.6 + near * 0.6 + 0.35 * grain > (biome === 'city' ? 0.3 : 0.62)) {
        put(index, DRY[biome], 0.5 + 0.5 * grain);
      } else {
        put(index, GRASS[biome], share);
      }
    }
  }
  yield;

  const here = { x: fromX + metres / 2, z: fromZ + metres / 2, width: metres, depth: metres };
  const near = (all: readonly Rectangle[]): readonly Rectangle[] =>
    all.filter((box) => touches(box, here, 3));
  /** Calls back with every pixel in and around a box, and how far inside it is in metres. */
  const inside = (
    box: Rectangle,
    margin: number,
    paint: (index: number, edge: number, x: number, z: number) => void,
  ): void => {
    const first = (low: number, from: number): number =>
      Math.max(0, Math.floor((low - margin - from) / step));
    const last = (high: number, from: number): number =>
      Math.min(PICTURE_SIZE, Math.ceil((high + margin - from) / step));
    for (
      let row = first(box.z - box.depth / 2, fromZ);
      row < last(box.z + box.depth / 2, fromZ);
      row += 1
    ) {
      const z = fromZ + (row + 0.5) * step;
      const along = box.depth / 2 - Math.abs(z - box.z);
      for (
        let column = first(box.x - box.width / 2, fromX);
        column < last(box.x + box.width / 2, fromX);
        column += 1
      ) {
        const x = fromX + (column + 0.5) * step;
        const index = row * PICTURE_SIZE + column;
        paint(index, Math.min(box.width / 2 - Math.abs(x - box.x), along), x, z);
      }
    }
  };
  /** Covers a box with a ragged edge. */
  const lay = (
    box: Rectangle,
    margin: number,
    rough: number,
    list: readonly Color[],
    where: (index: number, edge: number, x: number, z: number) => boolean = () => true,
    strength = 0.3,
  ): void => {
    inside(box, margin + rough, (index, edge, x, z) => {
      const [soft, grain] = [middles[index] ?? 0, grains[index] ?? 0];
      if (edge + margin + (0.55 * soft + 0.45 * grain) * rough <= 0) return;
      if (where(index, edge, x, z)) put(index, list, 0.5 + strength * soft + 0.3 * grain);
    });
  };
  const soft = (index: number): number => middles[index] ?? 0;
  const grain = (index: number): number => grains[index] ?? 0;

  for (const block of near(BLOCKS)) lay(block, 1.5, 0.8, PAVED_YARD);
  for (const camp of near(CAMPS)) lay(camp, 0, 0.4, CAMP);
  for (const yard of near(YARDS)) lay(yard, 1.3, 1, YARD);
  for (const lake of near(LAKES)) lay(lake, 2, 1.2, MUD);
  for (const lake of near(LAKES)) lay(lake, 0.3, 0.4, DEEP_MUD);
  yield;
  for (const field of fieldsIn(here)) {
    lay(field, 0, 0, PADDY);
    // Rice in rows, for those who cannot afford to see the plants themselves.
    lay(field, -0.6, 0, RICE, (_index, _edge, _x, z) => {
      return Math.floor((z - field.z) / 0.6 + 0.5) % 2 === 0;
    });
  }
  const roads = near(ROADS);
  const plazas = near(PLAZAS);
  for (const road of roads) lay(road, 0.9, 0.8, VERGE, (_index, _edge, x, z) => isLand(x, z));
  for (const road of roads) lay(road, -0.15, 0.35, ASPHALT);
  yield;
  const crossed = [...roads, ...plazas];
  for (const road of roads) {
    const alongX = road.width > road.depth;
    lay(road, -0.6, 0, LINES, (index, _edge, x, z) => {
      const [along, across] = alongX ? [x, z - road.z] : [z, x - road.x];
      if (Math.abs(across) >= 0.17 || Math.floor(along / 1.6) % 2 !== 0) return false;
      return grain(index) > -0.55 && !crossed.some((box) => box !== road && holds(box, x, z, 0.5));
    });
    lay(road, -0.6, 0, HOLES, (index) => soft(index) > 0.8 && grain(index) > -0.4);
  }
  // A plaza is paved with slabs of two shades and a round of brick in its middle.
  for (const plaza of plazas) {
    lay(plaza, 0, 0, SLABS, undefined, 0.15);
    const isDark = (_index: number, _edge: number, x: number, z: number): boolean =>
      (Math.floor((x - plaza.x) / 1.25) + Math.floor((z - plaza.z) / 1.25)) % 2 === 0;
    lay(plaza, 0, 0, DARK_SLABS, isDark, 0.15);
    lay(plaza, 0, 0, BRICK, (_index, edge, x, z) => {
      const far = Math.max(Math.abs(x - plaza.x), Math.abs(z - plaza.z));
      return edge < 0.95 || (far > 3.4 && far < 4.4);
    });
    lay(plaza, 0, 0, WEEDS, (index) => soft(index) + 0.5 * grain(index) > 0.95);
  }
  return new Uint8Array(picture.buffer);
}

function isFoot(x: number, z: number, metres: number): boolean {
  return (
    mountainHeight(x - metres, z) > 0 ||
    mountainHeight(x + metres, z) > 0 ||
    mountainHeight(x, z - metres) > 0 ||
    mountainHeight(x, z + metres) > 0
  );
}

function holds(box: Rectangle, x: number, z: number, margin: number): boolean {
  return (
    Math.abs(x - box.x) < box.width / 2 + margin && Math.abs(z - box.z) < box.depth / 2 + margin
  );
}

function touches(a: Rectangle, b: Rectangle, margin: number): boolean {
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 + margin &&
    Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 + margin
  );
}

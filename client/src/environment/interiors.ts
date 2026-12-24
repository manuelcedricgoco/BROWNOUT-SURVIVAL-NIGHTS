import {
  BUILDINGS,
  BUNKER,
  BUNKER_STRUCTURES,
  RAMP,
  type Building,
  type PlacedBuilding,
  type PlaceId,
  type PlanId,
  type Point,
  type Rectangle,
  type Roof,
  type Structure,
} from '@brownout/shared';
import type { MeshSketch } from './MeshSketch';
import type { Painter } from './structures';
import { lintels, roofOver, type Content } from './townPieces';

/** The places that can be entered: their walls, what stands inside, floors, roofs and the bunker. */

const GLASS = '#1d2427';
const LIT_GLASS = '#ffc477';
const STEEL = '#8c9094';
const WOOD = '#7a5c36';
const CONCRETE = '#6b6d66';
const LAKE = '#27424a';
const GOODS = ['#b9432f', '#4f8a3f', '#e2c33b', '#4a90b8', '#d9d4c2', '#8a7850'];

interface Look {
  readonly wall: string;
  readonly foot: string;
  readonly roof: string;
  readonly floor: string;
  /** Height of a pitched roof. Flat without one. */
  readonly pitch?: number;
  readonly windows: boolean;
}

const LOOKS: Partial<Record<PlaceId, readonly Look[]>> = {
  hospital: [
    { wall: '#b9c4bd', foot: '#5f8a80', roof: '#6f7a76', floor: '#8d9690', windows: true },
  ],
  school: [
    {
      wall: '#b0a98c',
      foot: '#4d6b4a',
      roof: '#6a3a30',
      floor: '#7d6f5a',
      pitch: 2,
      windows: true,
    },
  ],
  market: [
    {
      wall: '#8d8a7c',
      foot: '#4f5c63',
      roof: '#4e5f68',
      floor: '#6d695f',
      pitch: 3,
      windows: false,
    },
  ],
  stores: [
    { wall: '#9a7f62', foot: '#5a4434', roof: '#55585a', floor: '#77736a', windows: true },
    { wall: '#7f8f96', foot: '#3f5560', roof: '#55585a', floor: '#77736a', windows: true },
    { wall: '#a08a5a', foot: '#6b4a2e', roof: '#55585a', floor: '#77736a', windows: true },
  ],
  base: [
    {
      wall: '#6b7358',
      foot: '#474d32',
      roof: '#4a4f3c',
      floor: '#66645a',
      pitch: 1.6,
      windows: true,
    },
    { wall: '#6b7358', foot: '#474d32', roof: '#4a4f3c', floor: '#66645a', windows: false },
  ],
};
const PLAIN: Look = {
  wall: '#a7a394',
  foot: '#77736a',
  roof: '#55585a',
  floor: '#77736a',
  windows: false,
};

function buildingAt({ x, z }: Point): Building | undefined {
  return BUILDINGS.find(
    (building) =>
      Math.abs(x - building.x) <= building.width / 2 &&
      Math.abs(z - building.z) <= building.depth / 2,
  );
}

function lookOf(building: Building | undefined): Look {
  if (!building) return PLAIN;
  const looks = LOOKS[building.place] ?? [];
  const index = BUILDINGS.filter(({ place }) => place === building.place).indexOf(building);
  return looks[index] ?? looks[0] ?? PLAIN;
}

/** Whether a wall is one of the outer ones, so there is something to see through its windows. */
function facesOutside(wall: Structure, building: Building): boolean {
  const alongX = wall.width > wall.depth;
  const across = alongX ? Math.abs(wall.z - building.z) : Math.abs(wall.x - building.x);
  const edge = (alongX ? building.depth : building.width) / 2;
  // The shops stand wall to wall.
  if (building.place === 'stores' && alongX) return false;
  return edge - across < 0.5;
}

function pick(colors: readonly string[], index: number): string {
  return colors[index % colors.length] ?? '#888888';
}

/** Draws as if the longer side always ran along x, with y counted from the floor it stands on. */
function furniture(sketch: MeshSketch, { x, z, width, depth, height, base = 0 }: Structure) {
  const alongX = width >= depth;
  return {
    length: alongX ? width : depth,
    breadth: alongX ? depth : width,
    tall: height - base,
    part: (
      color: string,
      [long, high, wide]: readonly [number, number, number],
      [along, up, across]: readonly [number, number, number] = [0, 0, 0],
    ): void => {
      sketch.box(color, alongX ? long : wide, high, alongX ? wide : long, {
        x: x + (alongX ? along : across),
        y: base + up,
        z: z + (alongX ? across : along),
      });
    },
  };
}

type PlaceKind =
  | 'bambooFence'
  | 'boardFence'
  | 'bunkerWall'
  | 'earth'
  | 'buildingWall'
  | 'fence'
  | 'shelf'
  | 'counter'
  | 'desk'
  | 'bed'
  | 'faucet'
  | 'fountain'
  | 'pump'
  | 'water'
  | 'waterTower'
  | 'mast'
  | 'tent'
  | 'fillingStation';

export const PLACE_PAINTERS: Readonly<Record<PlaceKind, Painter>> = {
  bunkerWall: (sketch, _glow, box) => {
    const { length, breadth, tall, part } = furniture(sketch, box);
    part(CONCRETE, [length, tall, breadth], [0, tall / 2, 0]);
    part('#55574f', [length + 0.02, 0.5, breadth + 0.02], [0, 0.25, 0]);
  },
  earth: (sketch, _glow, { x, z, width, depth, height, base = 0, walkOver }) => {
    // The soil in front of the ramp lies under the grass, where nobody sees it.
    if (walkOver) return;
    sketch.box('#4a4334', width, height - 0.25, depth, { x, y: (height - 0.25) / 2, z });
    sketch.box('#3c4a2c', width, 0.25, depth, { x, y: height - 0.125, z });
    // The ceiling of the rooms below.
    sketch.box('#4d4f49', width, -base, depth, { x, y: base / 2, z });
    for (const [aside, ahead] of [
      [-6, 4],
      [3, -5],
    ] as const) {
      const at = { x: x + aside, z: z + ahead };
      sketch.cylinder(
        '#7d858a',
        { height: 0.2, bottom: 0.5, sides: 8 },
        { ...at, y: height + 0.1 },
      );
    }
  },
  buildingWall: (sketch, glow, box, index) => {
    const building = buildingAt(box);
    const look = lookOf(building);
    const { length, breadth, tall, part } = furniture(sketch, box);
    part(look.wall, [length, tall, breadth], [0, tall / 2, 0]);
    part(look.foot, [length + 0.04, 0.9, breadth + 0.04], [0, 0.45, 0]);
    if (!look.windows || !building || !facesOutside(box, building)) return;
    const count = Math.floor((length - 0.6) / 3);
    for (let pane = 0; pane < count; pane += 1) {
      const lit = (index + pane) % 3 === 0;
      const along = (pane - (count - 1) / 2) * 3;
      const target = lit ? furniture(glow, box) : { part };
      part('#d8d2bd', [1.5, 0.08, breadth + 0.1], [along, 1.32, 0]);
      target.part(lit ? LIT_GLASS : GLASS, [1.4, 1.1, breadth + 0.06], [along, 1.9, 0]);
    }
  },
  bambooFence: (sketch, _glow, box) => {
    const { length, breadth, tall, part } = furniture(sketch, box);
    const count = Math.max(2, Math.round(length / 0.3));
    for (let index = 0; index < count; index += 1) {
      const color = index % 2 ? '#b89a62' : '#a68850';
      const high = tall - (index % 3) * 0.06;
      const along = ((index + 0.5) / count - 0.5) * length;
      part(color, [(length / count) * 0.72, high, breadth * 0.5], [along, high / 2, 0]);
    }
    for (const up of [0.4, tall - 0.35]) part('#7d6338', [length, 0.09, breadth], [0, up, 0]);
  },
  boardFence: (sketch, _glow, box) => {
    const { length, breadth, tall, part } = furniture(sketch, box);
    part('#7a6248', [length, tall - 0.12, breadth * 0.6], [0, (tall - 0.12) / 2 + 0.06, 0]);
    for (const up of [0.4, tall - 0.3]) part('#5b4632', [length, 0.12, breadth], [0, up, 0]);
  },
  fence: (sketch, _glow, box) => {
    const { length, tall, part } = furniture(sketch, box);
    const posts = Math.max(1, Math.round(length / 3));
    for (let post = 0; post <= posts; post += 1) {
      part('#6b7378', [0.1, tall, 0.1], [(post / posts - 0.5) * (length - 0.1), tall / 2, 0]);
    }
    part(STEEL, [length, 0.06, 0.06], [0, tall - 0.03, 0]);
    for (let wire = 0; wire < 7; wire += 1) {
      part('#7d858a', [length, 0.02, 0.02], [0, 0.15 + (wire * (tall - 0.3)) / 7, 0]);
    }
  },
  shelf: (sketch, _glow, box, index) => {
    const { length, breadth, tall, part } = furniture(sketch, box);
    for (const end of [-1, 1]) {
      part('#4b4030', [0.06, tall, breadth], [end * (length / 2 - 0.03), tall / 2, 0]);
    }
    const boards = 4;
    for (let board = 0; board < boards; board += 1) {
      const up = 0.12 + (board * (tall - 0.2)) / (boards - 1);
      part('#6b5a40', [length, 0.05, breadth], [0, up, 0]);
      if (board === boards - 1) continue;
      // Mostly plundered: every third spot still holds something.
      const spots = Math.floor((length - 0.3) / 0.45);
      for (let spot = 0; spot < spots; spot += 1) {
        const seed = index * 7 + board * 5 + spot;
        if (seed % 3 !== 0) continue;
        const high = 0.2 + (seed % 4) * 0.05;
        const along = (spot - (spots - 1) / 2) * 0.45;
        part(pick(GOODS, seed), [0.3, high, breadth * 0.6], [along, up + 0.025 + high / 2, 0]);
      }
    }
  },
  counter: (sketch, _glow, box, index) => {
    const { length, breadth, tall, part } = furniture(sketch, box);
    part(
      pick(['#7f8f7c', '#8a7a5e', '#6f8088'], index),
      [length - 0.1, tall - 0.08, breadth - 0.1],
      [0, (tall - 0.08) / 2, 0],
    );
    part('#b9b3a0', [length, 0.08, breadth], [0, tall - 0.04, 0]);
  },
  desk: (sketch, _glow, box) => {
    const { length, breadth, tall, part } = furniture(sketch, box);
    part(WOOD, [length, 0.06, breadth], [0, tall - 0.03, 0]);
    for (const end of [-1, 1]) {
      part(
        '#5a4b36',
        [0.06, tall - 0.06, breadth - 0.1],
        [end * (length / 2 - 0.08), (tall - 0.06) / 2, 0],
      );
    }
    part('#5a4b36', [length - 0.2, 0.3, 0.04], [0, tall - 0.25, 0]);
  },
  bed: (sketch, _glow, box, index) => {
    const { length, breadth, tall, part } = furniture(sketch, box);
    part('#7d858a', [length, 0.1, breadth], [0, tall * 0.45, 0]);
    for (const end of [-1, 1]) {
      part(STEEL, [0.05, tall + 0.1, breadth], [end * (length / 2 - 0.03), (tall + 0.1) / 2, 0]);
    }
    part('#c9c7ba', [length - 0.12, 0.18, breadth - 0.06], [0, tall * 0.7, 0]);
    part('#e4e2d6', [0.35, 0.1, breadth * 0.7], [length / 2 - 0.3, tall * 0.7 + 0.12, 0]);
    const blanket = pick(['#5f8a80', '#5a6645', '#6f7a8a'], index);
    part(blanket, [length * 0.55, 0.05, breadth], [-length * 0.18, tall * 0.7 + 0.1, 0]);
  },
  faucet: (sketch, _glow, box) => {
    const { length, breadth, tall, part } = furniture(sketch, box);
    part('#b9b3a0', [length, tall - 0.06, breadth], [0, (tall - 0.06) / 2, 0]);
    part('#d7dcd8', [length + 0.04, 0.06, breadth + 0.04], [0, tall - 0.03, 0]);
    part('#5a6266', [length * 0.6, 0.02, breadth * 0.6], [0, tall + 0.005, 0]);
    part('#c9ccd0', [0.05, 0.22, 0.05], [0, tall + 0.1, breadth * 0.36]);
    part('#c9ccd0', [0.05, 0.05, breadth * 0.35], [0, tall + 0.2, breadth * 0.2]);
  },
  fountain: (sketch, _glow, { x, z, width, height }) => {
    const round = (color: string, tall: number, bottom: number, y: number, top = bottom): void => {
      sketch.cylinder(color, { height: tall, bottom, top, sides: 10 }, { x, y, z });
    };
    round('#8d897e', 0.55, width, 0.275);
    round(LAKE, 0.02, width - 0.4, 0.56);
    round('#77736a', height, 0.4, height / 2);
    round('#8d897e', 0.18, 0.5, height - 0.09, 1.1);
    round(LAKE, 0.02, 0.95, height + 0.01);
  },
  pump: (sketch, _glow, { x, z, height }) => {
    sketch.box('#77736a', 0.6, 0.12, 0.6, { x, y: 0.06, z });
    sketch.cylinder(
      '#3f6257',
      { height, bottom: 0.24, top: 0.18, sides: 8 },
      { x, y: height / 2, z },
    );
    sketch.cylinder('#345248', { height: 0.1, bottom: 0.32, sides: 8 }, { x, y: height - 0.1, z });
    sketch.box('#345248', 0.32, 0.08, 0.08, { x: x + 0.22, y: height * 0.68, z });
    sketch.box('#345248', 0.08, 0.14, 0.08, { x: x + 0.34, y: height * 0.64, z });
    sketch.box('#8c9094', 0.05, 0.6, 0.05, { x: x - 0.24, y: height * 0.75, z, rotateZ: -0.35 });
  },
  water: (sketch, _glow, { x, z, width, depth }) => {
    sketch.box(LAKE, width, 0.05, depth, { x, y: 0.035, z });
    // Light catching the ripples.
    for (let ripple = 0; ripple < (width * depth) / 22; ripple += 1) {
      const along = ((ripple * 0.754877) % 1) - 0.5;
      const across = ((ripple * 0.569841) % 1) - 0.5;
      sketch.box('#3d6069', 0.8 + (ripple % 3) * 0.5, 0.01, 0.07, {
        x: x + along * (width - 2.5),
        y: 0.066,
        z: z + across * (depth - 1),
      });
    }
  },
  waterTower: (sketch, _glow, { x, z, width, height }) => {
    const foot = width / 2 - 0.15;
    const tank = height - 4;
    for (const [sideX, sideZ] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const) {
      sketch.box('#6b7378', 0.22, tank, 0.22, {
        x: x + sideX * foot,
        y: tank / 2,
        z: z + sideZ * foot,
      });
    }
    for (const up of [2.6, 5.2, 7.8]) {
      for (const side of [-1, 1]) {
        sketch.box('#5a6266', width - 0.2, 0.1, 0.1, { x, y: up, z: z + side * foot });
        sketch.box('#5a6266', 0.1, 0.1, width - 0.2, { x: x + side * foot, y: up, z });
      }
    }
    sketch.cylinder('#9aa7a8', { height: 3, bottom: width, sides: 12 }, { x, y: tank + 1.5, z });
    sketch.cylinder(
      '#2f8a5b',
      { height: 0.5, bottom: width + 0.02, sides: 12 },
      { x, y: tank + 1.5, z },
    );
    sketch.cylinder(
      '#7d858a',
      { height: 1, bottom: width, top: 0.3, sides: 12 },
      { x, y: tank + 3.5, z },
    );
    sketch.cylinder('#6b7378', { height: tank, bottom: 0.3 }, { x, y: tank / 2, z });
  },
  mast: (sketch, glow, { x, z, width, height }) => {
    const foot = width / 2 - 0.1;
    for (const [sideX, sideZ] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const) {
      sketch.box('#a5482f', 0.12, height, 0.12, {
        x: x + sideX * foot,
        y: height / 2,
        z: z + sideZ * foot,
      });
    }
    for (let up = 1.5; up < height; up += 2) {
      const color = Math.round(up / 2) % 2 ? '#d9d4c2' : '#a5482f';
      for (const side of [-1, 1]) {
        sketch.box(color, width - 0.2, 0.08, 0.08, { x, y: up, z: z + side * foot });
        sketch.box(color, 0.08, 0.08, width - 0.2, { x: x + side * foot, y: up, z });
      }
    }
    glow.blob('#ff5a3c', 0.5, 0.4, { x, y: height, z });
  },
  tent: (sketch, _glow, { x, z, width, depth, height }, index) => {
    const color = pick(['#4d5b45', '#565c3f'], index);
    sketch.roof(color, { width, depth, height }, { x, z });
    // The flap, left open.
    sketch.box('#20251b', 0.08, 1.5, 0.9, { x: x - width / 2 - 0.02, y: 0.75, z });
  },
  fillingStation: (sketch, glow, { x, z, width, depth, height }) => {
    sketch.box('#b0aa98', width, height, depth, { x, y: height / 2, z });
    sketch.box('#4b463c', width + 0.06, 0.5, depth + 0.06, { x, y: 0.25, z });
    sketch.box('#a03a30', width + 1, 0.5, depth + 1, { x, y: height + 0.1, z });
    sketch.box('#d9d4c2', width + 1.04, 0.14, depth + 1.04, { x, y: height + 0.1, z });
    for (const side of [-1, 1]) {
      const front = z + side * (depth / 2 + 0.02);
      glow.box(LIT_GLASS, width * 0.35, 1.3, 0.06, { x: x - 2, y: 1.8, z: front });
      sketch.box('#3a2a1f', 1.1, 2.1, 0.08, { x: x + 1.8, y: 1.05, z: front });
      // Air, water and a price board, against the wall.
      sketch.box('#33506b', 0.5, 1.2, 0.1, { x: x + 3.4, y: 1.3, z: front });
    }
  },
};

/** Roofs, floors, signs, and what closes the wall above every doorway. */
export function paintBuildings(
  sketch: MeshSketch,
  content: Content,
  fallen: ReadonlySet<string>,
): void {
  for (const number of content.buildings) {
    const building = BUILDINGS[number];
    if (!building) continue;
    const { x, z, width, depth, place } = building;
    const { roof, pitch, floor } = lookOf(building);
    sketch.box(floor, width, 0.08, depth, { x, y: 0.04, z });
    // The shops share walls, so their roofs may not reach over each other.
    const over = roofOver(building);
    if (over && fallen.has(over.id)) paintRuin(sketch, building, roof);
    else if (over && over.shape.kind !== 'flat') paintSlopes(sketch, over, roof);
    else paintRoof(sketch, building, { color: roof, pitch, eaves: place === 'stores' ? 0 : 0.8 });
    paintSign(sketch, building);
  }
  for (const { at, width, depth, height, bottom } of content.lintels) {
    const { wall } = lookOf(buildingAt(at));
    sketch.box(wall, width, height - bottom, depth, { ...at, y: (height + bottom) / 2 });
  }
}

/** The same for buildings that come from a plan. */
export function paintPlans(
  sketch: MeshSketch,
  plans: readonly PlacedBuilding[],
  fallen: ReadonlySet<string>,
): void {
  for (const building of plans) {
    const { x, z, width, depth, plan, structures } = building;
    sketch.box('#77736a', width, 0.08, depth, { x, y: 0.04, z });
    const pitch = PITCHED[plan];
    const over = roofOver(building);
    if (over && fallen.has(over.id)) paintRuin(sketch, building, '#6a4632');
    else if (over && over.shape.kind !== 'flat') paintSlopes(sketch, over, '#6a4632');
    else paintRoof(sketch, building, { color: pitch ? '#6a4632' : '#55585a', pitch, eaves: 0.6 });
    const only = (wanted: 'planWall' | 'sill'): Structure[] =>
      structures.filter(({ kind }) => kind === wanted);
    for (const lintel of lintels(only('planWall'), only('sill'))) {
      const { height, bottom } = lintel;
      sketch.box('#9c9281', lintel.width, height - bottom, lintel.depth, {
        ...lintel.at,
        y: (height + bottom) / 2,
      });
    }
  }
}

/** Height of the roof on plans that are too high for a ladder. Flat where it is not listed. */
const PITCHED: Partial<Record<PlanId, number>> = {
  barn: 2.2,
  chapel: 3,
  warehouse: 1.8,
};

/** Short enough not to be in the way of whoever comes up a ladder. */
const EAVES = 0.2;

/** A roof that people can stand on, as steep as the one they walk over. */
export function paintSlopes(
  sketch: MeshSketch,
  { area, base, shape, alongX }: Roof,
  color: string,
): void {
  const { x, z, width, depth } = area;
  const half = shape.kind === 'hip' ? Math.min(width, depth) / 2 : (alongX ? depth : width) / 2;
  const drop = (shape.rise * EAVES) / (half * (shape.until ?? 1));
  const size = { width: width + 2 * EAVES, depth: depth + 2 * EAVES };
  const hip = shape.kind === 'hip' ? half + EAVES : 0;
  // A hipped one goes on to a point instead of ending flat.
  const height = drop * (half / EAVES + 1);
  sketch.roof(
    color,
    { ...size, height, hip, ...(hip === 0 && { alongX }) },
    { x, y: base - drop, z },
  );
}

/** What is left where a roof came down: a few beams over the walls, and rubble that nobody stumbles over. */
export function paintRuin(
  sketch: MeshSketch,
  { x, z, width, depth, height }: Rectangle & { readonly height: number },
  color: string,
): void {
  for (const share of [-0.36, 0.08, 0.3]) {
    sketch.box('#4b3a28', 0.16, 0.18, depth, { x: x + share * width, y: height - 0.1, z });
  }
  for (const [across, along, turn] of [
    [-0.25, 0.2, 0.4],
    [0.2, -0.25, 1.1],
    [0.05, 0.1, 2.2],
    [0.3, 0.3, 0.1],
  ] as const) {
    const at = { x: x + across * width, y: 0.12, z: z + along * depth, rotateY: turn };
    sketch.box(color, 1.5, 0.08, 0.9, at);
    sketch.box('#4b3a28', 1.7, 0.1, 0.12, { ...at, y: 0.2, rotateY: turn + 0.7 });
  }
}

function paintRoof(
  sketch: MeshSketch,
  { x, z, width, depth, height }: Rectangle & { readonly height: number },
  { color, pitch, eaves }: { color: string; pitch: number | undefined; eaves: number },
): void {
  if (pitch) {
    sketch.roof(
      color,
      { width: width + 1, depth: depth + 1, height: pitch, hip: 1 },
      { x, y: height, z },
    );
    return;
  }
  sketch.box(color, width + 0.8, 0.25, depth + eaves, { x, y: height + 0.125, z });
  for (const side of [-1, 1]) {
    sketch.box('#4a4c48', width + 0.8, 0.35, 0.2, {
      x,
      y: height + 0.4,
      z: z + side * ((depth + eaves) / 2 - 0.1),
    });
  }
}

function paintSign(sketch: MeshSketch, building: Building): void {
  const [hospital, school, market, ...rest] = BUILDINGS;
  if (building === hospital) {
    // Over the main door, and on the roof for whoever comes over the road.
    const { x, z, depth, height } = hospital;
    for (const at of [
      { x: x + 4, y: 3.3, z: z - depth / 2 - 0.1 },
      { x, y: height + 1.6, z: z - depth / 2 + 0.6 },
    ]) {
      const size = at.y > height ? 2.2 : 1.3;
      sketch.box('#e9efe9', size, size, 0.12, at);
      sketch.box('#2f8a5b', size * 0.75, size * 0.22, 0.16, at);
      sketch.box('#2f8a5b', size * 0.22, size * 0.75, 0.16, at);
    }
  }
  if (building === school) {
    const { x, z, depth } = school;
    const front = z + depth / 2 + 0.06;
    sketch.box('#4d6b4a', 9, 0.9, 0.12, { x, y: 3.9, z: front });
    sketch.box('#d9d4c2', 7.6, 0.2, 0.16, { x, y: 3.95, z: front });
  }
  if (building === market) {
    const { x, z, depth } = market;
    for (const side of [-1, 1]) {
      const at = { x, y: 4.2, z: z + side * (depth / 2 + 0.06) };
      sketch.box('#a03a30', 10, 1, 0.12, at).box('#e2c33b', 8.4, 0.25, 0.16, at);
    }
  }
  rest
    .filter(({ place }) => place === 'stores')
    .forEach((shop, index) => {
      if (shop !== building) return;
      const { x, z, width, depth, height } = shop;
      const at = { x: x - width / 2 - 0.5, z };
      const color = pick(['#a03a30', '#2f6f7c', '#c49a34'], index);
      sketch.box(color, 0.14, 1, depth - 1, { ...at, y: height - 0.3 });
      sketch.box('#e8dfb0', 0.18, 0.22, depth - 3, { ...at, y: height - 0.3 });
    });
}

/** The floor of the bunker and the way down to it. */
export function paintBunkerFloor(sketch: MeshSketch): void {
  const { x, z, width, depth, floor } = BUNKER;
  sketch.box('#5b5d57', width, 0.2, depth, { x, y: floor - 0.1, z });
  const length = RAMP.fromX - RAMP.toX;
  const slope = Math.atan2(-floor, length);
  const thick = 0.2;
  sketch.box('#63645d', Math.hypot(length, floor), thick, RAMP.width, {
    x: (RAMP.fromX + RAMP.toX) / 2 + (Math.sin(slope) * thick) / 2,
    y: floor / 2 - (Math.cos(slope) * thick) / 2,
    z: RAMP.z,
    rotateZ: slope,
  });
}

/** Where the bunker's red lamps hang: over the way out and over the doors of both rooms. */
export const EMERGENCY_LAMPS: readonly Point[] = [
  { x: BUNKER.x + BUNKER.width / 2 - 0.1, z: RAMP.z },
  { x: BUNKER.x + 0.3, z: -81.5 },
  { x: BUNKER.x + 0.3, z: -90.5 },
  { x: BUNKER.x - 0.3, z: -81.5 },
  { x: BUNKER.x - 0.3, z: -90.5 },
];

export function paintEmergencyLamps(sketch: MeshSketch): void {
  for (const { x, z } of EMERGENCY_LAMPS) {
    sketch.box('#ff3a26', 0.12, 0.14, 0.7, { x, y: BUNKER.ceiling - 0.22, z });
  }
}

/** Where the ground is left out: the rooms and the ramp, up to the outside of their walls. */
export const HOLES = [
  boundsOf(BUNKER_STRUCTURES.filter(({ kind, walkOver }) => kind === 'earth' && !walkOver)),
  { fromX: RAMP.toX, toX: RAMP.fromX, fromZ: RAMP.z - 1.9, toZ: RAMP.z + 1.9 },
];

export interface Bounds {
  readonly fromX: number;
  readonly toX: number;
  readonly fromZ: number;
  readonly toZ: number;
}

function boundsOf(boxes: readonly Structure[]): Bounds {
  return {
    fromX: Math.min(...boxes.map(({ x, width }) => x - width / 2)),
    toX: Math.max(...boxes.map(({ x, width }) => x + width / 2)),
    fromZ: Math.min(...boxes.map(({ z, depth }) => z - depth / 2)),
    toZ: Math.max(...boxes.map(({ z, depth }) => z + depth / 2)),
  };
}

/** What is left of a piece of ground around the holes, in up to four pieces for each. */
export function withoutHoles(ground: Bounds): Bounds[] {
  let pieces = [ground];
  for (const hole of HOLES) {
    pieces = pieces.flatMap((piece) => {
      const { fromX, toX, fromZ, toZ } = piece;
      const apart =
        hole.fromX >= toX || hole.toX <= fromX || hole.fromZ >= toZ || hole.toZ <= fromZ;
      if (apart) return [piece];
      const [west, east] = [Math.max(fromX, hole.fromX), Math.min(toX, hole.toX)];
      const [south, north] = [Math.max(fromZ, hole.fromZ), Math.min(toZ, hole.toZ)];
      return [
        { fromX, toX: west, fromZ, toZ },
        { fromX: east, toX, fromZ, toZ },
        { fromX: west, toX: east, fromZ, toZ: south },
        { fromX: west, toX: east, fromZ: north, toZ },
      ].filter((left) => left.toX - left.fromX > 1e-6 && left.toZ - left.fromZ > 1e-6);
    });
  }
  return pieces;
}

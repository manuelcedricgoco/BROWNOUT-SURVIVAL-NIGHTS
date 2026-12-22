import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  distanceToStructure,
  PLAZA_LAMPS,
  SAFEHOUSE,
  STREET_LAMPS,
  STRUCTURES,
  WORLD_HALF_SIZE,
  type Point,
  type StructureKind,
} from '@brownout/shared';
import { MeshSketch } from './MeshSketch';
import { createPaintedMaterial } from './materials';
import { PAINTERS, paintPalm } from './structures';

/** The town is cut into square districts, so the camera can skip the ones behind it. */
const DISTRICT_SIZE = 40;
const POLE_HEIGHT = 5;

export interface Town {
  /** Everything that never moves. */
  readonly districts: readonly Mesh[];
  /** Shrubs and grass, one mesh per district, so they can be left out far away. */
  readonly undergrowth: readonly Mesh[];
  /** Windows and bulbs. Its glow follows the town's power. */
  readonly glow: StandardMaterial;
}

interface District {
  readonly sketch: MeshSketch;
  readonly glow: MeshSketch;
  readonly plants: MeshSketch;
}

interface Road {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

/** Roads run where no structure stands. */
const ROADS: readonly Road[] = [
  { x: 9.5, z: -40, width: 5, depth: 40 },
  { x: 9.5, z: -14, width: 5, depth: 14 },
  { x: 30, z: -2, width: 60, depth: 5 },
  { x: -30, z: -5, width: 60, depth: 5 },
  { x: 13, z: 40, width: 5, depth: 44 },
  { x: -11, z: -33, width: 4, depth: 54 },
];
const PLAZA: Road = { x: 0, z: 4, width: 26, depth: 26 };

/** Muddy paddies between the houses and the edge of town. */
const PADDIES: readonly Road[] = [
  { x: -50, z: -30, width: 16, depth: 9 },
  { x: 25, z: -52, width: 34, depth: 12 },
  { x: 53, z: 18, width: 10, depth: 14 },
  { x: 42, z: 52, width: 30, depth: 10 },
  { x: -40, z: 53, width: 30, depth: 8 },
  { x: -10, z: -56, width: 14, depth: 7 },
];

/** Builds the static town from the same structure list the server collides against. */
export function buildTown(scene: Scene): Town {
  const painted = createPaintedMaterial(scene, 'town');
  const glow = createPaintedMaterial(scene, 'town-glow');
  const districts = new Map<string, District>();
  const districtAt = ({ x, z }: Point): District => {
    const key = `${Math.floor(x / DISTRICT_SIZE + 0.5)},${Math.floor(z / DISTRICT_SIZE + 0.5)}`;
    let district = districts.get(key);
    if (!district) {
      district = { sketch: new MeshSketch(), glow: new MeshSketch(), plants: new MeshSketch() };
      districts.set(key, district);
    }
    return district;
  };

  const counts = new Map<StructureKind, number>();
  for (const structure of STRUCTURES) {
    const index = counts.get(structure.kind) ?? 0;
    counts.set(structure.kind, index + 1);
    const district = districtAt(structure);
    PAINTERS[structure.kind](district.sketch, district.glow, structure, index);
  }
  paintSafehouse(districtAt(SAFEHOUSE).sketch);
  paintLamps(districtAt);
  paintUndergrowth(districtAt);

  const meshes: Mesh[] = [];
  const undergrowth: Mesh[] = [];
  for (const [key, district] of districts) {
    meshes.push(district.sketch.build(`district-${key}`, scene, painted));
    if (!district.glow.isEmpty) freeze(district.glow.build(`glow-${key}`, scene, glow));
    if (!district.plants.isEmpty) {
      undergrowth.push(district.plants.build(`plants-${key}`, scene, painted));
    }
  }
  const ground = new MeshSketch();
  paintGround(ground);
  meshes.push(ground.build('ground', scene, painted));
  const skyline = new MeshSketch();
  paintSkyline(skyline);
  meshes.push(skyline.build('skyline', scene, painted));
  for (const mesh of [...meshes, ...undergrowth]) {
    mesh.receiveShadows = true;
    freeze(mesh);
  }
  return { districts: meshes, undergrowth, glow };
}

/** The walls come from STRUCTURES. This adds what cannot be walked into. */
function paintSafehouse(sketch: MeshSketch): void {
  const { x, z, width, depth, height } = SAFEHOUSE;
  sketch.box('#6a6458', width, 0.06, depth, { x, y: 0.05, z });
  sketch.box('#4a4c48', width + 0.6, 0.2, depth + 0.6, { x, y: height + 0.1, z });
  sketch.roof(
    '#355a4e',
    { width: width + 1.4, depth: depth + 1.4, height: 1.8, hip: 1.5 },
    { x, y: height + 0.2, z },
  );
  sketch.box('#d8d2bd', 5, 0.7, 0.12, { x, y: height - 0.25, z: z + depth / 2 + 0.28 });
  // Lintels above the three openings.
  sketch.box('#8d9189', 2.4, height - 2.2, 0.4, { x: 0, y: (height + 2.2) / 2, z: -12 });
  sketch.box('#8d9189', 2.4, height - 2.2, 0.4, { x: 3.5, y: (height + 2.2) / 2, z: -22 });
  sketch.box('#8d9189', 0.4, 0.5, 2.4, { x: -6, y: height - 0.25, z: -17 });
}

function paintLamps(districtAt: (point: Point) => District): void {
  for (const { x, z } of [...PLAZA_LAMPS, ...STREET_LAMPS]) {
    const { sketch, glow } = districtAt({ x, z });
    const inward = x > 0 ? -1 : 1;
    sketch.cylinder(
      '#55585a',
      { height: POLE_HEIGHT + 1.6, bottom: 0.2, top: 0.13 },
      { x, y: (POLE_HEIGHT + 1.6) / 2, z },
    );
    sketch.box('#55585a', 1.1, 0.08, 0.08, { x: x + inward * 0.5, y: POLE_HEIGHT + 0.1, z });
    sketch.box('#4b4030', 0.1, 0.1, 1.8, { x, y: POLE_HEIGHT + 1.3, z });
    glow.blob('#ffd9a0', 0.42, 0.3, { x: x + inward, y: POLE_HEIGHT, z });
  }
}

/** Shrubs and tall grass without collision, so they stay low and clear of paths. */
function paintUndergrowth(districtAt: (point: Point) => District): void {
  const greens = ['#33471f', '#2b3d1e', '#3e4f24', '#46502a'];
  for (let index = 0; index < 420; index += 1) {
    const x = (fraction(index * 0.754877) - 0.5) * (WORLD_HALF_SIZE * 2 - 3);
    const z = (fraction(index * 0.569841) - 0.5) * (WORLD_HALF_SIZE * 2 - 3);
    const point = { x, z };
    if ([...ROADS, PLAZA].some((road) => isInside(point, road, 0.6))) continue;
    if (isInside(point, { ...SAFEHOUSE }, 1)) continue;
    if (STRUCTURES.some((structure) => distanceToStructure(point, structure) < 0.4)) continue;
    const { plants: sketch } = districtAt(point);
    const size = 0.5 + fraction(index * 0.37) * 0.7;
    const color = greens[index % greens.length] ?? '#33471f';
    if (index % 3 === 0) {
      sketch.blob(color, size * 1.5, size, { x, y: size * 0.3, z });
    } else {
      for (let blade = 0; blade < 3; blade += 1) {
        const angle = index + blade * 1.05;
        sketch.box(color, size, size * 0.8, 0.03, { x, y: size * 0.35, z, rotateY: angle });
      }
    }
  }
}

function paintGround(sketch: MeshSketch): void {
  // Wider than the playable area so the edge is hidden by fog and trees. Tiles instead of one huge
  // box keep lighting accurate and vary the colour a little.
  const reach = WORLD_HALF_SIZE + 40;
  const tile = 10;
  const greens = ['#3c4a2c', '#39472a', '#404d2e', '#3a4629'];
  for (let x = -reach; x < reach; x += tile) {
    for (let z = -reach; z < reach; z += tile) {
      const shade = Math.floor(fraction(x * 0.137 + z * 0.271) * greens.length);
      sketch.box(greens[shade] ?? '#3c4a2c', tile, 1, tile, {
        x: x + tile / 2,
        y: -0.5,
        z: z + tile / 2,
      });
    }
  }
  // Slightly different heights stop overlapping surfaces from flickering.
  ROADS.forEach(({ x, z, width, depth }, index) => {
    const y = 0.012 + index * 0.004;
    sketch.box('#4a4740', width, 0.02, depth, { x, y, z });
  });
  sketch.box('#5b574c', PLAZA.width, 0.02, PLAZA.depth, { x: PLAZA.x, y: 0.045, z: PLAZA.z });
  for (const { x, z, width, depth } of PADDIES) {
    sketch.box('#3a3524', width, 0.04, depth, { x, y: 0.02, z });
    for (let row = 0; row < depth / 1.2 - 1; row += 1) {
      sketch.box('#55632c', width - 0.8, 0.22, 0.25, {
        x,
        y: 0.12,
        z: z - depth / 2 + 0.9 + row * 1.2,
      });
    }
  }
}

/** Coconut palms outside the playable area. They have no collision, so none may stand inside it. */
function paintSkyline(sketch: MeshSketch): void {
  const count = 90;
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    // A fixed pattern instead of random numbers, so every player sees the same skyline.
    const variation = Math.abs(Math.sin(index * 12.9898));
    const distance = WORLD_HALF_SIZE + 3 + variation * 9;
    // Projects the circle onto the square edge of the world.
    const edge = distance / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
    paintPalm(sketch, Math.cos(angle) * edge, Math.sin(angle) * edge, 7 + variation * 4, index);
  }
}

function isInside(point: Point, road: Road, margin: number): boolean {
  return (
    Math.abs(point.x - road.x) < road.width / 2 + margin &&
    Math.abs(point.z - road.z) < road.depth / 2 + margin
  );
}

function fraction(value: number): number {
  return value - Math.floor(value);
}

function freeze(mesh: Mesh): void {
  mesh.freezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = true;
}

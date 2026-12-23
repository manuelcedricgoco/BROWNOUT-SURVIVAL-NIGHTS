import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import {
  BUNKER,
  distanceToStructure,
  placeAt,
  PLAZA,
  PLAZA_LAMPS,
  ROADS,
  PLACES,
  SAFEHOUSE,
  STREET_LAMPS,
  STRUCTURES,
  TOWN,
  WATER_SOURCES,
  WORLD_HALF_SIZE,
  type Point,
  type Rectangle,
  type StructureKind,
} from '@brownout/shared';
import { MeshSketch } from './MeshSketch';
import {
  paintBuildings,
  paintBunkerFloor,
  paintEmergencyLamps,
  paintFloors,
  withoutHoles,
} from './interiors';
import grimeUrl from '../assets/textures/grime.webp?url';
import soilUrl from '../assets/textures/soil.webp?url';
import type { ModelLibrary } from '../models/ModelLibrary';
import { addDetail, createPaintedMaterial } from './materials';
import { standModels, TOWN_MODELS } from './townModels';
import { PAINTERS, paintPalm } from './structures';

/** The town is cut into square districts, so the camera can skip the ones behind it. */
const DISTRICT_SIZE = 40;
/** The ground has few details, so larger pieces of it save draw calls. */
const GROUND_SIZE = 80;
/** Grass goes on this far beyond the edge, where fog and palms hide the end of it. */
const GROUND_REACH = WORLD_HALF_SIZE + 40;
const POLE_HEIGHT = 5;
/** Metres that one repeat of the pictures covers. */
const GRIME_TILE = 5;
const SOIL_TILE = 4;

export interface Town {
  /** Everything that never moves. */
  readonly districts: readonly Mesh[];
  /** Shrubs and grass, one mesh per district, so they can be left out far away. */
  readonly undergrowth: readonly Mesh[];
  /** Windows and bulbs. Its glow follows the town's power. */
  readonly glow: StandardMaterial;
  /** The rooms under the earth, for the red light that only they get. */
  readonly bunker: readonly Mesh[];
  /** Hides what is further away than this, and undergrowth earlier. In metres. */
  show(from: Point, distance: number, undergrowthDistance: number): void;
}

/** The rooms underground are one mesh of their own. */
const BUNKER_KEY = 'bunker';

interface District {
  /** Buildings that have a model, drawn simply until it is here. */
  readonly standIns: MeshSketch;
  readonly standInGlow: MeshSketch;
  readonly sketch: MeshSketch;
  readonly glow: MeshSketch;
  readonly plants: MeshSketch;
}

/** Muddy paddies between the houses, clear of roads and walls. */
const PADDIES: readonly Rectangle[] = [
  { x: -51, z: -31.5, width: 16, depth: 9 },
  { x: 27.5, z: -52, width: 29, depth: 12 },
  { x: 53, z: 18, width: 10, depth: 14 },
  { x: 36, z: 49, width: 28, depth: 8 },
  { x: -40, z: 53, width: 30, depth: 8 },
  { x: -4.5, z: -56, width: 7, depth: 7 },
  { x: -104, z: -46, width: 26, depth: 14 },
  { x: -102, z: 36, width: 26, depth: 14 },
  { x: -66, z: 30, width: 26, depth: 14 },
  { x: -60, z: -108, width: 26, depth: 14 },
  { x: -42, z: -64, width: 26, depth: 14 },
  { x: -36, z: 104, width: 26, depth: 14 },
  { x: -26, z: -88, width: 26, depth: 14 },
  { x: -24, z: 80, width: 26, depth: 14 },
  { x: 36, z: -108, width: 26, depth: 14 },
  { x: 62, z: -52, width: 26, depth: 14 },
  { x: 102, z: 46, width: 26, depth: 14 },
  { x: 46, z: 92, width: 14, depth: 26 },
  { x: -104, z: -2, width: 20, depth: 12 },
  { x: -72, z: 54, width: 20, depth: 12 },
  { x: 66, z: -18, width: 20, depth: 12 },
  { x: 98, z: -60, width: 20, depth: 12 },
  { x: 104, z: 16, width: 20, depth: 12 },
  { x: 40, z: -86, width: 12, depth: 18 },
];

/** Builds the static town from the same structure list the server collides against. */
export function buildTown(
  scene: Scene,
  models?: ModelLibrary,
  /** Told about every mesh that joins the town later, and the places where it stands. */
  onModel: (source: Mesh, places: readonly AbstractMesh[]) => void = () => undefined,
): Town {
  const painted = createPaintedMaterial(scene, 'town');
  const ground = createPaintedMaterial(scene, 'ground');
  if (models) {
    addDetail(painted, grimeUrl, 1.3);
    addDetail(ground, soilUrl, 1.6);
  }
  const glow = createPaintedMaterial(scene, 'town-glow');
  const districts = new Map<string, District>();
  const district = (key: string): District => {
    let found = districts.get(key);
    if (!found) {
      found = {
        sketch: new MeshSketch(),
        glow: new MeshSketch(),
        plants: new MeshSketch(),
        standIns: new MeshSketch(),
        standInGlow: new MeshSketch(),
      };
      districts.set(key, found);
    }
    return found;
  };
  const districtAt = (point: Point): District => district(squareOf(point, DISTRICT_SIZE));

  const counts = new Map<StructureKind, number>();
  for (const structure of STRUCTURES) {
    const index = counts.get(structure.kind) ?? 0;
    counts.set(structure.kind, index + 1);
    const below = structure.base === BUNKER.floor;
    const place = below ? district(BUNKER_KEY) : districtAt(structure);
    const modelled = structure.kind in TOWN_MODELS;
    PAINTERS[structure.kind](
      modelled ? place.standIns : place.sketch,
      modelled ? place.standInGlow : place.glow,
      structure,
      index,
    );
  }
  paintSafehouse(districtAt(SAFEHOUSE).sketch);
  paintBuildings((point) => districtAt(point).sketch, STRUCTURES);
  paintLamps(districtAt);
  paintUndergrowth(districtAt);
  paintSkyline((point) => districtAt(point).sketch);

  const meshes: Mesh[] = [];
  const undergrowth: Mesh[] = [];
  const lights: Mesh[] = [];
  const standIns: Mesh[] = [];
  for (const [key, { sketch, glow: lit, plants, ...simple }] of districts) {
    if (!sketch.isEmpty) meshes.push(sketch.build(`district-${key}`, scene, painted, GRIME_TILE));
    if (!simple.standIns.isEmpty) {
      const mesh = simple.standIns.build(`district-stand-in-${key}`, scene, painted, GRIME_TILE);
      standIns.push(mesh);
      meshes.push(mesh);
    }
    if (!simple.standInGlow.isEmpty) {
      const mesh = simple.standInGlow.build(`glow-stand-in-${key}`, scene, glow);
      standIns.push(mesh);
      lights.push(mesh);
    }
    if (!lit.isEmpty) lights.push(lit.build(`glow-${key}`, scene, glow));
    if (!plants.isEmpty)
      undergrowth.push(plants.build(`plants-${key}`, scene, painted, GRIME_TILE));
  }
  for (const [key, sketch] of paintGround()) {
    meshes.push(sketch.build(`ground-${key}`, scene, ground, SOIL_TILE));
  }
  const bunker = meshes.filter(({ name }) => name.endsWith(BUNKER_KEY));
  // These never lose power, and glow in any light.
  const emergency = createPaintedMaterial(scene, 'emergency');
  emergency.emissiveColor = Color3.White();
  const lamps = new MeshSketch();
  paintEmergencyLamps(lamps);
  lights.push(lamps.build('emergency', scene, emergency));

  for (const mesh of [...meshes, ...undergrowth]) mesh.receiveShadows = true;
  const kept = (mesh: AbstractMesh) => {
    freeze(mesh);
    const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
    const isPlant = undergrowth.some((plants) => plants === mesh);
    return { mesh, from: minimumWorld, to: maximumWorld, isPlant };
  };
  let everything = [...meshes, ...lights, ...undergrowth].map(kept);
  if (models) {
    void standModels(models, glow, onModel).then((standing) => {
      // Without the models the simple shapes stay.
      if (!standing) return;
      everything = everything.filter(({ mesh }) => !standIns.some((simple) => simple === mesh));
      for (const mesh of standIns) mesh.dispose();
      everything.push(...standing.map(kept));
    });
  }
  return {
    districts: meshes,
    undergrowth,
    glow,
    bunker,
    show({ x, z }, distance, undergrowthDistance) {
      for (const { mesh, from, to, isPlant } of everything) {
        const dx = Math.max(from.x - x, 0, x - to.x);
        const dz = Math.max(from.z - z, 0, z - to.z);
        const limit = isPlant ? Math.min(distance, undergrowthDistance) : distance;
        mesh.setEnabled(limit > 0 && dx * dx + dz * dz <= limit * limit);
      }
    },
  };
}

function squareOf({ x, z }: Point, size: number): string {
  return `${Math.floor(x / size + 0.5)},${Math.floor(z / size + 0.5)}`;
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
  for (let index = 0; index < 1500; index += 1) {
    const x = (fraction(index * 0.754877) - 0.5) * (WORLD_HALF_SIZE * 2 - 3);
    const z = (fraction(index * 0.569841) - 0.5) * (WORLD_HALF_SIZE * 2 - 3);
    const point = { x, z };
    if ([...ROADS, PLAZA].some((road) => isInside(point, road, 0.6))) continue;
    if (isInside(point, SAFEHOUSE, 1) || placeAt(point)) continue;
    if (TOWN.at(x, z).some((structure) => distanceToStructure(point, structure) < 0.4)) continue;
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

/** Grass, roads, fields and floors, cut into large squares. */
function paintGround(): Map<string, MeshSketch> {
  const pieces = new Map<string, MeshSketch>();
  const named = (key: string): MeshSketch => {
    const sketch = pieces.get(key) ?? new MeshSketch();
    pieces.set(key, sketch);
    return sketch;
  };
  const sketchAt = (point: Point): MeshSketch => named(squareOf(point, GROUND_SIZE));

  // Tiles instead of one huge box keep lighting accurate and vary the colour a little.
  const tile = 10;
  const greens = ['#3c4a2c', '#39472a', '#404d2e', '#3a4629'];
  for (let x = -GROUND_REACH; x < GROUND_REACH; x += tile) {
    for (let z = -GROUND_REACH; z < GROUND_REACH; z += tile) {
      const shade = Math.floor(fraction(x * 0.137 + z * 0.271) * greens.length);
      const sketch = sketchAt({ x: x + tile / 2, z: z + tile / 2 });
      for (const piece of withoutHoles({ fromX: x, toX: x + tile, fromZ: z, toZ: z + tile })) {
        const { fromX, toX, fromZ, toZ } = piece;
        sketch.box(greens[shade] ?? '#3c4a2c', toX - fromX, 0.4, toZ - fromZ, {
          x: (fromX + toX) / 2,
          y: -0.2,
          z: (fromZ + toZ) / 2,
        });
      }
    }
  }
  paintBunkerFloor(named(BUNKER_KEY));
  paintFloors(sketchAt);
  const { x: baseX, z: baseZ, width: baseWidth, depth: baseDepth } = PLACES.base;
  sketchAt(PLACES.base).box('#575140', baseWidth, 0.02, baseDepth, {
    x: baseX,
    y: 0.012,
    z: baseZ,
  });
  for (const { kind, x, z, width, depth } of WATER_SOURCES) {
    // The muddy shore of the lake.
    if (kind !== 'water') continue;
    sketchAt({ x, z }).box('#3a3524', width + 3, 0.02, depth + 3, { x, y: 0.01, z });
  }
  paintRoads(sketchAt);
  return pieces;
}

function paintRoads(sketchAt: (point: Point) => MeshSketch): void {
  // Slightly different heights stop overlapping surfaces from flickering.
  ROADS.forEach(({ x, z, width, depth }, index) => {
    const y = 0.012 + index * 0.004;
    sketchAt({ x, z }).box('#4a4740', width, 0.02, depth, { x, y, z });
  });
  const plaza = { x: PLAZA.x, y: 0.045, z: PLAZA.z };
  sketchAt(PLAZA).box('#5b574c', PLAZA.width, 0.02, PLAZA.depth, plaza);
  for (const { x, z, width, depth } of PADDIES) {
    const sketch = sketchAt({ x, z });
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
function paintSkyline(sketchAt: (point: Point) => MeshSketch): void {
  const count = 170;
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    // A fixed pattern instead of random numbers, so every player sees the same skyline.
    const variation = Math.abs(Math.sin(index * 12.9898));
    const distance = WORLD_HALF_SIZE + 3 + variation * 9;
    // Projects the circle onto the square edge of the world.
    const edge = distance / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
    const [x, z] = [Math.cos(angle) * edge, Math.sin(angle) * edge];
    paintPalm(sketchAt({ x, z }), x, z, 7 + variation * 4, index);
  }
}

function isInside(point: Point, road: Rectangle, margin: number): boolean {
  return (
    Math.abs(point.x - road.x) < road.width / 2 + margin &&
    Math.abs(point.z - road.z) < road.depth / 2 + margin
  );
}

function fraction(value: number): number {
  return value - Math.floor(value);
}

function freeze(mesh: AbstractMesh): void {
  mesh.freezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = true;
}

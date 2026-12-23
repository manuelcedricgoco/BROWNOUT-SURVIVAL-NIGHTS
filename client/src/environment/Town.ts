import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import {
  BUNKER,
  PLAZA,
  PLAZA_LAMPS,
  ROADS,
  PLACES,
  SAFEHOUSE,
  STREET_LAMPS,
  STRUCTURES,
  WATER_SOURCES,
  WORLD_HALF_SIZE,
  type Point,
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
import type { ModelLibrary } from '../models/ModelLibrary';
import { reshape, type Kit } from '../models/kits';
import { createPaintedMaterial } from './materials';
import { build, loadTownKit, sortPieces } from './townModels';
import { fraction, PADDIES, skyline, undergrowth, type PlacedPiece } from './townPieces';
import { PAINTERS, paintPalm } from './structures';

/** The town is cut into square districts, so the camera can skip the ones behind it. */
const DISTRICT_SIZE = 40;
/** The ground has few details, so larger pieces of it save draw calls. */
const GROUND_SIZE = 80;
/** Grass goes on this far beyond the edge, where fog and palms hide the end of it. */
const GROUND_REACH = WORLD_HALF_SIZE + 40;
const POLE_HEIGHT = 5;
/** Metres that the picture of the ground covers, and one repeat of its grain. */
const GROUND_PICTURE = 320;
const GRAIN = 2;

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
  readonly sketch: MeshSketch;
  readonly glow: MeshSketch;
  readonly plants: MeshSketch;
}

/**
 * Builds the static town from the same structure list the server collides against. It is drawn with simple
 * shapes, which the models replace when they are here.
 */
export function buildTown(scene: Scene, models?: ModelLibrary): Town {
  const painted = createPaintedMaterial(scene, 'town');
  const ground = createPaintedMaterial(scene, 'ground');
  const glow = createPaintedMaterial(scene, 'town-glow');
  const districts = new Map<string, District>();
  const district = (key: string): District => {
    let found = districts.get(key);
    if (!found) {
      found = {
        sketch: new MeshSketch(),
        glow: new MeshSketch(),
        plants: new MeshSketch(),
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
    PAINTERS[structure.kind](place.sketch, place.glow, structure, index);
  }
  paintSafehouse(districtAt(SAFEHOUSE).sketch);
  paintBuildings((point) => districtAt(point).sketch, STRUCTURES);
  paintLamps(districtAt);
  paintUndergrowth(districtAt);
  paintSkyline((point) => districtAt(point).sketch);

  const meshes: Mesh[] = [];
  const plantMeshes: Mesh[] = [];
  const lights: Mesh[] = [];
  for (const [key, { sketch, glow: lit, plants }] of districts) {
    if (!sketch.isEmpty) meshes.push(sketch.build(`district-${key}`, scene, painted));
    if (!lit.isEmpty) lights.push(lit.build(`glow-${key}`, scene, glow));
    if (!plants.isEmpty) plantMeshes.push(plants.build(`plants-${key}`, scene, painted));
  }
  for (const [key, sketch] of paintGround()) {
    meshes.push(sketch.build(`ground-${key}`, scene, ground));
  }
  const bunker = meshes.filter(({ name }) => name.endsWith(BUNKER_KEY));
  // These never lose power, and glow in any light.
  const emergency = createPaintedMaterial(scene, 'emergency');
  emergency.emissiveColor = Color3.White();
  const lamps = new MeshSketch();
  paintEmergencyLamps(lamps);
  lights.push(lamps.build('emergency', scene, emergency));

  for (const mesh of [...meshes, ...plantMeshes]) mesh.receiveShadows = true;
  const kept = (mesh: AbstractMesh) => {
    freeze(mesh);
    const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
    const isPlant = plantMeshes.some((plants) => plants === mesh);
    return { mesh, from: minimumWorld, to: maximumWorld, isPlant };
  };
  const everything = [...meshes, ...lights, ...plantMeshes].map(kept);

  /** Puts the models in place of the simple shapes, one district after another so the game does not stop. */
  const rebuild = async ({ kit, picture, grain }: Finery): Promise<void> => {
    models?.cover(painted);
    models?.cover(glow);
    const change = (name: string, data: VertexData | null, material: StandardMaterial): void => {
      if (!data || scene.isDisposed) return;
      let mesh = [...meshes, ...lights, ...plantMeshes].find((known) => known.name === name);
      if (!mesh) {
        // A lamp where nothing shone before.
        mesh = new Mesh(name, scene);
        mesh.isPickable = false;
        everything.push(kept(mesh));
      }
      mesh.material = material;
      mesh.unfreezeWorldMatrix();
      mesh.doNotSyncBoundingInfo = false;
      reshape(mesh, data);
      const at = everything.findIndex((known) => known.mesh === mesh);
      everything[at] = kept(mesh);
    };
    const inside = ({ layer, ...at }: PlacedPiece): string =>
      layer === 'bunker' ? BUNKER_KEY : squareOf(at, DISTRICT_SIZE);
    for (const [key, pieces] of sortPieces(inside)) {
      const [layer = '', square = ''] = key.split(' ');
      const { solid, powered } = build(kit, pieces);
      change(`${layer === 'plants' ? 'plants' : 'district'}-${square}`, solid, painted);
      change(`glow-${square}`, powered, glow);
      await pause();
      if (scene.isDisposed) return;
    }
    ground.diffuseTexture = picture;
    grain.uScale = grain.vScale = GROUND_PICTURE / GRAIN;
    ground.ambientTexture = grain;
    for (const mesh of meshes) {
      const [, square] = /^ground-(-?\d+,-?\d+)$/.exec(mesh.name) ?? [];
      if (square) change(mesh.name, flatGround(square), ground);
      // Its floor has come with the other models.
      else if (mesh.name === `ground-${BUNKER_KEY}`) mesh.isVisible = false;
    }
  };
  if (models) {
    void Promise.all([
      loadTownKit(models),
      models.picture('ground'),
      models.picture('ground-grain'),
    ]).then(async ([kit, picture, grain]) => {
      if (kit && picture && grain && !scene.isDisposed) await rebuild({ kit, picture, grain });
    });
  }
  return {
    districts: meshes,
    undergrowth: plantMeshes,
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

interface Finery {
  readonly kit: Kit;
  readonly picture: Texture;
  readonly grain: Texture;
}

/** Lets the game draw a frame. */
function pause(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}

/** One square of the ground without its holes, to lay the picture of the whole town on. */
function flatGround(square: string): VertexData {
  const [column = 0, row = 0] = square.split(',').map(Number);
  const [positions, normals, uvs, indices]: number[][] = [[], [], [], []];
  const [fromX, fromZ] = [(column - 0.5) * GROUND_SIZE, (row - 0.5) * GROUND_SIZE];
  const all = {
    fromX: Math.max(fromX, -GROUND_REACH),
    toX: Math.min(fromX + GROUND_SIZE, GROUND_REACH),
    fromZ: Math.max(fromZ, -GROUND_REACH),
    toZ: Math.min(fromZ + GROUND_SIZE, GROUND_REACH),
  };
  for (const piece of withoutHoles(all)) {
    const first = (positions?.length ?? 0) / 3;
    for (const [x, z] of [
      [piece.fromX, piece.fromZ],
      [piece.fromX, piece.toZ],
      [piece.toX, piece.toZ],
      [piece.toX, piece.fromZ],
    ] as const) {
      positions?.push(x, 0, z);
      normals?.push(0, 1, 0);
      // The picture has north at its top, where its rows begin.
      uvs?.push(x / GROUND_PICTURE + 0.5, 0.5 - z / GROUND_PICTURE);
    }
    indices?.push(first, first + 2, first + 1, first, first + 3, first + 2);
  }
  const data = new VertexData();
  Object.assign(data, { positions, normals, uvs, indices });
  return data;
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
  for (const { x, z, size, index } of undergrowth()) {
    const { plants: sketch } = districtAt({ x, z });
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
  for (const { x, z, height, index } of skyline()) {
    paintPalm(sketchAt({ x, z }), x, z, height, index);
  }
}

function freeze(mesh: AbstractMesh): void {
  mesh.freezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = true;
}

import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { BUNKER, SALVAGE, type Heart, type Point, type ReadableMap } from '@brownout/shared';
import { reshape, type Kit } from '../models/kits';
import type { ModelLibrary } from '../models/ModelLibrary';
import { Districts } from './Districts';
import { FallingTrees } from './FallingTrees';
import { GroundTiles } from './GroundTiles';
import {
  paintBuildings,
  paintBunkerFloor,
  paintEmergencyLamps,
  paintPlans,
  paintRuin,
  paintSlopes,
} from './interiors';
import { createPaintedMaterial } from './materials';
import { MeshSketch } from './MeshSketch';
import { PAINTERS } from './structures';
import { build, loadTownKit } from './townModels';
import {
  DISTRICT_SIZE,
  districts,
  districtsOf,
  piecesIn,
  roofOver,
  treeOf,
  treePiece,
  undergrowth,
  type Content,
  type Lamp,
} from './townPieces';

const POLE_HEIGHT = 5;
/** Part of the names of meshes underground, for the red light that only they get. */
export const BUNKER_NAME = 'bunker';

export interface Town {
  /** Windows and bulbs. Its glow follows the town's power. */
  readonly glow: StandardMaterial;
  /** Everything that is drawn at the moment. It changes as the player moves. */
  meshes(): Iterable<AbstractMesh>;
  /** Builds what comes near, a little on every frame, and hides what is further away than this, in metres. */
  show(from: Point, distance: number, undergrowthDistance: number): void;
  /** Draws what is left of roofs without health, trees that were felled and heaps that were taken apart. */
  follow(state: Changing, deltaSeconds?: number): void;
}

type Every<Value> = Pick<ReadableMap<Value>, 'forEach'>;
/** What of the room state changes how the town looks. */
export interface Changing {
  readonly roofs: Every<number>;
  readonly felled: Every<number>;
  readonly stripped: Every<unknown>;
}

/**
 * The island, built around the player from the same structure list the server collides against. It is drawn with simple
 * shapes until the models are here. `onBuilt` hears of every new mesh.
 */
export function buildTown(
  scene: Scene,
  models?: ModelLibrary,
  onBuilt: (mesh: AbstractMesh) => void = () => undefined,
): Town {
  const painted = createPaintedMaterial(scene, 'town');
  const glow = createPaintedMaterial(scene, 'town-glow');
  // These never lose power, and glow in any light.
  const emergency = createPaintedMaterial(scene, 'emergency');
  emergency.emissiveColor = Color3.White();
  let kit: Kit | null = null;
  const gone = new Set<string>();
  const falling = new FallingTrees();
  /** What was gone before anyone looked does not fall now. */
  let isFirstLook = true;

  const keep = (mesh: Mesh, shaded = true): Mesh => {
    mesh.isPickable = false;
    mesh.receiveShadows = shaded;
    mesh.freezeWorldMatrix();
    mesh.doNotSyncBoundingInfo = true;
    onBuilt(mesh);
    return mesh;
  };
  const shaped = (name: string, data: VertexData | null, material: StandardMaterial): Mesh[] => {
    if (!data) return [];
    const mesh = new Mesh(name, scene);
    mesh.material = material;
    reshape(mesh, data);
    return [keep(mesh, material !== glow)];
  };
  const sketched = (name: string, sketch: MeshSketch, material: StandardMaterial): Mesh[] =>
    sketch.isEmpty ? [] : [keep(sketch.build(name, scene, material), material !== glow)];
  const drop = (meshes: readonly AbstractMesh[]): void => {
    for (const mesh of meshes) mesh.dispose();
  };

  /** A tree that is no longer part of its district. */
  const treeAlone = (id: string): Mesh | null => {
    const tree = treeOf(id);
    if (!tree) return null;
    const { x, z } = tree.box;
    let meshes: Mesh[];
    if (kit) {
      const piece = { ...treePiece(tree), x: 0, z: 0 };
      meshes = shaped('district-falling', build(kit, [piece]).solid, painted);
    } else {
      const sketch = new MeshSketch();
      PAINTERS.tree(sketch, sketch, { ...tree.box, x: 0, z: 0 }, tree.index);
      meshes = sketched('district-falling', sketch, painted);
    }
    const [mesh] = meshes;
    if (!mesh) return null;
    mesh.position.set(x, 0, z);
    mesh.alwaysSelectAsActiveMesh = true;
    return mesh;
  };

  const buildings = new Districts({
    size: DISTRICT_SIZE,
    drop,
    *build(key) {
      const content = districts().get(key);
      if (!content) return [];
      const meshes: Mesh[] = [];
      if (kit) {
        const pieces = [...piecesIn(key, 'buildings', gone)];
        for (const layer of ['town', BUNKER_NAME] as const) {
          const here = pieces.filter((piece) => piece.layer === layer);
          if (here.length === 0) continue;
          yield;
          const { solid, powered } = build(kit, here);
          yield;
          const name = layer === 'town' ? key : BUNKER_NAME;
          meshes.push(...shaped(`district-${name}`, solid, painted));
          meshes.push(...shaped(`glow-${name}`, powered, glow));
        }
      } else {
        const [sketch, lit, bunker] = [new MeshSketch(), new MeshSketch(), new MeshSketch()];
        paintDistrict(content, { sketch, glow: lit, bunker }, gone);
        yield;
        meshes.push(...sketched(`district-${key}`, sketch, painted));
        meshes.push(...sketched(`district-${BUNKER_NAME}`, bunker, painted));
        meshes.push(...sketched(`glow-${key}`, lit, glow));
      }
      if (hasBunker(content)) {
        const lamps = new MeshSketch();
        paintEmergencyLamps(lamps);
        meshes.push(...sketched('emergency', lamps, emergency));
      }
      return meshes;
    },
  });

  const plants = new Districts({
    size: DISTRICT_SIZE,
    drop,
    *build(key) {
      if (!districts().has(key)) return [];
      if (kit) {
        const pieces = [...piecesIn(key, 'plants')];
        yield;
        return shaped(`plants-${key}`, build(kit, pieces).solid, painted);
      }
      const sketch = new MeshSketch();
      paintUndergrowth(sketch, key);
      return sketched(`plants-${key}`, sketch, painted);
    },
  });

  const groundTiles = new GroundTiles(scene, keep);
  const ground = new Districts(groundTiles);

  if (models) {
    void loadTownKit(models).then((loaded) => {
      if (!loaded || scene.isDisposed) return;
      kit = loaded;
      models.cover(painted);
      models.cover(glow);
      buildings.renew();
      plants.renew();
    });
    void models.picture('ground-grain').then((grain) => {
      if (grain && !scene.isDisposed) groundTiles.setGrain(grain);
    });
  }
  return {
    glow,
    *meshes() {
      for (const part of [ground, buildings, plants]) yield* part.meshes();
    },
    follow({ roofs, felled, stripped }, deltaSeconds = 0) {
      const now = new Set<string>();
      roofs.forEach((health, id) => void (health <= 0 && now.add(id)));
      felled.forEach((turn, id) => {
        now.add(id);
        if (isFirstLook || gone.has(id)) return;
        const tree = treeAlone(id);
        if (tree) falling.add(tree, turn);
      });
      // Wrecks look the same as before.
      stripped.forEach((_, id) => void (SALVAGE.get(id)?.kind === 'heap' && now.add(id)));
      isFirstLook = false;
      for (const id of [...now, ...gone]) {
        if (now.has(id) === gone.has(id)) continue;
        if (now.has(id)) gone.add(id);
        else gone.delete(id);
        for (const key of districtsOf(id)) buildings.renewOne(key);
      }
      falling.update(deltaSeconds);
    },
    show(from, distance, undergrowthDistance) {
      let left = Math.max(ground.budget(from, distance), buildings.budget(from, distance));
      left = ground.update(from, distance, left);
      left = buildings.update(from, distance, left);
      plants.update(from, Math.min(distance, undergrowthDistance), left);
    },
  };
}

function hasBunker({ structures }: Content): boolean {
  return structures.some(({ box }) => box.kind === 'earth' && !box.walkOver);
}

/** Everything of a district but its plants, in simple shapes. */
function paintDistrict(
  content: Content,
  { sketch, glow, bunker }: Readonly<Record<'sketch' | 'glow' | 'bunker', MeshSketch>>,
  gone: ReadonlySet<string>,
): void {
  for (const { box, index } of content.structures) {
    const isFelled = box.tree !== undefined && gone.has(box.tree);
    PAINTERS[isFelled ? 'stump' : box.kind](
      box.base === BUNKER.floor ? bunker : sketch,
      glow,
      box,
      index,
    );
  }
  paintBuildings(sketch, content, gone);
  paintPlans(sketch, content.plans, gone);
  if (hasBunker(content)) paintBunkerFloor(bunker);
  for (const { safehouse } of content.hearts) paintSafehouse(sketch, safehouse, gone);
  for (const lamp of content.lamps) paintLamp(sketch, glow, lamp);
  for (const { x, z, boards } of content.signs) {
    sketch.box('#6b5a48', 0.16, 2.8, 0.16, { x, y: 1.4, z });
    sketch.box('#4d6b4a', 0.9, 0.4 * boards.length, 0.9, { x, y: 2.7 - 0.2 * boards.length, z });
  }
}

/** The walls are structures. This adds what cannot be walked into. */
function paintSafehouse(
  sketch: MeshSketch,
  safehouse: Heart['safehouse'],
  fallen: ReadonlySet<string>,
): void {
  const { x, z, width, depth, height } = safehouse;
  sketch.box('#6a6458', width, 0.06, depth, { x, y: 0.05, z });
  const roof = roofOver(safehouse);
  if (roof && fallen.has(roof.id)) paintRuin(sketch, safehouse, '#355a4e');
  else if (roof) paintSlopes(sketch, roof, '#355a4e');
  const front = z + depth / 2;
  sketch.box('#d8d2bd', 5, 0.7, 0.12, { x, y: height - 0.25, z: front + 0.28 });
  // Lintels above the three openings.
  const y = (height + 2.2) / 2;
  sketch.box('#8d9189', 2.4, height - 2.2, 0.4, { x, y, z: front });
  sketch.box('#8d9189', 2.4, height - 2.2, 0.4, { x: x + 3.5, y, z: z - depth / 2 });
  sketch.box('#8d9189', 0.4, 0.5, 2.4, { x: x - width / 2, y: height - 0.25, z });
}

function paintLamp(sketch: MeshSketch, glow: MeshSketch, { x, z, inward }: Lamp): void {
  sketch.cylinder(
    '#55585a',
    { height: POLE_HEIGHT + 1.6, bottom: 0.2, top: 0.13 },
    { x, y: (POLE_HEIGHT + 1.6) / 2, z },
  );
  sketch.box('#55585a', 1.1, 0.08, 0.08, { x: x + inward * 0.5, y: POLE_HEIGHT + 0.1, z });
  sketch.box('#4b4030', 0.1, 0.1, 1.8, { x, y: POLE_HEIGHT + 1.3, z });
  glow.blob('#ffd9a0', 0.42, 0.3, { x: x + inward, y: POLE_HEIGHT, z });
}

/** Shrubs and tall grass without collision, so they stay low and clear of paths. */
function paintUndergrowth(sketch: MeshSketch, key: string): void {
  const greens = ['#33471f', '#2b3d1e', '#3e4f24', '#46502a'];
  for (const { x, z, size, index } of undergrowth(key)) {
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

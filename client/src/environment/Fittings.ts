import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  BARRICADE_MAX_HEALTH,
  constructions,
  CONTAINERS,
  KNOWN_BUILDINGS,
  openingAt,
  OPENINGS,
  PLANK_HEALTH,
  SILL_HEIGHT,
  TOWARDS,
  WINDOW_TOP,
  type Built,
  type Container,
  type LadderView,
  type Opening,
  type Point,
  type ReadableMap,
  type OpeningView,
} from '@brownout/shared';
import { reshape, wholeOf, type Placing } from '../models/kits';
import type { ModelLibrary } from '../models/ModelLibrary';
import {
  BOARD_LENGTH,
  drawPane,
  FITTING_SHAPES,
  LADDER_LENGTH,
  LEAF,
  placeOfPlank,
  PLANKS,
  PLATE_HEIGHT,
  WINDOW,
  type DoorMaterial,
} from './fittingShapes';
import { createPaintedMaterial } from './materials';
import { MeshSketch } from './MeshSketch';

/** Further away nobody can tell whether a door is there. In metres. */
const DISTANCE = 75;
/** How bright the light of a keypad is, on a material that gives off very little. */
const LIGHTS = 10;
/** What is near is looked up again after so many metres. */
const STEP = 4;
/** An open leaf, in radians, and how quickly it gets there. */
const OPEN_ANGLE = 1.75;
const SWING_SPEED = 6;
/** Boards of a window hang higher than those of a door. */
const WINDOW_BOARDS = 0.45;
/** Boards, locks and keypads stand out this far from the outer face of the wall. */
const PROUD = 0.06;
/** From where one stands on a ladder to the ladder itself, and how much of it sticks out over the roof. In metres. */
const LADDER_AHEAD = 0.2;
const OVER_ROOF = 0.7;

/** The parts of the room state that this draws. */
export interface FittingState extends Built {
  readonly openings: Pick<ReadableMap<OpeningView & { readonly hung?: string }>, 'get'>;
  readonly containers: { has(id: string): boolean };
  readonly locks: Pick<ReadableMap<string>, 'get'>;
  readonly ladders: ReadableMap<LadderView>;
}

interface Placement extends Point {
  readonly y?: number;
  readonly turn: number;
  readonly stretch?: readonly [x: number, y: number];
}

interface OpeningDrawing {
  readonly opening: Opening;
  readonly meshes: InstancedMesh[];
  /** What it looked like when it was drawn. It is drawn again when that changes. */
  look: string;
  /** Leaves of the door, by where they are when closed and which way they open. */
  leaves: { readonly mesh: InstancedMesh; readonly closed: number; readonly way: number }[];
  /** 0 closed, 1 open. Null until the first look: doors do not swing when someone comes near. */
  swing: number | null;
  boards: number;
  shake: number;
}

/** Which way an opening looks from inside its building, as a turn around the vertical axis. */
export function outwards({ passage, building }: Opening): number {
  const { x, z } = KNOWN_BUILDINGS.get(building)?.area ?? passage;
  if (passage.width > passage.depth) return passage.z >= z ? 0 : Math.PI;
  return passage.x >= x ? Math.PI / 2 : -Math.PI / 2;
}

/**
 * Doors, windows, the boards over them, containers and ladders. All of them can change, so they are instances of a few models and not
 * part of the town.
 */
export class Fittings {
  private readonly templates: ReadonlyMap<string, Mesh>;
  private readonly openings = new Map<string, OpeningDrawing>();
  private readonly containers = new Map<string, { mesh: InstancedMesh; open: boolean }>();
  /** Meshes that are not needed now, by what they are made from. */
  private readonly spare = new Map<string, InstancedMesh[]>();
  private readonly ladders = new Map<string, InstancedMesh>();
  private at: Point | null = null;
  /** Of what players built, which has doors and windows too. */
  private version = 0;

  constructor(scene: Scene, models?: ModelLibrary) {
    const material = createPaintedMaterial(scene, 'fittings', '#080a0a');
    const glass = createPaintedMaterial(scene, 'glass', '#0d1416');
    glass.alpha = 0.3;
    const build = (name: string, draw: (sketch: MeshSketch) => void): Mesh => {
      const sketch = new MeshSketch();
      draw(sketch);
      const mesh = sketch.build(name, scene, name === 'pane' ? glass : material);
      mesh.isVisible = false;
      mesh.receiveShadows = true;
      return mesh;
    };
    this.templates = new Map(
      [...Object.entries(FITTING_SHAPES), ['pane', drawPane] as const].map(([name, draw]) => [
        name,
        build(name, draw),
      ]),
    );
    if (!models) return;
    models.cover(material);
    void Promise.all([models.kit('fittings'), models.kit('base')]).then((kits) => {
      if (scene.isDisposed) return;
      for (const [name, mesh] of this.templates) {
        const parts = kits.map((kit) => kit?.get(name)).find((found) => found);
        const data = parts && wholeOf(parts, LIGHTS, placeOf(name));
        if (data) reshape(mesh, data);
      }
      // Those that stand there are made again, with the size of their new shapes.
      this.clear();
      for (const meshes of this.spare.values()) for (const mesh of meshes) mesh.dispose();
      this.spare.clear();
    });
  }

  update(state: FittingState, camera: Point, visibility: number, deltaSeconds: number): void {
    const isFar = !this.at || Math.hypot(camera.x - this.at.x, camera.z - this.at.z) > STEP;
    if (isFar || state.builtVersion !== this.version) {
      this.version = state.builtVersion;
      this.at = { x: camera.x, z: camera.z };
      this.lookAround(state, this.at, Math.min(DISTANCE, visibility + STEP));
    }
    for (const drawing of this.openings.values()) this.drawOpening(drawing, state, deltaSeconds);
    this.drawLadders(state.ladders);
    for (const [id, drawing] of this.containers) {
      const open = state.containers.has(id);
      if (open === drawing.open) continue;
      this.putAway(drawing.mesh);
      const container = CONTAINERS.get(id);
      if (container) this.containers.set(id, this.stand(container, open));
    }
  }

  /** There are never more than a few on the whole island, so all of them are drawn. */
  private drawLadders(ladders: FittingState['ladders']): void {
    for (const [id, mesh] of this.ladders) {
      if (ladders.get(id)) continue;
      this.putAway(mesh);
      this.ladders.delete(id);
    }
    ladders.forEach(({ x, z, side, height }, id) => {
      if (this.ladders.has(id)) return;
      const [towardsX, towardsZ] = TOWARDS[side] ?? [0, 0];
      const mesh = this.place('ladder', {
        x: x + towardsX * LADDER_AHEAD,
        z: z + towardsZ * LADDER_AHEAD,
        turn: Math.atan2(-towardsX, -towardsZ),
        stretch: [1, (height + OVER_ROOF) / LADDER_LENGTH],
      });
      this.ladders.set(id, mesh);
    });
  }

  private lookAround(state: Built, at: Point, distance: number): void {
    const { openings: built } = constructions(state);
    const near = ({ x, z }: Point): boolean =>
      Math.abs(x - at.x) < distance && Math.abs(z - at.z) < distance;
    for (const [id, { opening, meshes }] of this.openings) {
      const isThere = built.get(id) === opening || OPENINGS.has(id);
      if (isThere && near(opening.passage)) continue;
      meshes.forEach((mesh) => this.putAway(mesh));
      this.openings.delete(id);
    }
    for (const [id, opening] of [...OPENINGS, ...built]) {
      if (this.openings.has(id) || !near(opening.passage)) continue;
      // Constructions draws those that do not open.
      if (built.has(id) && opening.kind !== 'door' && opening.kind !== 'window') continue;
      this.openings.set(id, {
        ...{ opening, meshes: [], look: '', leaves: [], swing: null, boards: 0, shake: 0 },
      });
    }
    for (const [id, { mesh }] of this.containers) {
      const container = CONTAINERS.get(id);
      if (container && near(container.box)) continue;
      this.putAway(mesh);
      this.containers.delete(id);
    }
    for (const [id, container] of CONTAINERS) {
      if (this.containers.has(id) || !near(container.box)) continue;
      this.containers.set(id, this.stand(container, false));
    }
  }

  private stand(
    { kind, box, facing }: Container,
    open: boolean,
  ): { mesh: InstancedMesh; open: boolean } {
    const at = { x: box.x, y: box.base ?? 0, z: box.z, turn: (facing * Math.PI) / 2 };
    return { mesh: this.place(open ? `${kind}-open` : kind, at), open };
  }

  private drawOpening(
    drawing: OpeningDrawing,
    { openings, locks }: FittingState,
    deltaSeconds: number,
  ): void {
    const { opening } = drawing;
    const { open, health, boards } = openingAt(openings, opening.id);
    const hung = openings.get(opening.id)?.hung ?? '';
    const lock = locks.get(opening.building) ?? '';
    const planks = Math.min(PLANKS, Math.ceil(boards / PLANK_HEALTH));
    const look = `${health > 0} ${planks} ${boards > BARRICADE_MAX_HEALTH} ${lock} ${hung}`;
    if (boards < drawing.boards) drawing.shake = 1;
    drawing.boards = boards;
    if (look !== drawing.look) {
      drawing.look = look;
      this.build(drawing, {
        whole: health > 0,
        planks,
        plate: boards > BARRICADE_MAX_HEALTH,
        ...{ lock, hung },
      });
      // The new leaves start where the old ones were.
      if (drawing.swing !== null) turnLeaves(drawing, drawing.swing);
    }
    const target = open ? 1 : 0;
    if (drawing.swing === null) {
      drawing.swing = target;
      turnLeaves(drawing, target);
    } else if (drawing.swing !== target) {
      const step = SWING_SPEED * deltaSeconds;
      drawing.swing += Math.max(-step, Math.min(step, target - drawing.swing));
      turnLeaves(drawing, drawing.swing);
    }
    if (drawing.shake > 0) {
      drawing.shake = Math.max(0, drawing.shake - deltaSeconds * 4);
      const lean = Math.sin(drawing.shake * 40) * 0.05 * drawing.shake;
      for (const mesh of drawing.meshes) {
        if (/^pla(nk|te)/.test(mesh.sourceMesh.name)) mesh.rotation.x = lean;
      }
    }
  }

  private build(
    drawing: OpeningDrawing,
    now: { whole: boolean; planks: number; plate: boolean; lock: string; hung: string },
  ): void {
    const { opening, meshes } = drawing;
    meshes.forEach((mesh) => this.putAway(mesh));
    meshes.length = 0;
    drawing.leaves = [];
    const { kind, material, passage } = opening;
    const turn = outwards(opening);
    const size = Math.max(passage.width, passage.depth);
    const outside = Math.min(passage.width, passage.depth) / 2 + PROUD;
    /** A place in front of the opening: along it, up, and out of the building. */
    const at = (along: number, y: number, out: number): Point & { y: number } => ({
      x: passage.x + along * Math.cos(turn) + out * Math.sin(turn),
      y,
      z: passage.z - along * Math.sin(turn) + out * Math.cos(turn),
    });
    const add = (name: string, place: Placement): InstancedMesh => {
      const mesh = this.place(name, place);
      meshes.push(mesh);
      return mesh;
    };

    if (kind === 'window') {
      const high = (WINDOW_TOP - SILL_HEIGHT) / WINDOW.height;
      const stretch = [size / WINDOW.width, high] as const;
      const place = { ...at(0, SILL_HEIGHT, 0), turn, stretch };
      add('windowFrame', place);
      add(now.whole ? 'pane' : 'shards', place);
    } else if (kind === 'door') {
      const stretch = [size / 2 / LEAF.width, passage.height / LEAF.height] as const;
      const name = `${now.whole ? 'leaf' : 'remains'}-${leafOf(material, now.hung)}`;
      for (const side of [-1, 1]) {
        const closed = turn + (side < 0 ? 0 : Math.PI);
        const mesh = add(name, { ...at((side * size) / 2, 0, 0), turn: closed, stretch });
        if (now.whole) drawing.leaves.push({ mesh, closed, way: -side });
      }
      if (now.whole && now.lock === 'key') add('padlock', { ...at(0, 1.15, 0.08), turn });
      if (KNOWN_BUILDINGS.get(opening.building)?.strong) {
        const keypad = now.lock === 'pin' ? 'keypad-locked' : 'keypad-open';
        add(keypad, { ...at(size / 2 + 0.35, 1.35, outside), turn });
      }
    }
    const raised = kind === 'window' ? WINDOW_BOARDS : 0;
    const stretch = [(size + 0.4) / BOARD_LENGTH, 1] as const;
    for (let plank = 0; plank < now.planks; plank += 1) {
      add(`plank-${plank}`, { ...at(0, raised, outside), turn, stretch });
    }
    if (now.plate) add('plate', { ...at(0, raised, outside + 0.17), turn, stretch });
  }

  private place(name: string, { x, y = 0, z, turn, stretch = [1, 1] }: Placement): InstancedMesh {
    const template = this.templates.get(name);
    if (!template) throw new Error(`There is no model ${name}`);
    // Only what is named like this casts a shadow. The sun shines through glass.
    const mesh =
      this.spare.get(name)?.pop() ??
      template.createInstance(name === 'pane' ? name : `fitting-${name}`);
    mesh.isPickable = false;
    mesh.position.set(x, y, z);
    mesh.rotation.set(0, turn, 0);
    mesh.scaling.set(stretch[0], stretch[1], 1);
    mesh.setEnabled(true);
    return mesh;
  }

  private putAway(mesh: InstancedMesh): void {
    mesh.setEnabled(false);
    const { name } = mesh.sourceMesh;
    const others = this.spare.get(name);
    if (others) others.push(mesh);
    else this.spare.set(name, [mesh]);
  }

  private clear(): void {
    for (const { meshes } of this.openings.values()) meshes.forEach((mesh) => this.putAway(mesh));
    for (const { mesh } of this.containers.values()) this.putAway(mesh);
    for (const mesh of this.ladders.values()) this.putAway(mesh);
    this.ladders.clear();
    this.openings.clear();
    this.containers.clear();
    this.at = null;
  }
}

/** What a door is made of, or the one that was hung in its place. */
function leafOf(material: Opening['material'], hung: string): DoorMaterial {
  if (hung !== '') return hung === 'metalDoor' ? 'steel' : 'wood';
  return material === 'bamboo' || material === 'wood' ? material : 'steel';
}

/** Boards are modelled around their own middle. */
function placeOf(name: string): Placing {
  if (name === 'plate') return { y: PLATE_HEIGHT };
  return name.startsWith('plank-') ? placeOfPlank(Number(name.slice(6))) : {};
}

function turnLeaves({ leaves }: OpeningDrawing, swing: number): void {
  for (const { mesh, closed, way } of leaves) mesh.rotation.y = closed + way * swing * OPEN_ANGLE;
}

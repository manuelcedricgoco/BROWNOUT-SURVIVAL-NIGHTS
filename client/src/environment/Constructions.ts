import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import {
  areaOfBuilt,
  openingAt,
  PART_IDS,
  placeOfBuilt,
  type OpeningView,
  type PartId,
  type PlacedPart,
  type Point,
  type ReadableMap,
} from '@brownout/shared';
import { reshape, wholeOf } from '../models/kits';
import type { ModelLibrary } from '../models/ModelLibrary';
import { createPaintedMaterial } from './materials';
import { MeshSketch } from './MeshSketch';
import { drawOutline, PART_SHAPES } from './partShapes';

const GOOD = new Color3(0.25, 0.85, 0.35);
const BAD = new Color3(0.95, 0.22, 0.15);
/** How much light the outline gives off by itself, so that it is seen at night. */
const OUTLINE_GLOW = 0.5;

export interface ConstructionState {
  readonly built: ReadableMap<string>;
  readonly builtVersion: number;
  readonly openings: Pick<ReadableMap<OpeningView>, 'get'>;
}

export interface Outline {
  readonly parts: readonly PlacedPart[];
  readonly isGood: boolean;
}

interface Drawing {
  readonly mesh: InstancedMesh;
  readonly part: PartId;
  health: number;
  shake: number;
}

/** What players built, apart from the doors and panes in it, and the outline of what one is about to build. */
export class Constructions {
  private readonly templates: ReadonlyMap<PartId, Mesh>;
  private readonly outlines: ReadonlyMap<PartId, Mesh>;
  private readonly outlineMaterial: StandardMaterial;
  private readonly drawn = new Map<string, Drawing>();
  private outline: { readonly key: string; readonly meshes: readonly InstancedMesh[] } | null =
    null;
  private version = -1;

  /** `onChange` hears of parts that appear and vanish, but not of those that stood there before. */
  constructor(
    scene: Scene,
    models?: ModelLibrary,
    private readonly onChange: (at: Point, part: PartId, isThere: boolean) => void = () =>
      undefined,
  ) {
    const material = createPaintedMaterial(scene, 'constructions', '#080a0a');
    this.outlineMaterial = createPaintedMaterial(scene, 'outline');
    this.outlineMaterial.alpha = 0.45;
    // In front of the wall that is about to be taken down.
    this.outlineMaterial.zOffset = -2;
    const build = (
      name: string,
      draw: (sketch: MeshSketch) => void,
      of: StandardMaterial,
    ): Mesh => {
      const sketch = new MeshSketch();
      draw(sketch);
      const mesh = sketch.build(name, scene, of);
      mesh.isVisible = false;
      return mesh;
    };
    this.templates = new Map(PART_IDS.map((id) => [id, build(id, PART_SHAPES[id], material)]));
    for (const mesh of this.templates.values()) mesh.receiveShadows = true;
    this.outlines = new Map(
      PART_IDS.map((id) => [
        id,
        build(`outline-${id}`, (sketch) => drawOutline(sketch, id), this.outlineMaterial),
      ]),
    );
    if (!models) return;
    models.cover(material);
    void models.kit('parts').then((kit) => {
      if (!kit || scene.isDisposed) return;
      for (const [id, mesh] of this.templates) {
        const data = wholeOf(kit.get(id) ?? []);
        if (data) reshape(mesh, data);
      }
      // They are made again with the size of their new shapes.
      for (const { mesh } of this.drawn.values()) mesh.dispose();
      this.drawn.clear();
      this.version = -1;
    });
  }

  update(state: ConstructionState, outline: Outline | null, deltaSeconds: number): void {
    if (this.version !== state.builtVersion) this.renew(state);
    for (const [id, drawing] of this.drawn) {
      const { health } = openingAt(state.openings, id);
      if (health < drawing.health) drawing.shake = 1;
      drawing.health = health;
      if (drawing.shake <= 0) continue;
      drawing.shake = Math.max(0, drawing.shake - deltaSeconds * 4);
      drawing.mesh.rotation.x = Math.sin(drawing.shake * 40) * 0.025 * drawing.shake;
    }
    this.drawOutline(outline);
  }

  private renew({ built, builtVersion }: ConstructionState): void {
    const isFirst = this.version === -1;
    this.version = builtVersion;
    for (const [id, { mesh, part }] of this.drawn) {
      if (built.get(id) === part) continue;
      mesh.dispose();
      this.drawn.delete(id);
      if (built.get(id) === undefined) this.tell(id, part, false);
    }
    built.forEach((value, id) => {
      const part = value as PartId;
      const template = this.templates.get(part);
      if (!template || this.drawn.has(id)) return;
      const mesh = template.createInstance(`fitting-${part}`);
      place(mesh, id);
      this.drawn.set(id, { mesh, part, health: 0, shake: 0 });
      if (!isFirst) this.tell(id, part, true);
    });
  }

  private tell(id: string, part: PartId, isThere: boolean): void {
    const at = placeOfBuilt(id);
    if (at) this.onChange(areaOfBuilt(at), part, isThere);
  }

  private drawOutline(outline: Outline | null): void {
    const key = outline?.parts.map(({ id, part }) => `${id} ${part}`).join() ?? '';
    if (outline) {
      const color = outline.isGood ? GOOD : BAD;
      this.outlineMaterial.diffuseColor = color;
      this.outlineMaterial.emissiveColor = color.scale(OUTLINE_GLOW);
    }
    if (key === (this.outline?.key ?? '')) return;
    for (const mesh of this.outline?.meshes ?? []) mesh.dispose();
    this.outline = outline && {
      key,
      meshes: outline.parts.flatMap(({ id, part }) => {
        const mesh = this.outlines.get(part)?.createInstance('outline');
        if (!mesh) return [];
        place(mesh, id);
        return [mesh];
      }),
    };
  }
}

function place(mesh: InstancedMesh, id: string): void {
  const at = placeOfBuilt(id);
  if (!at) return;
  const { x, z } = areaOfBuilt(at);
  mesh.isPickable = false;
  mesh.position.set(x, 0, z);
  mesh.rotation.set(0, at.axis === 'z' ? Math.PI / 2 : 0, 0);
}

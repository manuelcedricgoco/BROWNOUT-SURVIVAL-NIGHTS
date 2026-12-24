import { CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinderVertexData } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateIcoSphereVertexData } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder';
import type { Material } from '@babylonjs/core/Materials/material';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

export interface Placement {
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
  readonly rotateX?: number;
  readonly rotateY?: number;
  readonly rotateZ?: number;
}

/** How much brighter than its colour something glowing is. */
const GLOW = 9;

type Corner = readonly [number, number, number];

/**
 * Collects coloured shapes and turns them into a single mesh. Colours are stored per vertex, so a
 * whole district with dozens of colours is one draw call with one material. That matters more on
 * old phones than the number of triangles.
 */
export class MeshSketch {
  private readonly parts: VertexData[] = [];

  get isEmpty(): boolean {
    return this.parts.length === 0;
  }

  /** x, y and z are the centre. */
  box(color: string, width: number, height: number, depth: number, at: Placement = {}): this {
    return this.add(CreateBoxVertexData({ width, height, depth }), color, at);
  }

  /**
   * A box that shows in the dark. Its colours are brighter than white can be, so the little light
   * its material gives off by itself is enough. Costs no extra material or draw call.
   */
  glow(color: string, width: number, height: number, depth: number, at: Placement = {}): this {
    return this.add(CreateBoxVertexData({ width, height, depth }), color, at, GLOW);
  }

  cylinder(
    color: string,
    options: { height: number; bottom: number; top?: number; sides?: number },
    at: Placement = {},
  ): this {
    const data = CreateCylinderVertexData({
      height: options.height,
      diameterBottom: options.bottom,
      diameterTop: options.top ?? options.bottom,
      tessellation: options.sides ?? 6,
    });
    return this.add(data, color, at);
  }

  blob(color: string, width: number, height: number, at: Placement = {}): this {
    const data = CreateIcoSphereVertexData({
      radiusX: width / 2,
      radiusY: height / 2,
      radiusZ: width / 2,
      subdivisions: 1,
      flat: true,
    });
    return this.add(data, color, at);
  }

  /** A roof with a ridge along its longer side. `hip` pulls the ridge in from both ends. */
  roof(
    color: string,
    size: { width: number; depth: number; height: number; hip?: number; alongX?: boolean },
    at: Placement = {},
  ): this {
    const { height, hip = 0 } = size;
    const { alongX = size.width >= size.depth } = size;
    const half = (alongX ? size.width : size.depth) / 2;
    const side = (alongX ? size.depth : size.width) / 2;
    const ridge = half - hip;
    const point = (along: number, up: number, across: number): Corner =>
      alongX ? [along, up, across] : [across, up, along];
    const a = point(-half, 0, -side);
    const b = point(half, 0, -side);
    const c = point(half, 0, side);
    const d = point(-half, 0, side);
    const left = point(-ridge, height, 0);
    const right = point(ridge, height, 0);
    const faces: Corner[][] = [
      [a, b, right, left],
      [d, c, right, left],
      [a, d, left],
      [b, c, right],
      [a, b, c, d],
    ];
    return this.add(polygons(faces, [0, height * 0.3, 0]), color, at);
  }

  /** Adds everything another function draws, moved and scaled as a whole. */
  include(
    draw: (sketch: MeshSketch) => void,
    { x = 0, y = 0, z = 0, scale = 1 }: { x?: number; y?: number; z?: number; scale?: number } = {},
  ): this {
    const sketch = new MeshSketch();
    draw(sketch);
    const place = Matrix.Compose(
      new Vector3(scale, scale, scale),
      Quaternion.Identity(),
      new Vector3(x, y, z),
    );
    for (const part of sketch.parts) this.parts.push(part.transform(place));
    return this;
  }

  /** `tile` is how many metres one repeat of the material's picture covers, for materials with one. */
  build(name: string, scene: Scene, material: Material, tile?: number): Mesh {
    const [first, ...rest] = this.parts;
    if (!first) throw new Error(`${name} has no parts`);
    const mesh = new Mesh(name, scene);
    const data = first.merge(rest, true);
    if (tile) data.uvs = unfold(data, tile);
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.isPickable = false;
    this.parts.length = 0;
    return mesh;
  }

  private add(data: VertexData, color: string, at: Placement, brightness = 1): this {
    data.uvs = null;
    data.transform(
      Matrix.Compose(
        Vector3.One(),
        Quaternion.FromEulerAngles(at.rotateX ?? 0, at.rotateY ?? 0, at.rotateZ ?? 0),
        new Vector3(at.x ?? 0, at.y ?? 0, at.z ?? 0),
      ),
    );
    const { r, g, b } = Color3.FromHexString(color).scale(brightness);
    const count = (data.positions?.length ?? 0) / 3;
    const colors = new Float32Array(count * 4);
    for (let index = 0; index < count; index += 1) colors.set([r, g, b, 1], index * 4);
    data.colors = colors;
    this.parts.push(data);
    return this;
  }
}

/** Lays a picture flat on every face, from the side it looks to most. */
function unfold({ positions, normals }: VertexData, tile: number): Float32Array {
  const count = (positions?.length ?? 0) / 3;
  const uvs = new Float32Array(count * 2);
  for (let index = 0; index < count; index += 1) {
    const [x = 0, y = 0, z = 0] = positions?.slice(index * 3, index * 3 + 3) ?? [];
    const [nx = 0, ny = 0, nz = 0] = normals?.slice(index * 3, index * 3 + 3) ?? [];
    const flat = Math.abs(ny) > Math.abs(nx) && Math.abs(ny) > Math.abs(nz);
    const [u, v] = flat ? [x, z] : Math.abs(nx) > Math.abs(nz) ? [z, y] : [x, y];
    uvs[index * 2] = u / tile;
    uvs[index * 2 + 1] = v / tile;
  }
  return uvs;
}

/** Flat-shaded faces that all look away from `centre`. */
function polygons(faces: readonly Corner[][], centre: Corner): VertexData {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (const face of faces) {
    const [a, b, c] = face;
    if (!a || !b || !c) continue;
    const start = Vector3.FromArray(a);
    const normal = Vector3.Cross(
      Vector3.FromArray(b).subtract(start),
      Vector3.FromArray(c).subtract(start),
    ).normalize();
    const outwards = Vector3.Dot(normal, start.subtract(Vector3.FromArray(centre))) > 0;
    if (!outwards) normal.scaleInPlace(-1);
    const first = positions.length / 3;
    for (const corner of face) {
      positions.push(...corner);
      normals.push(normal.x, normal.y, normal.z);
    }
    // Babylon.js draws the side from which the corners run clockwise.
    for (let index = 2; index < face.length; index += 1) {
      if (outwards) indices.push(first, first + index, first + index - 1);
      else indices.push(first, first + index - 1, first + index);
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = indices;
  return data;
}

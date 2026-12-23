import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { openGlb, readNumbers } from './glb';

/** What one thing has of one material, as the game counts: x to the right, y up and the front at +z. */
export interface KitPart {
  readonly material: string;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly colors: Float32Array;
  readonly indices: Uint32Array;
}

/** Everything in one file, by name. */
export type Kit = ReadonlyMap<string, readonly KitPart[]>;

/**
 * Reads a file of things that do not move by themselves. The loader of Babylon.js would make a mesh of each,
 * only for them to be put together again. Normals are not in the file, because all faces are flat.
 */
export function readKit(file: ArrayBuffer): Kit {
  const opened = openGlb(file);
  const { nodes = [], meshes = [], materials = [] } = opened.json;
  const kit = new Map<string, readonly KitPart[]>();
  for (const { name, mesh } of nodes) {
    const primitives = mesh === undefined ? undefined : meshes[mesh]?.primitives;
    if (!name || !primitives) continue;
    kit.set(
      name,
      primitives.map(({ attributes, indices, material }) => {
        const read = (kind: string): Float32Array =>
          readNumbers(file, opened, attributes[kind] ?? -1);
        return flatten({
          material: materials[material ?? 0]?.name ?? '',
          positions: read('POSITION'),
          uvs: read('TEXCOORD_0'),
          colors: read('COLOR_0'),
          indices: Uint32Array.from(readNumbers(file, opened, indices)),
        });
      }),
    );
  }
  return kit;
}

/** Gives every face its normal, and corners of their own where two faces share some. */
function flatten(part: Omit<KitPart, 'normals'>): KitPart {
  const { positions, uvs, colors, indices } = part;
  const count = positions.length / 3;
  const normals = new Float32Array(positions.length);
  const taken = new Uint8Array(count);
  const extra: { readonly from: number; readonly normal: readonly number[] }[] = [];
  const turned = new Uint32Array(indices.length);
  const at = (index: number, axis: number): number =>
    // glTF counts x the other way.
    (axis === 0 ? -1 : 1) * (positions[(indices[index] ?? 0) * 3 + axis] ?? 0);
  for (let index = 0; index < indices.length; index += 3) {
    const [ax, ay, az] = [at(index, 0), at(index, 1), at(index, 2)];
    const [bx, by, bz] = [at(index + 1, 0) - ax, at(index + 1, 1) - ay, at(index + 1, 2) - az];
    const [cx, cy, cz] = [at(index + 2, 0) - ax, at(index + 2, 1) - ay, at(index + 2, 2) - az];
    const cross = [cy * bz - cz * by, cz * bx - cx * bz, cx * by - cy * bx];
    const length = Math.hypot(...cross) || 1;
    const normal = cross.map((value) => value / length);
    [0, 1, 2].forEach((corner) => {
      const vertex = indices[index + corner] ?? 0;
      let to = vertex;
      const same = normal.every(
        (value, axis) => Math.abs(value - (normals[vertex * 3 + axis] ?? 0)) < 0.02,
      );
      if (taken[vertex] && !same) {
        to = count + extra.length;
        extra.push({ from: vertex, normal });
      } else {
        taken[vertex] = 1;
        normals.set(normal, vertex * 3);
      }
      turned[index + corner] = to;
    });
  }
  const grow = (values: Float32Array, size: number): Float32Array => {
    const grown = new Float32Array(values.length + extra.length * size);
    grown.set(values);
    extra.forEach(({ from }, index) =>
      grown.set(values.subarray(from * size, (from + 1) * size), (count + index) * size),
    );
    return grown;
  };
  const places = grow(positions, 3);
  for (let index = 0; index < places.length; index += 3) places[index] = -(places[index] ?? 0);
  const allNormals = grow(normals, 3);
  extra.forEach(({ normal }, index) => allNormals.set(normal, (count + index) * 3));
  return {
    material: part.material,
    positions: places,
    normals: allNormals,
    uvs: grow(uvs, 2),
    colors: grow(colors, 4),
    indices: turned,
  };
}

/** Where a thing stands. First stretched, then tilted, then turned, then moved. */
export interface Placing {
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
  /** Around the vertical axis, in radians. */
  readonly turn?: number;
  /** Around the axis that looks ahead, in radians. */
  readonly tilt?: number;
  readonly stretch?: readonly [number, number, number];
  /** More than 1 shines, for materials that give off a little light. */
  readonly brightness?: number;
}

/** Puts many things together into one, so they are drawn at once. Null without any. */
export function assemble(
  pieces: readonly { readonly part: KitPart; readonly at?: Placing }[],
): VertexData | null {
  let [vertices, corners] = [0, 0];
  for (const { part } of pieces) {
    vertices += part.positions.length / 3;
    corners += part.indices.length;
  }
  if (corners === 0) return null;
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const uvs = new Float32Array(vertices * 2);
  const colors = new Float32Array(vertices * 4);
  const indices = vertices > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  let [vertex, corner] = [0, 0];
  for (const { part, at = {} } of pieces) {
    const { x = 0, y = 0, z = 0, turn = 0, tilt = 0, stretch = [1, 1, 1], brightness = 1 } = at;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const [sinTilt, cosTilt] = [Math.sin(tilt), Math.cos(tilt)];
    const [wide, high, deep] = stretch;
    const count = part.positions.length / 3;
    for (let index = 0; index < count; index += 1) {
      const from = index * 3;
      const to = (vertex + index) * 3;
      const px = (part.positions[from] ?? 0) * wide;
      const py = (part.positions[from + 1] ?? 0) * high;
      const pz = (part.positions[from + 2] ?? 0) * deep;
      const across = px * cosTilt - py * sinTilt;
      positions[to] = x + across * cos + pz * sin;
      positions[to + 1] = y + px * sinTilt + py * cosTilt;
      positions[to + 2] = z + pz * cos - across * sin;
      const nx = (part.normals[from] ?? 0) / wide;
      const ny = (part.normals[from + 1] ?? 0) / high;
      const nz = (part.normals[from + 2] ?? 0) / deep;
      const length = Math.hypot(nx, ny, nz) || 1;
      const aside = nx * cosTilt - ny * sinTilt;
      normals[to] = (aside * cos + nz * sin) / length;
      normals[to + 1] = (nx * sinTilt + ny * cosTilt) / length;
      normals[to + 2] = (nz * cos - aside * sin) / length;
    }
    uvs.set(part.uvs, vertex * 2);
    colors.set(part.colors, vertex * 4);
    if (brightness !== 1) {
      for (let index = vertex * 4; index < (vertex + count) * 4; index += 1) {
        if (index % 4 < 3) colors[index] = (colors[index] ?? 0) * brightness;
      }
    }
    for (const value of part.indices) indices[corner++] = vertex + value;
    vertex += count;
  }
  const data = new VertexData();
  Object.assign(data, { positions, normals, uvs, colors, indices });
  return data;
}

/** Everything of one thing in one shape. `shine` is how much brighter the parts are that glow. */
export function wholeOf(parts: readonly KitPart[], shine = 1, at: Placing = {}): VertexData | null {
  return assemble(
    parts.map((part) => ({
      part,
      at: { ...at, brightness: part.material.startsWith('glow') ? shine : 1 },
    })),
  );
}

/** Gives a mesh another shape. Whoever holds on to the mesh, such as lights and shadows, need not know. */
export function reshape(mesh: Mesh, data: VertexData): void {
  // Colours take a quarter of the memory this way. Those that shine are brighter than fits.
  const { colors } = data;
  const fits = colors?.every((value) => value <= 1) ?? false;
  if (fits) data.colors = null;
  if (mesh.isVerticesDataPresent(VertexBuffer.ColorKind)) {
    mesh.removeVerticesData(VertexBuffer.ColorKind);
  }
  data.applyToMesh(mesh);
  if (fits && colors) {
    const bytes = Uint8Array.from(colors, (value) => Math.round(value * 255));
    mesh.setVerticesBuffer(
      new VertexBuffer(
        mesh.getEngine(),
        bytes,
        VertexBuffer.ColorKind,
        false,
        false,
        4,
        false,
        0,
        4,
        VertexBuffer.UNSIGNED_BYTE,
        true,
        true,
      ),
    );
  }
  mesh.hasVertexAlpha = false;
}

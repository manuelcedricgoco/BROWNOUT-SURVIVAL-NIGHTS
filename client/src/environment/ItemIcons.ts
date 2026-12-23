import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { isWeaponItem, ITEM_KINDS, type ItemKind } from '@brownout/shared';

/** Sharp on phones, where a slot of 48 px has two or three times as many real pixels. */
const ICON_SIZE = 128;
/** Painted larger and then shrunk, which smooths the edges. */
const PAINT_SIZE = ICON_SIZE * 2;
/** Room around an icon, as a share of its size. */
const MARGIN = 0.06;
const LIGHT = [-0.37, 0.78, -0.5] as const;
const AMBIENT = 0.75;
const DIRECT = 0.55;

interface View {
  readonly yaw: number;
  readonly pitch: number;
  /** Turns the finished picture, so long weapons lie across the corners. */
  readonly roll: number;
}

const FROM_THE_SIDE: View = { yaw: Math.PI / 2 - 0.2, pitch: 0.15, roll: 0.62 };
const FROM_ABOVE: View = { yaw: 0.55, pitch: 0.42, roll: 0 };

/**
 * Pictures of the items for the inventory, painted on a 2D canvas from the same shapes that lie on
 * the ground. So they look alike by day and night, need no files and are ready at once.
 */
export class ItemIcons {
  private readonly icons = new Map<ItemKind, HTMLCanvasElement>();
  /** What was drawn where, to draw it again when the items look different. */
  private readonly drawn = new Map<HTMLCanvasElement, ItemKind>();

  constructor(private paint: (kind: ItemKind) => HTMLCanvasElement) {}

  /** Paints everything anew, also where it was drawn already. */
  repaint(paint: (kind: ItemKind) => HTMLCanvasElement): void {
    this.paint = paint;
    this.icons.clear();
    for (const [target, kind] of this.drawn) this.draw(target, kind);
  }

  /**
   * Paints one picture that is still missing. False when there is none left. Called while the match
   * loads, because painting takes long enough to notice in the middle of a fight.
   */
  prepareNext(): boolean {
    const kind = ITEM_KINDS.find((candidate) => !this.icons.has(candidate));
    if (kind) this.iconOf(kind);
    return kind !== undefined;
  }

  /** Fills a canvas with the picture of an item, or clears it. */
  draw(target: HTMLCanvasElement, kind: ItemKind | ''): void {
    target.width = ICON_SIZE;
    target.height = ICON_SIZE;
    if (kind === '') {
      this.drawn.delete(target);
      return;
    }
    this.drawn.set(target, kind);
    target.getContext('2d')?.drawImage(this.iconOf(kind), 0, 0, ICON_SIZE, ICON_SIZE);
  }

  private iconOf(kind: ItemKind): HTMLCanvasElement {
    let icon = this.icons.get(kind);
    if (!icon) {
      icon = this.paint(kind);
      this.icons.set(kind, icon);
    }
    return icon;
  }
}

/** Pixels of the picture that a mesh is covered with. */
export interface Cover {
  readonly data: ArrayLike<number>;
  readonly width: number;
  readonly height: number;
}

/** Reads the pixels of a picture. Null when it cannot be had. */
export async function readCover(url: string): Promise<Cover | null> {
  try {
    const image = await createImageBitmap(await (await fetch(url)).blob());
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const brush = canvas.getContext('2d');
    brush?.drawImage(image, 0, 0);
    return brush?.getImageData(0, 0, image.width, image.height) ?? null;
  } catch {
    return null;
  }
}

export function paintIcon(mesh: Mesh, kind: ItemKind, cover?: Cover): HTMLCanvasElement {
  const icon = document.createElement('canvas');
  icon.width = PAINT_SIZE;
  icon.height = PAINT_SIZE;
  const pixels = iconPixels(mesh, kind, PAINT_SIZE, cover);
  icon.getContext('2d')?.putImageData(new ImageData(pixels, PAINT_SIZE), 0, 0);
  return icon;
}

/** Paints a mesh into a square of RGBA pixels, scaled to fit. */
export function iconPixels(
  mesh: Mesh,
  kind: ItemKind,
  size: number,
  cover?: Cover,
): Uint8ClampedArray<ArrayBuffer> {
  const positions = mesh.getVerticesData('position') ?? [];
  const normals = mesh.getVerticesData('normal') ?? [];
  const colors = mesh.getVerticesData('color') ?? [];
  const uvs = mesh.getVerticesData('uv') ?? [];
  const indices = mesh.getIndices() ?? [];
  const turn = rotation(isWeaponItem(kind) ? FROM_THE_SIDE : FROM_ABOVE);

  const turned: Vector[] = [];
  for (let vertex = 0; vertex * 3 < positions.length; vertex++) {
    turned.push(turn(vectorAt(positions, vertex)));
  }
  const xs = turned.map(([x]) => x);
  const ys = turned.map(([, y]) => y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [bottom, top] = [Math.min(...ys), Math.max(...ys)];
  const scale = (size * (1 - 2 * MARGIN)) / Math.max(right - left, top - bottom);
  const placed = turned.map(([x, y, depth]): Vector => [
    size / 2 + (x - (left + right) / 2) * scale,
    size / 2 - (y - (top + bottom) / 2) * scale,
    depth,
  ]);

  const pixels = new Uint8ClampedArray(size * size * 4);
  const depths = new Float32Array(size * size).fill(Infinity);
  for (let index = 0; index + 2 < indices.length; index += 3) {
    const first = indices[index] ?? 0;
    const second = indices[index + 1] ?? 0;
    const third = indices[index + 2] ?? 0;
    const a = placed[first];
    const b = placed[second];
    const c = placed[third];
    if (!a || !b || !c) continue;
    const normal = turn(vectorAt(normals, first));
    const lit = Math.max(0, normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2]);
    const light = 255 * (AMBIENT + DIRECT * lit);
    const corners = [first, second, third] as const;
    /** A number that differs between the corners, at a place between them. */
    const blend = (
      values: ArrayLike<number>,
      width: number,
      at: number,
      toB: number,
      toC: number,
    ) => {
      const [atA, atB, atC] = corners.map((corner) => values[corner * width + at] ?? 0);
      return (atA ?? 0) * (1 - toB - toC) + (atB ?? 0) * toB + (atC ?? 0) * toC;
    };

    fillTriangle(a, b, c, size, (pixel, depth, toB, toC) => {
      if (depth >= (depths[pixel] ?? 0)) return;
      depths[pixel] = depth;
      let texel = -1;
      if (cover && uvs.length > 0) {
        const column = Math.floor(blend(uvs, 2, 0, toB, toC) * cover.width);
        const row = Math.floor(blend(uvs, 2, 1, toB, toC) * cover.height);
        texel = (row * cover.width + column) * 4;
      }
      for (let channel = 0; channel < 3; channel += 1) {
        const shade = colors.length > 0 ? blend(colors, 4, channel, toB, toC) : 1;
        const drawn = texel < 0 ? 1 : (cover?.data[texel + channel] ?? 255) / 255;
        pixels[pixel * 4 + channel] = shade * drawn * light;
      }
      pixels[pixel * 4 + 3] = 255;
    });
  }
  return pixels;
}

/** Visits every pixel whose middle lies in the triangle, with its depth there. */
function fillTriangle(
  a: Vector,
  b: Vector,
  c: Vector,
  size: number,
  visit: (pixel: number, depth: number, toB: number, toC: number) => void,
): void {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (area === 0) return;
  const lastRow = Math.min(size - 1, Math.floor(Math.max(a[1], b[1], c[1])));
  const lastColumn = Math.min(size - 1, Math.floor(Math.max(a[0], b[0], c[0])));
  for (let row = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); row <= lastRow; row++) {
    const y = row + 0.5;
    const firstColumn = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    for (let column = firstColumn; column <= lastColumn; column++) {
      const x = column + 0.5;
      const toB = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area;
      const toC = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
      if (toB < 0 || toC < 0 || toB + toC > 1) continue;
      const depth = a[2] + toB * (b[2] - a[2]) + toC * (c[2] - a[2]);
      visit(row * size + column, depth, toB, toC);
    }
  }
}

type Vector = readonly [x: number, y: number, z: number];

/** Turns the model in front of a viewer who looks along +z, with x to the right and y up. */
function rotation({ yaw, pitch, roll }: View): (vector: readonly number[]) => Vector {
  const [sinYaw, cosYaw] = [Math.sin(yaw), Math.cos(yaw)];
  const [sinPitch, cosPitch] = [Math.sin(pitch), Math.cos(pitch)];
  const [sinRoll, cosRoll] = [Math.sin(roll), Math.cos(roll)];
  return ([x = 0, y = 0, z = 0]) => {
    const across = x * cosYaw + z * sinYaw;
    const away = z * cosYaw - x * sinYaw;
    const up = y * cosPitch + away * sinPitch;
    const depth = away * cosPitch - y * sinPitch;
    return [across * cosRoll - up * sinRoll, across * sinRoll + up * cosRoll, depth];
  };
}

function vectorAt(values: ArrayLike<number>, vertex: number): Vector {
  const at = vertex * 3;
  return [values[at] ?? 0, values[at + 1] ?? 0, values[at + 2] ?? 0];
}

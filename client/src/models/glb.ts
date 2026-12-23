/** The parts of a GLB that the game reads by itself. */
export interface GltfJson {
  readonly accessors?: readonly {
    readonly bufferView: number;
    readonly byteOffset?: number;
    readonly componentType: number;
    readonly count: number;
    readonly type: string;
    readonly normalized?: boolean;
  }[];
  readonly bufferViews?: readonly { readonly byteOffset?: number; readonly byteLength: number }[];
  readonly materials?: readonly { readonly name?: string }[];
  readonly meshes?: readonly {
    readonly primitives: readonly {
      readonly attributes: Readonly<Record<string, number>>;
      readonly indices: number;
      readonly material?: number;
    }[];
  }[];
  readonly nodes?: readonly { readonly name?: string; readonly mesh?: number }[];
}

const MAGIC = 0x46546c67;
const HEADER = 20;

export function openGlb(file: ArrayBuffer): { readonly json: GltfJson; readonly binary: number } {
  const view = new DataView(file);
  if (file.byteLength < HEADER || view.getUint32(0, true) !== MAGIC) throw new Error('Not a GLB');
  const length = view.getUint32(12, true);
  const json = JSON.parse(
    new TextDecoder().decode(new Uint8Array(file, HEADER, length)),
  ) as GltfJson;
  return { json, binary: HEADER + length + 8 };
}

/** Per node with a mesh, the names of the materials of its parts. The loader is told to skip materials. */
export function readMaterials(file: ArrayBuffer): ReadonlyMap<string, readonly string[]> {
  const { json } = openGlb(file);
  const parts = new Map<string, readonly string[]>();
  for (const { name, mesh } of json.nodes ?? []) {
    const primitives = mesh === undefined ? undefined : json.meshes?.[mesh]?.primitives;
    if (!name || !primitives) continue;
    parts.set(
      name,
      primitives.map(({ material }) => json.materials?.[material ?? 0]?.name ?? ''),
    );
  }
  return parts;
}

const ARRAYS = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** The numbers of one accessor. Shades and places in a picture come back between 0 and 1. */
export function readNumbers(
  file: ArrayBuffer,
  { json, binary }: ReturnType<typeof openGlb>,
  index: number,
): Float32Array {
  const accessor = json.accessors?.[index];
  const place = accessor && json.bufferViews?.[accessor.bufferView];
  const Numbers = ARRAYS[accessor?.componentType as keyof typeof ARRAYS] as
    (typeof ARRAYS)[keyof typeof ARRAYS] | undefined;
  if (!accessor || !place || !Numbers) throw new Error('Unknown numbers in a GLB');
  const start = binary + (place.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const values = new Float32Array(
    new Numbers(file, start, accessor.count * (SIZES[accessor.type] ?? 1)),
  );
  if (accessor.normalized) {
    const most = 2 ** (Numbers.BYTES_PER_ELEMENT * 8) - 1;
    for (let at = 0; at < values.length; at += 1) values[at] = (values[at] ?? 0) / most;
  }
  return values;
}

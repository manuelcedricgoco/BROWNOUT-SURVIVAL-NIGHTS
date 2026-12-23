/** What a GLB says about its looks. Shapes, bones and clips are read by Babylon.js. */
export interface GlbMaterial {
  readonly name: string;
  /** Pictures as they are in the file, or null. */
  readonly color: Blob | null;
  readonly normal: Blob | null;
  /** Red, green and blue, 0 to 1. */
  readonly tint: readonly [number, number, number];
  /** 0 is a mirror, 1 is chalk. */
  readonly roughness: number;
  readonly metallic: number;
  readonly doubleSided: boolean;
}

interface TextureInfo {
  readonly index: number;
}

interface GltfJson {
  readonly materials?: readonly {
    readonly name?: string;
    readonly doubleSided?: boolean;
    readonly normalTexture?: TextureInfo;
    readonly pbrMetallicRoughness?: {
      readonly baseColorFactor?: readonly number[];
      readonly baseColorTexture?: TextureInfo;
      readonly roughnessFactor?: number;
      readonly metallicFactor?: number;
    };
  }[];
  readonly textures?: readonly {
    readonly source?: number;
    readonly extensions?: { readonly EXT_texture_webp?: { readonly source: number } };
  }[];
  readonly images?: readonly { readonly bufferView: number; readonly mimeType: string }[];
  readonly bufferViews?: readonly { readonly byteOffset?: number; readonly byteLength: number }[];
  readonly meshes?: readonly { readonly primitives: readonly { readonly material?: number }[] }[];
  readonly nodes?: readonly { readonly name?: string; readonly mesh?: number }[];
}

const MAGIC = 0x46546c67;
const HEADER = 20;

/**
 * Reads the materials of a GLB. The loader of Babylon.js would make PBR materials of them, which cost
 * more on every pixel than the rest of the town, and a large download.
 */
export function readMaterials(file: ArrayBuffer): {
  readonly materials: readonly GlbMaterial[];
  /** Per node with a mesh, which material each of its parts has. */
  readonly parts: ReadonlyMap<string, readonly number[]>;
} {
  const view = new DataView(file);
  if (file.byteLength < HEADER || view.getUint32(0, true) !== MAGIC) throw new Error('Not a GLB');
  const length = view.getUint32(12, true);
  const json = JSON.parse(
    new TextDecoder().decode(new Uint8Array(file, HEADER, length)),
  ) as GltfJson;
  const binary = HEADER + length + 8;

  const picture = (info: TextureInfo | undefined): Blob | null => {
    const texture = info && json.textures?.[info.index];
    const image =
      json.images?.[texture?.extensions?.EXT_texture_webp?.source ?? texture?.source ?? -1];
    const place = image && json.bufferViews?.[image.bufferView];
    if (!place) return null;
    const bytes = new Uint8Array(file, binary + (place.byteOffset ?? 0), place.byteLength);
    return new Blob([bytes], { type: image.mimeType });
  };

  const materials = (json.materials ?? []).map((material, index): GlbMaterial => {
    const { baseColorFactor, baseColorTexture, roughnessFactor, metallicFactor } =
      material.pbrMetallicRoughness ?? {};
    const [red = 1, green = 1, blue = 1] = baseColorFactor ?? [];
    return {
      name: material.name ?? `material-${index}`,
      color: picture(baseColorTexture),
      normal: picture(material.normalTexture),
      tint: [red, green, blue],
      roughness: roughnessFactor ?? 1,
      metallic: metallicFactor ?? 1,
      doubleSided: material.doubleSided ?? false,
    };
  });
  const parts = new Map<string, readonly number[]>();
  for (const { name, mesh } of json.nodes ?? []) {
    const primitives = mesh === undefined ? undefined : json.meshes?.[mesh]?.primitives;
    if (name && primitives)
      parts.set(
        name,
        primitives.map(({ material }) => material ?? 0),
      );
  }
  return { materials, parts };
}

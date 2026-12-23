import type { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { KitId } from '../models/catalog';
import { assemble, type Kit, type KitPart, type Placing } from '../models/kits';
import type { ModelLibrary } from '../models/ModelLibrary';
import { townPieces, type PlacedPiece } from './townPieces';

const TOWN_KITS: readonly KitId[] = [
  'homes',
  'landmarks',
  'places',
  'safehouse',
  'nature',
  'street',
  'furniture',
  'wrecks',
  'base',
];

/** Parts with this material shine while there is power. */
const POWERED = 'power-light';

/** What one district has, and what of it shines while there is power. */
export interface Built {
  readonly solid: VertexData | null;
  readonly powered: VertexData | null;
}

/** All models of the town in one kit, or null when any of them cannot be had: half a town looks broken. */
export async function loadTownKit(models: ModelLibrary): Promise<Kit | null> {
  const kits = await Promise.all(TOWN_KITS.map((id) => models.kit(id)));
  const whole = new Map<string, readonly KitPart[]>();
  for (const kit of kits) {
    if (!kit) return null;
    for (const [name, parts] of kit) whole.set(name, parts);
  }
  return whole;
}

/** Everything that stands in each district and layer. */
export function sortPieces(
  districtOf: (piece: PlacedPiece) => string,
): ReadonlyMap<string, readonly PlacedPiece[]> {
  const sorted = new Map<string, PlacedPiece[]>();
  for (const piece of townPieces()) {
    const key = `${piece.layer} ${districtOf(piece)}`;
    const pieces = sorted.get(key) ?? [];
    pieces.push(piece);
    sorted.set(key, pieces);
  }
  return sorted;
}

export function build(kit: Kit, pieces: readonly PlacedPiece[]): Built {
  const [solid, powered]: { part: KitPart; at: Placing }[][] = [[], []];
  for (const { piece, x, y, z, turn, stretch } of pieces) {
    for (const part of kit.get(piece.name) ?? []) {
      const at = { x, y, z, turn, stretch };
      (part.material === POWERED ? powered : solid)?.push({ part, at });
    }
  }
  return { solid: assemble(solid ?? []), powered: assemble(powered ?? []) };
}

import {
  roomInTrunk,
  stacksIn,
  storageAt,
  VEHICLES,
  type ItemKind,
  type PlayerState,
  type ReadableMap,
  type VehicleView,
} from '@brownout/shared';

/** What a player can put things into and take them out of right now. */
export interface Storage {
  readonly title: string;
  readonly items: ReadableMap<number>;
  readonly roomFor: (kind: ItemKind) => number;
}

export function storageFor(
  state: {
    readonly stash: ReadableMap<number> & { readonly size: number };
    readonly vehicles: ReadableMap<VehicleView & { readonly trunk: ReadableMap<number> }>;
  },
  player: Pick<PlayerState, 'x' | 'z' | 'vehicle'>,
): Storage | null {
  const at = storageAt(state, player);
  if (!at) return null;
  if (at.type === 'stash') {
    const title =
      state.stash.size === 0
        ? 'The stash is empty. Everyone can take what you store here.'
        : 'Stash. Everyone can take from it.';
    return { title, items: state.stash, roomFor: () => Infinity };
  }
  const vehicle = state.vehicles.get(at.id);
  if (!vehicle) return null;
  const { kind, trunk } = vehicle;
  const { name, trunkStacks } = VEHICLES[kind];
  return {
    title: `Trunk of the ${name}, ${stacksIn(trunk)} of ${trunkStacks} slots used. Everyone can take from it.`,
    items: trunk,
    roomFor: (item) => roomInTrunk(kind, trunk, item),
  };
}

import {
  CONTAINER_NAMES,
  CONTAINER_STACKS,
  CONTAINERS,
  roomAmong,
  roomInTrunk,
  stacksIn,
  storageAt,
  VEHICLES,
  type Changes,
  type ItemKind,
  type LadderView,
  type PlayerState,
  type ReadableMap,
  type StartTownId,
  type VehicleView,
} from '@brownout/shared';

/** What a player can put things into and take them out of right now. */
export interface Storage {
  readonly title: string;
  /** How many of its slots are taken, or null for the stash, which has no limit. */
  readonly used: string | null;
  readonly items: ReadableMap<number>;
  readonly roomFor: (kind: ItemKind) => number;
  /** Whether everything in it can be taken at once. The stash is for the whole team. */
  readonly takeAll: boolean;
}

export function storageFor(
  state: Changes & {
    readonly ladders: ReadableMap<LadderView>;
    readonly town: StartTownId;
    readonly stash: ReadableMap<number> & { readonly size: number };
    readonly vehicles: ReadableMap<VehicleView & { readonly trunk: ReadableMap<number> }>;
    readonly containers: Pick<ReadableMap<{ readonly items: ReadableMap<number> }>, 'get'>;
  },
  player: Pick<PlayerState, 'x' | 'z' | 'yaw' | 'vehicle'>,
): Storage | null {
  const at = storageAt(state, player);
  if (!at) return null;
  if (at.type === 'stash') {
    return {
      title: 'Stash',
      used: null,
      items: state.stash,
      roomFor: () => Infinity,
      takeAll: false,
    };
  }
  if (at.type === 'container') {
    const items = state.containers.get(at.id)?.items;
    const kind = CONTAINERS.get(at.id)?.kind;
    if (!items || !kind) return null;
    const name = CONTAINER_NAMES[kind];
    return {
      title: name.charAt(0).toUpperCase() + name.slice(1),
      used: `${stacksIn(items)}/${CONTAINER_STACKS}`,
      items,
      roomFor: (item) => roomAmong(CONTAINER_STACKS, items, item),
      takeAll: true,
    };
  }
  const vehicle = state.vehicles.get(at.id);
  if (!vehicle) return null;
  const { kind, trunk } = vehicle;
  const { trunkStacks } = VEHICLES[kind];
  return {
    title: 'Trunk',
    used: `${stacksIn(trunk)}/${trunkStacks}`,
    items: trunk,
    roomFor: (item) => roomInTrunk(kind, trunk, item),
    takeAll: true,
  };
}

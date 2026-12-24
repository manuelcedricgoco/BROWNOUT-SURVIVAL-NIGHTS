import {
  heartOf,
  TOWN_IDS,
  TOWN_SITES,
  townAt,
  TOWNS,
  type PlayerStatus,
  type Point,
  type ReadableMap,
  type StartTownId,
  type TownId,
  type VehicleKind,
  type VehicleView,
} from '@brownout/shared';
import { lockedThing } from '../survival/locks';
import { PLACE_MARKS, vehicleMarks } from './Compass';
import { onMap } from './mapPicture';

export type MapMarkKind = 'town' | 'place' | 'safehouse' | 'vehicle' | 'clue' | 'teammate' | 'me';

export interface MapMark {
  readonly kind: MapMarkKind;
  readonly name: string;
  /** Shares of the width and height of the map. */
  readonly left: number;
  readonly top: number;
  /** Which way someone looks, clockwise from north in radians. */
  readonly yaw?: number;
}

/** Names of towns are moved this many metres where they would cover the name of a place. */
const NAME_SHIFT: Partial<Readonly<Record<TownId, Point>>> = {
  dalisay: { x: -45, z: 0 },
  hiraya: { x: -30, z: 0 },
  ulap: { x: 28, z: 0 },
  // The city is too full for names, so its own is out at sea.
  kalawang: { x: 215, z: -45 },
};

const LAND_MARKS: readonly MapMark[] = [
  ...TOWN_IDS.map((id): MapMark => {
    const { x, z, depth } = TOWN_SITES[id];
    const shift = NAME_SHIFT[id] ?? { x: 0, z: 0 };
    // Above its houses, where it covers little.
    const at = { x: x + shift.x, z: z + depth / 2 + shift.z };
    return { kind: 'town', name: TOWNS[id].name, ...onMap(at) };
  }),
  ...PLACE_MARKS.map((mark): MapMark => {
    const name = townAt(mark) === 'kalawang' ? '' : mark.name;
    return { kind: 'place', name, ...onMap(mark) };
  }),
];

export function townOnMap(id: TownId): { readonly left: number; readonly top: number } {
  return onMap(TOWN_SITES[id]);
}

interface MapPlayer extends Point {
  readonly displayName: string;
  readonly yaw: number;
  readonly status: PlayerStatus;
  readonly connected: boolean;
  readonly vehicle: VehicleKind | '';
}

/** Everything the map shows. Zombies and finds are left out on purpose: looking for them is the game. */
export function mapMarks(
  state: {
    readonly town: StartTownId;
    readonly players: ReadableMap<MapPlayer> & Iterable<[string, MapPlayer]>;
    readonly vehicles: ReadableMap<VehicleView>;
    /** What the team can open, and with which code. */
    readonly clues: Iterable<[string, string]>;
  },
  sessionId: string,
  yaw: number,
): MapMark[] {
  const marks = [...LAND_MARKS];
  marks.push({ kind: 'safehouse', name: 'Safehouse', ...onMap(heartOf(state.town).safehouse) });
  const me = state.players.get(sessionId);
  for (const vehicle of vehicleMarks(state, me?.vehicle ?? '')) {
    marks.push({ kind: 'vehicle', name: vehicle.name, ...onMap(vehicle) });
  }
  // Several lie in one town, too close together for names. Those are in the list below the map.
  for (const [lock] of state.clues) {
    const thing = lockedThing(lock);
    if (thing) marks.push({ kind: 'clue', name: '', ...onMap(thing) });
  }
  for (const [id, player] of state.players) {
    if (id === sessionId || player.status === 'dead' || !player.connected) continue;
    marks.push({ kind: 'teammate', name: player.displayName, ...onMap(player), yaw: player.yaw });
  }
  if (me) marks.push({ kind: 'me', name: '', ...onMap(me), yaw });
  return marks;
}

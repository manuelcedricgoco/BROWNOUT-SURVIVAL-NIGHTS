import {
  heartOf,
  PLACE_IDS,
  placeAt,
  PLACES,
  RAMP,
  TOWN_IDS,
  TOWN_SITES,
  townAt,
  TOWNS,
  VEHICLE_KINDS,
  VEHICLES,
  WORLD,
  type PlaceId,
  type PlayerStatus,
  type Point,
  type ReadableMap,
  type StartTownId,
  type TownId,
  type VehicleKind,
  type VehicleView,
} from '@brownout/shared';
import { shownName } from '../multiplayer/blocking';
import { lockedThing } from '../survival/locks';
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
  /** Has just shouted. */
  readonly calling?: true;
}

/** Shorter than on the signs, so that several fit next to each other. */
const NAMES: Readonly<Record<PlaceId, string>> = {
  hospital: 'Hospital',
  school: 'School',
  market: 'Market',
  stores: 'Stores',
  base: 'Base',
  bunker: 'Bunker',
  lighthouse: 'Lighthouse',
  pier: 'Pier',
  radio: 'Radio',
  mill: 'Mill',
  dam: 'Dam',
  airfield: 'Airfield',
  navalBase: 'Navy',
  gate: 'Gate',
  refinery: 'Refinery',
  fishPort: 'Fish port',
  jungleCamp: 'Camp',
  volcano: 'Volcano',
  ferry: 'Ferry',
  cityHall: 'City hall',
  tradeCenter: 'Trade',
  terminal: 'Terminal',
  cityHospital: 'Clinic',
};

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
  ...PLACE_IDS.map((id): MapMark => {
    // The way into the bunker is some way off from its rooms.
    const at = id === 'bunker' ? { x: RAMP.fromX, z: RAMP.z } : PLACES[id];
    return { kind: 'place', name: townAt(at) === 'kalawang' ? '' : NAMES[id], ...onMap(at) };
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
  /** The session IDs of those who have just shouted. */
  calling: ReadonlySet<string> = new Set(),
): MapMark[] {
  const marks = [...LAND_MARKS];
  marks.push({ kind: 'safehouse', name: 'Safehouse', ...onMap(heartOf(state.town).safehouse) });
  const me = state.players.get(sessionId);
  for (const kind of VEHICLE_KINDS) {
    const vehicle = state.vehicles.get(kind);
    if (!vehicle || vehicle.locked || kind === me?.vehicle) continue;
    const { name } = VEHICLES[kind];
    marks.push({
      kind: 'vehicle',
      name: name.charAt(0).toUpperCase() + name.slice(1),
      ...onMap(vehicle),
    });
  }
  // Several lie in one town, too close together for names. Those are in the list below the map.
  for (const [lock] of state.clues) {
    const thing = lockedThing(lock);
    if (thing) marks.push({ kind: 'clue', name: '', ...onMap(thing) });
  }
  for (const [id, player] of state.players) {
    if (id === sessionId || player.status === 'dead' || !player.connected) continue;
    marks.push({
      kind: 'teammate',
      name: shownName(id, player),
      ...onMap(player),
      yaw: player.yaw,
      ...(calling.has(id) && { calling: true }),
    });
  }
  if (me) marks.push({ kind: 'me', name: '', ...onMap(me), yaw });
  return marks;
}

const WINDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

/** Where a player is and which way they look, in as few words as possible. */
export function whereabouts(
  at: Point,
  yaw: number,
): { readonly place: string; readonly wind: (typeof WINDS)[number] } {
  const [place, town] = [placeAt(at), townAt(at)];
  const eighth = Math.round(yaw / (Math.PI / 4));
  return {
    place: place ? PLACES[place].name : town ? TOWNS[town].name : `Near ${nearestTown(at)}`,
    wind: WINDS[((eighth % 8) + 8) % 8] ?? 'N',
  };
}

function nearestTown({ x, z }: Point): string {
  const away = (id: TownId): number => Math.hypot(TOWN_SITES[id].x - x, TOWN_SITES[id].z - z);
  return TOWNS[TOWN_IDS.reduce((best, id) => (away(id) < away(best) ? id : best))].name;
}

/** How far ahead the map draws the way a player is heading, in metres. */
const AHEAD = 320;

/** Straight on from where a player is, as far as the edge of the map. */
export function heading(at: Point, yaw: number): readonly [Point, Point] {
  const [east, north] = [Math.sin(yaw), Math.cos(yaw)];
  const room = (from: number, step: number, min: number, max: number): number =>
    step === 0 ? Infinity : ((step > 0 ? max : min) - from) / step;
  const length = Math.max(
    0,
    Math.min(
      AHEAD,
      room(at.x, east, WORLD.minX, WORLD.maxX),
      room(at.z, north, WORLD.minZ, WORLD.maxZ),
    ),
  );
  return [
    { x: at.x, z: at.z },
    { x: at.x + east * length, z: at.z + north * length },
  ];
}

/** Metres between two points of the way someone came. */
const STEP = 4;
/** Whoever is suddenly this far away did not walk there. */
const JUMP = 60;
/** A kilometre of steps. */
const MOST_STEPS = 250;

/** The way a player came, for the map. */
export class Trail {
  private steps: Point[] = [];

  add({ x, z }: Point): void {
    const last = this.steps.at(-1);
    const moved = last ? Math.hypot(x - last.x, z - last.z) : Infinity;
    if (moved < STEP) return;
    if (last && moved > JUMP) this.steps = [];
    this.steps.push({ x, z });
    if (this.steps.length > MOST_STEPS) this.steps.shift();
  }

  /** Oldest first. */
  get points(): readonly Point[] {
    return this.steps;
  }
}

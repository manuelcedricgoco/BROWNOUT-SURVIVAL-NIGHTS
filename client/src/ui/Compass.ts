import {
  MAX_PLAYERS_PER_ROOM,
  PLACE_IDS,
  placeAt,
  PLACES,
  RAMP,
  heartOf,
  TOWN_IDS,
  TOWN_SITES,
  townAt,
  TOWNS,
  VEHICLE_KINDS,
  VEHICLES,
  type PlaceId,
  type Point,
  type ReadableMap,
  type Rectangle,
  type StartTownId,
  type TownId,
  type VehicleKind,
  type VehicleView,
} from '@brownout/shared';
import { el, setText } from './dom';

/** Half of what the compass shows, in radians. */
const HALF_ANGLE = Math.PI / 3;
/** Names closer together than this share of half the width would run into each other. */
const NAME_SPACE = 0.34;
/** Someone who walks in and out of a place does not need its name every time. */
const REPEAT_SECONDS = 30;

export interface Mark extends Point {
  readonly name: string;
  /** Nobody needs the way to where they already are. */
  readonly area?: Rectangle;
  /** Someone calls from there, so its name is not left out for anything nearer. */
  readonly urgent?: true;
}

interface Bearing {
  /** Empty when something nearer needs the room. */
  readonly name: string;
  /** From -1 at the left edge to 1 at the right. */
  readonly offset: number;
  readonly metres: number;
  readonly urgent: boolean;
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

/** Everything further away is left to the map, or names would cover each other. In metres. */
const RANGE = 300;

/** The special places, by their short names. */
export const PLACE_MARKS: readonly Mark[] = PLACE_IDS.map((id) => {
  const area = PLACES[id];
  // The way into the bunker is some way off from its rooms.
  const { x, z } = id === 'bunker' ? { x: RAMP.fromX, z: RAMP.z } : area;
  return { name: NAMES[id], x, z, area };
});
const MARKS: readonly Mark[] = [
  ...TOWN_IDS.map((id): Mark => {
    const area = TOWN_SITES[id];
    return { name: TOWNS[id].name, x: area.x, z: area.z, area };
  }),
  ...PLACE_MARKS,
];
/** Someone this close to a vehicle sees it, in metres to each side. */
const BESIDE = 5;

/** The vehicles everyone can use, so that nobody forgets where one was left. */
export function vehicleMarks(
  { vehicles }: { readonly vehicles: ReadableMap<VehicleView> },
  riding: VehicleKind | '',
): Mark[] {
  return VEHICLE_KINDS.flatMap((kind) => {
    const vehicle = vehicles.get(kind);
    if (!vehicle || vehicle.locked || kind === riding) return [];
    const { x, z } = vehicle;
    const { name } = VEHICLES[kind];
    const area = { x, z, width: BESIDE * 2, depth: BESIDE * 2 };
    return [{ name: name.charAt(0).toUpperCase() + name.slice(1), x, z, area }];
  });
}

const DIRECTIONS = ['N', 'E', 'S', 'W'] as const;

/** Where to draw what lies in a direction, or null when it is out of view. */
function offsetOf(angle: number, yaw: number): number | null {
  const turn = angle - yaw;
  const offset = Math.atan2(Math.sin(turn), Math.cos(turn)) / HALF_ANGLE;
  return Math.abs(offset) <= 1 + 1e-9 ? offset : null;
}

export function bearings(
  view: Point & { readonly yaw: number },
  marks: readonly Mark[],
): Bearing[] {
  const shown = marks.flatMap(({ name, x, z, area, urgent = false }) => {
    const isHere =
      area !== undefined &&
      Math.abs(view.x - area.x) <= area.width / 2 &&
      Math.abs(view.z - area.z) <= area.depth / 2;
    const [dx, dz] = [x - view.x, z - view.z];
    const offset = isHere ? null : offsetOf(Math.atan2(dx, dz), view.yaw);
    return offset === null ? [] : [{ name, offset, metres: Math.hypot(dx, dz), urgent }];
  });
  return shown.map((mark) => {
    const covered = shown.some(
      (other) =>
        (other.urgent === mark.urgent ? other.metres < mark.metres : other.urgent) &&
        Math.abs(other.offset - mark.offset) < NAME_SPACE,
    );
    return covered ? { ...mark, name: '' } : mark;
  });
}

/** Says where a player is when they walk into a place or another town. */
export class PlaceNames {
  private current: PlaceId | null = null;
  private town: TownId | null = null;
  private readonly shownAt = new Map<PlaceId, number>();

  /** The name to show now, if any. `seconds` is any clock that keeps running. */
  enter(at: Point, seconds: number): string | null {
    const town = townAt(at);
    const arrived = town !== null && town !== this.town ? TOWNS[town].name : null;
    this.town = town ?? this.town;
    const place = placeAt(at);
    if (place === this.current) return arrived;
    this.current = place;
    if (place === null) return arrived;
    if (seconds - (this.shownAt.get(place) ?? -Infinity) < REPEAT_SECONDS) return arrived;
    this.shownAt.set(place, seconds);
    return PLACES[place].name;
  }
}

interface Tick {
  readonly root: HTMLElement;
  readonly name: HTMLElement;
  readonly distance: HTMLElement;
}

/** What the compass shows from somewhere: the safehouse always, and the towns, places and vehicles around. */
export function marksAround(at: Point, home: StartTownId, others: readonly Mark[]): Mark[] {
  const { safehouse } = heartOf(home);
  return [
    { name: 'Safehouse', x: safehouse.x, z: safehouse.z, area: safehouse },
    ...[...MARKS, ...others].filter(({ x, z }) => Math.hypot(x - at.x, z - at.z) <= RANGE),
  ];
}

/** The safehouse, and everything else that can be shown at once. */
const MOST_MARKS = 1 + MARKS.length + VEHICLE_KINDS.length + MAX_PLAYERS_PER_ROOM;

/** A strip at the top of the screen with the safehouse, the places, the vehicles and north. */
export class Compass {
  /** It changes with every movement, which would drown out everything else in a screen reader. */
  readonly root = el('div', { class: 'compass', attributes: { 'aria-hidden': 'true' } });
  private readonly directions = DIRECTIONS.map((text) => {
    const root = el('span', { class: text === 'N' ? 'direction north' : 'direction', text });
    this.root.append(root);
    return root;
  });
  private readonly ticks: readonly Tick[] = Array.from({ length: MOST_MARKS }, () => {
    const [name, distance] = [el('span'), el('span', { class: 'distance' })];
    const root = el('span', { class: 'mark' }, [name, distance]);
    this.root.append(root);
    return { root, name, distance };
  });

  update(view: Point & { readonly yaw: number }, home: StartTownId, others: readonly Mark[]): void {
    this.directions.forEach((root, index) => {
      place(root, offsetOf((index * Math.PI) / 2, view.yaw));
    });
    const shown = bearings(view, marksAround(view, home, others));
    this.ticks.forEach(({ root, name, distance }, index) => {
      const mark = shown[index];
      place(root, mark?.offset ?? null);
      if (!mark) return;
      root.classList.toggle('urgent', mark.urgent);
      setText(name, mark.name);
      setText(distance, mark.name ? `${Math.round(mark.metres)} m` : '');
    });
  }
}

function place(element: HTMLElement, offset: number | null): void {
  element.hidden = offset === null;
  if (offset === null) return;
  element.style.left = `${((offset + 1) * 50).toFixed(1)}%`;
  // Fades out towards both ends instead of vanishing at once.
  element.style.opacity = Math.min(1, (1 - Math.abs(offset)) * 5).toFixed(2);
}

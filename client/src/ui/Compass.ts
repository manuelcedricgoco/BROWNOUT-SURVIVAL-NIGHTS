import {
  PLACE_IDS,
  placeAt,
  PLACES,
  RAMP,
  SAFEHOUSE,
  VEHICLE_KINDS,
  VEHICLES,
  type PlaceId,
  type Point,
  type ReadableMap,
  type Rectangle,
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
}

interface Bearing {
  /** Empty when something nearer needs the room. */
  readonly name: string;
  /** From -1 at the left edge to 1 at the right. */
  readonly offset: number;
  readonly metres: number;
}

/** Shorter than on the signs, so that several fit next to each other. */
const NAMES: Readonly<Record<PlaceId, string>> = {
  hospital: 'Hospital',
  school: 'School',
  market: 'Market',
  stores: 'Stores',
  base: 'Base',
  bunker: 'Bunker',
};

const MARKS: readonly Mark[] = [
  { name: 'Safehouse', x: SAFEHOUSE.x, z: SAFEHOUSE.z, area: SAFEHOUSE },
  ...PLACE_IDS.map((id): Mark => {
    const area = PLACES[id];
    // The way into the bunker is some way off from its rooms.
    const { x, z } = id === 'bunker' ? { x: RAMP.fromX, z: RAMP.z } : area;
    return { name: NAMES[id], x, z, area };
  }),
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
  const shown = marks.flatMap(({ name, x, z, area }) => {
    const isHere =
      area !== undefined &&
      Math.abs(view.x - area.x) <= area.width / 2 &&
      Math.abs(view.z - area.z) <= area.depth / 2;
    const [dx, dz] = [x - view.x, z - view.z];
    const offset = isHere ? null : offsetOf(Math.atan2(dx, dz), view.yaw);
    return offset === null ? [] : [{ name, offset, metres: Math.hypot(dx, dz) }];
  });
  return shown.map((mark) => {
    const covered = shown.some(
      (other) => other.metres < mark.metres && Math.abs(other.offset - mark.offset) < NAME_SPACE,
    );
    return covered ? { ...mark, name: '' } : mark;
  });
}

/** Says where a player is when they walk into a place. */
export class PlaceNames {
  private current: PlaceId | null = null;
  private readonly shownAt = new Map<PlaceId, number>();

  /** The name to show now, if any. `seconds` is any clock that keeps running. */
  enter(at: Point, seconds: number): string | null {
    const place = placeAt(at);
    if (place === this.current) return null;
    this.current = place;
    if (place === null) return null;
    if (seconds - (this.shownAt.get(place) ?? -Infinity) < REPEAT_SECONDS) return null;
    this.shownAt.set(place, seconds);
    return PLACES[place].name;
  }
}

interface Tick {
  readonly root: HTMLElement;
  readonly name: HTMLElement;
  readonly distance: HTMLElement;
}

/** A strip at the top of the screen with the safehouse, the places, the vehicles and north. */
export class Compass {
  /** It changes with every movement, which would drown out everything else in a screen reader. */
  readonly root = el('div', { class: 'compass', attributes: { 'aria-hidden': 'true' } });
  private readonly directions = DIRECTIONS.map((text) => {
    const root = el('span', { class: text === 'N' ? 'direction north' : 'direction', text });
    this.root.append(root);
    return root;
  });
  private readonly ticks: readonly Tick[] = [...MARKS, ...VEHICLE_KINDS].map(() => {
    const [name, distance] = [el('span'), el('span', { class: 'distance' })];
    const root = el('span', { class: 'mark' }, [name, distance]);
    this.root.append(root);
    return { root, name, distance };
  });

  update(view: Point & { readonly yaw: number }, vehicles: readonly Mark[]): void {
    this.directions.forEach((root, index) => {
      place(root, offsetOf((index * Math.PI) / 2, view.yaw));
    });
    const shown = bearings(view, [...MARKS, ...vehicles]);
    this.ticks.forEach(({ root, name, distance }, index) => {
      const mark = shown[index];
      place(root, mark?.offset ?? null);
      if (!mark) return;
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

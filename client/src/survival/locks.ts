import {
  CONTAINER_NAMES,
  CONTAINERS,
  KNOWN_BUILDINGS,
  regionName,
  type Point,
  type RegionId,
} from '@brownout/shared';

export interface Locked extends Point {
  /** Such as "small house". */
  readonly name: string;
  /** Where that is, or null in the countryside. */
  readonly place: string | null;
}

/** What a lock keeps closed: a building or a weapon case. */
export function lockedThing(lock: string): Locked | null {
  const building = KNOWN_BUILDINGS.get(lock);
  const container = CONTAINERS.get(lock);
  if (building) return describe(building.name, building.region, building.area);
  return container
    ? describe(CONTAINER_NAMES[container.kind], container.region, container.box)
    : null;
}

function describe(name: string, region: RegionId, { x, z }: Point): Locked {
  return { name, place: regionName(region), x, z };
}

const WINDS = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
];

/** What the team can open and how to get there, nearest first. */
export function clueLines(clues: Iterable<readonly [string, string]>, from: Point): string[] {
  const lines: { readonly text: string; readonly distance: number }[] = [];
  for (const [lock, clue] of clues) {
    const thing = lockedThing(lock);
    if (!thing) continue;
    const [dx, dz] = [thing.x - from.x, thing.z - from.z];
    const distance = Math.hypot(dx, dz);
    const wind = WINDS[Math.round(Math.atan2(dx, dz) / (Math.PI / 4) + 8) % 8] ?? '';
    const place = thing.place ? ` in ${thing.place}` : '';
    const what = clue === 'key' ? 'Key' : `Code ${clue}`;
    // In steps, so the list does not change with every step one takes.
    const metres = Math.max(5, Math.round(distance / 5) * 5);
    lines.push({ text: `${what}: ${thing.name}${place}, ${metres} m ${wind}`, distance });
  }
  return lines.sort((a, b) => a.distance - b.distance).map(({ text }) => text);
}

/** What to tell everyone when a key or a code turns up. */
export function clueText(lock: string, clue: string): string {
  const thing = lockedThing(lock);
  const where = `${thing?.name ?? 'door'}${thing?.place ? ` in ${thing.place}` : ''}`;
  return clue === 'key'
    ? `Key found: the ${where}. It is on the map.`
    : `Code found: ${clue}, for the ${where}. It is on the map.`;
}

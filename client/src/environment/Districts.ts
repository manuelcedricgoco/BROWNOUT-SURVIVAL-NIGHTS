import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Point } from '@brownout/shared';

/** The version of a square that has to be built again whatever happens. */
const OUTDATED = -1;
/** Squares are built this far beyond what can be seen, and dropped this far beyond it, in metres. */
const AHEAD = 40;
const BEHIND = 80;
/** After a jump across the island, this much around the player is there at once. */
const AT_ONCE = 40;
/** Milliseconds for building in one frame: normally, and while something is missing that could be seen. */
const BUDGET = 4;
const HURRY = 10;
/** The list of what to build is renewed after so many metres. */
const STEP = 4;

/** How far a point is from the square with this key, 0 inside it. */
function distanceTo({ x, z }: Point, column: number, row: number, size: number): number {
  const dx = Math.max(0, Math.abs(x - column * size) - size / 2);
  const dz = Math.max(0, Math.abs(z - row * size) - size / 2);
  return Math.hypot(dx, dz);
}

/** Which squares to build, the nearest first, and which to drop, for someone who sees `distance` metres far. */
export function wantedDistricts(
  view: Point,
  distance: number,
  built: ReadonlySet<string>,
  size: number,
): { readonly build: string[]; readonly drop: string[] } {
  const found: { key: string; far: number }[] = [];
  if (distance > 0) {
    const reach = Math.ceil((distance + AHEAD) / size) + 1;
    const [column, row] = [Math.round(view.x / size), Math.round(view.z / size)];
    for (let x = column - reach; x <= column + reach; x += 1) {
      for (let z = row - reach; z <= row + reach; z += 1) {
        const far = distanceTo(view, x, z, size);
        const key = `${x},${z}`;
        if (far <= distance + AHEAD && !built.has(key)) found.push({ key, far });
      }
    }
  }
  const drop = [...built].filter((key) => {
    const [x = 0, z = 0] = key.split(',').map(Number);
    return distance <= 0 || distanceTo(view, x, z, size) > distance + BEHIND;
  });
  return { build: found.sort((a, b) => a.far - b.far).map(({ key }) => key), drop };
}

/** Something the island is made of, cut into squares: the ground, what stands on it, or plants. */
export interface Tiles {
  readonly size: number;
  /** Builds one square, and stops now and then in case the time for this frame is up. */
  build(key: string): Generator<undefined, readonly AbstractMesh[]>;
  /** What to do with a square that nobody sees any longer. */
  drop(meshes: readonly AbstractMesh[]): void;
}

interface Built {
  readonly meshes: readonly AbstractMesh[];
  /** Whether it is made of the simple shapes although the models have come since. */
  readonly version: number;
}

/** Keeps the squares around the player built, a little on every frame. */
export class Districts {
  private readonly built = new Map<string, Built>();
  private queue: string[] = [];
  private work: {
    readonly key: string;
    readonly steps: Generator<undefined, readonly AbstractMesh[]>;
  } | null = null;
  private version = 0;
  private at: (Point & { distance: number }) | null = null;

  constructor(
    private readonly tiles: Tiles,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** Everything there is at the moment. */
  *meshes(): Generator<AbstractMesh> {
    for (const { meshes } of this.built.values()) yield* meshes;
  }

  /** Builds all squares again, for new looks. The old ones stay until then. */
  renew(): void {
    this.version += 1;
    this.work = null;
    this.at = null;
  }

  /** Builds one square again. The old one stays until then. */
  renewOne(key: string): void {
    const old = this.built.get(key);
    if (old) this.built.set(key, { ...old, version: OUTDATED });
    if (this.work?.key === key) this.work = null;
    this.at = null;
  }

  /** Returns how many milliseconds of `budget` are left. */
  update(view: Point, distance: number, budget: number): number {
    const { at } = this;
    if (at?.distance !== distance || Math.hypot(view.x - at.x, view.z - at.z) > STEP) {
      this.at = { x: view.x, z: view.z, distance };
      this.plan(view, distance);
    }
    const { size } = this.tiles;
    let left = budget;
    while (this.work || this.queue.length > 0) {
      const key = this.work?.key ?? this.queue[0] ?? '';
      const [x = 0, z = 0] = key.split(',').map(Number);
      const urgent =
        !this.built.has(key) && distanceTo(view, x, z, size) <= Math.min(distance, AT_ONCE);
      if (left <= 0 && !urgent) break;
      const started = this.now();
      this.step(key);
      left -= this.now() - started;
    }
    for (const { meshes } of this.built.values()) {
      for (const mesh of meshes) mesh.setEnabled(reaches(mesh, view, distance));
    }
    return left;
  }

  /** How long to build in this frame, which depends on whether anything is missing in sight. */
  budget(view: Point, distance: number): number {
    const [next] = this.queue;
    if (!next || this.built.has(next)) return BUDGET;
    const [x = 0, z = 0] = next.split(',').map(Number);
    return distanceTo(view, x, z, this.tiles.size) < distance ? HURRY : BUDGET;
  }

  private plan(view: Point, distance: number): void {
    const { size } = this.tiles;
    const all = new Set(this.built.keys());
    for (const key of wantedDistricts(view, distance, all, size).drop) {
      const gone = this.built.get(key);
      this.built.delete(key);
      if (gone) this.tiles.drop(gone.meshes);
    }
    const fresh = [...this.built].filter(([, { version }]) => version === this.version);
    // What is missing comes before what only has old looks.
    const { build } = wantedDistricts(view, distance, new Set(fresh.map(([key]) => key)), size);
    const missing = build.filter((key) => !this.built.has(key));
    this.queue = [...missing, ...build.filter((key) => this.built.has(key))];
    if (this.work && this.queue[0] !== this.work.key) this.work = null;
  }

  private step(key: string): void {
    this.work ??= { key, steps: this.tiles.build(key) };
    const { done, value } = this.work.steps.next();
    if (!done) return;
    this.work = null;
    this.queue = this.queue.filter((other) => other !== key);
    const old = this.built.get(key);
    this.built.set(key, { meshes: value, version: this.version });
    if (old) this.tiles.drop(old.meshes);
  }
}

function reaches(mesh: AbstractMesh, { x, z }: Point, distance: number): boolean {
  const { minimumWorld, maximumWorld } = mesh.getBoundingInfo().boundingBox;
  const dx = Math.max(minimumWorld.x - x, 0, x - maximumWorld.x);
  const dz = Math.max(minimumWorld.z - z, 0, z - maximumWorld.z);
  return dx * dx + dz * dz <= distance * distance;
}

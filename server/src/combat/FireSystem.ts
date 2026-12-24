import {
  distanceSquared,
  FireState,
  floorHeight,
  hasLineOfSight,
  MOLOTOV,
  type Point,
} from '@brownout/shared';
import type { World } from '../rooms/World.js';
import type { ZombieSystem } from '../zombies/ZombieSystem.js';

/** How often a fire burns whatever is in it. */
const BURN_MS = 250;
/** How high flames reach over things that stand around, in metres. */
const FLAME_HEIGHT = 1;
/** Zombies on the ramp are in a fire beside them, but not those in the bunker underneath. */
const SAME_FLOOR = 1;
interface Fire extends Point {
  /** Players who come back get a new session, so this is who threw it. */
  readonly uid: string;
  readonly until: number;
}

/** The fires that bottles leave. */
export class FireSystem {
  private readonly fires = new Map<string, Fire>();
  private nextBurnAt = 0;

  constructor(
    private readonly world: World,
    private readonly zombies: ZombieSystem,
  ) {}

  /** Starts a fire on the floor. */
  ignite({ x, z }: Point, uid: string): void {
    const { world } = this;
    const id = world.createId();
    if (this.fires.size === 0) this.nextBurnAt = world.now + BURN_MS;
    this.fires.set(id, { x, z, uid, until: world.now + MOLOTOV.seconds * 1000 });
    world.state.fires.set(id, new FireState({ x, z }));
    world.makeNoise({ x, z }, MOLOTOV.noise);
  }

  update(): void {
    const { now } = this.world;
    if (this.fires.size > 0 && now >= this.nextBurnAt) {
      this.nextBurnAt = now + BURN_MS;
      this.burn();
    }
    for (const [id, { until }] of this.fires) if (until <= now) this.remove(id);
  }

  clear(): void {
    for (const id of this.fires.keys()) this.remove(id);
  }

  private remove(id: string): void {
    this.fires.delete(id);
    this.world.state.fires.delete(id);
  }

  private burn(): void {
    const damage = (MOLOTOV.damagePerSecond * BURN_MS) / 1000;
    const { sessions, departed, zombies } = this.world;
    const byUid = new Map([...sessions.values()].map((session) => [session.uid, session]));
    for (const zombie of [...zombies.values()]) {
      // One is enough: two fires in the same place are no hotter.
      const fire = [...this.fires.values()].find((other) =>
        reaches(this.world, other, zombie.state),
      );
      const thrower = fire && (byUid.get(fire.uid) ?? departed.get(fire.uid));
      if (thrower) this.zombies.damage(zombie, damage, thrower);
    }
  }
}

function reaches({ surroundings }: World, fire: Fire, at: Point): boolean {
  return (
    distanceSquared(fire, at) <= MOLOTOV.radius ** 2 &&
    Math.abs(floorHeight(fire) - floorHeight(at)) <= SAME_FLOOR &&
    hasLineOfSight(fire, at, FLAME_HEIGHT, surroundings)
  );
}

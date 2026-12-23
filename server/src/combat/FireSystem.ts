import {
  distanceSquared,
  FireState,
  floorHeight,
  hasLineOfSight,
  landingSpot,
  MOLOTOV,
  rayCylinder,
  ServerMessage,
  stepFlight,
  throwFrom,
  ZOMBIES,
  type AttackPayload,
  type Flight,
  type Point,
  type Vec3,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';
import type { ZombieSystem } from '../zombies/ZombieSystem.js';

/** How often a fire burns whatever is in it. */
const BURN_MS = 250;
/** How high flames reach over things that stand around, in metres. */
const FLAME_HEIGHT = 1;
/** Zombies on the ramp are in a fire beside them, but not those in the bunker underneath. */
const SAME_FLOOR = 1;
/** Bottles are easier to hit with than bullets. */
const BOTTLE_RADIUS = 0.1;

interface Bottle {
  flight: Flight;
  readonly from: Point;
  readonly uid: string;
}

interface Fire extends Point {
  /** Players who come back get a new session, so this is who threw it. */
  readonly uid: string;
  readonly until: number;
}

/** Bottles in the air and the fires they leave. */
export class FireSystem {
  private bottles: Bottle[] = [];
  private readonly fires = new Map<string, Fire>();
  private nextBurnAt = 0;

  constructor(
    private readonly world: World,
    private readonly zombies: ZombieSystem,
  ) {}

  throw({ sessionId, uid, state }: PlayerSession, { yaw, pitch }: AttackPayload): void {
    const { x, y, z } = state;
    this.bottles.push({ flight: throwFrom({ x, y, z }, yaw, pitch), from: { x, z }, uid });
    this.world.emit({
      type: ServerMessage.BottleThrown,
      payload: { sessionId, x, y, z, yaw, pitch },
    });
  }

  /** Starts a fire on the floor. */
  ignite({ x, z }: Point, uid: string): void {
    const { world } = this;
    const id = world.createId();
    if (this.fires.size === 0) this.nextBurnAt = world.now + BURN_MS;
    this.fires.set(id, { x, z, uid, until: world.now + MOLOTOV.seconds * 1000 });
    world.state.fires.set(id, new FireState({ x, z }));
    world.makeNoise({ x, z }, MOLOTOV.noise);
  }

  update(dt: number): void {
    this.bottles = this.bottles.filter((bottle) => {
      const { flight, hit } = stepFlight(bottle.flight, dt);
      const broken = this.hitZombie(bottle.flight, hit ?? flight) ?? hit;
      bottle.flight = flight;
      if (broken) this.ignite(landingSpot(bottle.from, broken), bottle.uid);
      return broken === null;
    });

    const { now } = this.world;
    if (this.fires.size > 0 && now >= this.nextBurnAt) {
      this.nextBurnAt = now + BURN_MS;
      this.burn();
    }
    for (const [id, { until }] of this.fires) if (until <= now) this.remove(id);
  }

  clear(): void {
    this.bottles = [];
    for (const id of this.fires.keys()) this.remove(id);
  }

  private remove(id: string): void {
    this.fires.delete(id);
    this.world.state.fires.delete(id);
  }

  /** Where on its way a bottle meets the first zombie. */
  private hitZombie(from: Vec3, to: Vec3): Vec3 | null {
    const way = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    const length = Math.hypot(way.x, way.y, way.z);
    if (length < 1e-9) return null;
    const direction = { x: way.x / length, y: way.y / length, z: way.z / length };
    let nearest = Infinity;
    for (const { state } of this.world.zombies.values()) {
      const { radius, hitRadius = radius, height } = ZOMBIES[state.kind];
      const reach = hitRadius + BOTTLE_RADIUS;
      if (distanceSquared(from, state) > (length + reach) ** 2) continue;
      const floor = floorHeight(state);
      const above = from.y - floor - height;
      if (above > 0 && distanceSquared(from, state) <= reach ** 2) {
        // Over its head, where a shot counts as touching. A bottle flies on unless it comes down on it.
        const down = direction.y < 0 ? above / -direction.y : Infinity;
        const top = { x: from.x + direction.x * down, z: from.z + direction.z * down };
        if (down <= length && distanceSquared(top, state) <= reach ** 2) {
          nearest = Math.min(nearest, down);
        }
        continue;
      }
      const hit = rayCylinder(from, direction, state, reach, height, floor);
      if (hit && hit.distance <= length) nearest = Math.min(nearest, hit.distance);
    }
    if (nearest === Infinity) return null;
    return {
      x: from.x + direction.x * nearest,
      y: from.y + direction.y * nearest,
      z: from.z + direction.z * nearest,
    };
  }

  private burn(): void {
    const damage = (MOLOTOV.damagePerSecond * BURN_MS) / 1000;
    const { sessions, departed, zombies } = this.world;
    const byUid = new Map([...sessions.values()].map((session) => [session.uid, session]));
    for (const zombie of [...zombies.values()]) {
      // One is enough: two fires in the same place are no hotter.
      const fire = [...this.fires.values()].find((other) => reaches(other, zombie.state));
      const thrower = fire && (byUid.get(fire.uid) ?? departed.get(fire.uid));
      if (thrower) this.zombies.damage(zombie, damage, thrower);
    }
  }
}

function reaches(fire: Fire, at: Point): boolean {
  return (
    distanceSquared(fire, at) <= MOLOTOV.radius ** 2 &&
    Math.abs(floorHeight(fire) - floorHeight(at)) <= SAME_FLOOR &&
    hasLineOfSight(fire, at, FLAME_HEIGHT)
  );
}

import {
  bodyOf,
  distanceSquared,
  driverOf,
  RAMMING,
  VEHICLES,
  ZOMBIES,
  type VehicleKind,
  type VehicleState,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';
import type { ZombieSystem } from '../zombies/ZombieSystem.js';
import type { VehicleSystem } from './VehicleSystem.js';

/** Hits come from this much further away than touching, because the dead are pushed aside as well. */
const MARGIN = 0.25;

/** What happens when a vehicle drives into the dead. */
export class RammingSystem {
  /** When each zombie can be hit again, by id. */
  private readonly nextHitAt = new Map<string, number>();
  /** The share of its speed that hits still have to leave a vehicle with. */
  private readonly slowing = new Map<VehicleKind, number>();

  constructor(
    private readonly world: World,
    private readonly vehicles: VehicleSystem,
    private readonly zombies: ZombieSystem,
  ) {}

  update(): void {
    const { state, sessions, now } = this.world;
    for (const [id, at] of this.nextHitAt) if (at <= now) this.nextHitAt.delete(id);
    for (const vehicle of state.vehicles.values()) {
      const driver = sessions.get(driverOf(state.players, vehicle.kind) ?? '');
      if (driver) this.hit(vehicle, driver);
      this.slowDown(vehicle);
    }
  }

  private slowDown(vehicle: VehicleState): void {
    const left = this.slowing.get(vehicle.kind);
    if (left === undefined) return;
    const now = Math.max(left, RAMMING.leastLeftPerTick);
    vehicle.speed *= now;
    if (now === left) this.slowing.delete(vehicle.kind);
    else this.slowing.set(vehicle.kind, left / now);
  }

  private hit(vehicle: VehicleState, driver: PlayerSession): void {
    const { kind } = vehicle;
    const body = bodyOf(kind, vehicle);
    for (const zombie of [...this.world.zombies.values()]) {
      const speed = Math.abs(vehicle.speed);
      if (speed <= RAMMING.from || vehicle.health <= 0) return;
      const { radius, health } = ZOMBIES[zombie.state.kind];
      const reach = radius + MARGIN;
      const touched = body.some(
        (circle) => distanceSquared(circle, zombie.state) < (circle.radius + reach) ** 2,
      );
      if (!touched || this.nextHitAt.has(zombie.id)) continue;
      this.nextHitAt.set(zombie.id, this.world.now + RAMMING.intervalMs);

      const killed = this.zombies.damage(zombie, speed * VEHICLES[kind].ramDamage, driver);
      if (killed) {
        driver.tally.zombiesKilled += 1;
        driver.state.kills += 1;
      }
      const left = health >= RAMMING.heavy ? RAMMING.speedLeftHeavy : RAMMING.speedLeft;
      this.slowing.set(kind, (this.slowing.get(kind) ?? 1) * left);
      this.vehicles.damage(kind, Math.max(RAMMING.leastCost, health * RAMMING.cost));
    }
  }
}

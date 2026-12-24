import {
  canThrow,
  countOf,
  distanceSquared,
  floorHeight,
  isDriver,
  landingSpot,
  rayCylinder,
  ServerMessage,
  stepFlight,
  throwFrom,
  THROWN_NOISE,
  thrownSound,
  ZOMBIES,
  type AttackPayload,
  type Flight,
  type ItemKind,
  type Point,
  type Vec3,
} from '@brownout/shared';
import { takeFromSlot, usableSlot } from '../inventory/bag.js';
import type { InventorySystem } from '../inventory/InventorySystem.js';
import type { OpeningSystem } from '../objectives/OpeningSystem.js';
import { stopReload, type PlayerSession } from '../players/PlayerSession.js';
import type { World, ZombieEntity } from '../rooms/World.js';
import type { ZombieSystem } from '../zombies/ZombieSystem.js';
import type { FireSystem } from './FireSystem.js';

/** What flies is easier to hit with than bullets. */
const THROWN_RADIUS = 0.1;

interface Thrown {
  readonly kind: ItemKind;
  /** Rounds inside a gun. */
  readonly loaded: number;
  readonly from: Point;
  readonly uid: string;
  flight: Flight;
}

interface ThrowSystems {
  readonly zombies: ZombieSystem;
  readonly fire: FireSystem;
  readonly openings: OpeningSystem;
  readonly inventory: InventorySystem;
}

/** Everything in the air, and what a player holds to throw next. */
export class ThrowSystem {
  private flying: Thrown[] = [];

  constructor(
    private readonly world: World,
    private readonly systems: ThrowSystems,
  ) {}

  /** Takes something from the bag in hand to throw it, or puts it away again. */
  ready(session: PlayerSession, index: number | null): void {
    const { state } = session;
    const kind = index === null ? '' : (usableSlot(state, index)?.kind ?? '');
    state.throwing = '';
    if (index === null || !canThrow(kind)) return;
    if (!this.world.isPlaying || state.status !== 'alive' || isDriver(state)) return;
    stopReload(session);
    session.throwSlot = index;
    state.throwing = kind;
  }

  /** Throws one piece of what is ready. */
  throwReady(session: PlayerSession, aim: AttackPayload): void {
    const { state } = session;
    const { throwing: kind, slots } = state;
    if (kind === '') return;
    // The bag may have been tidied in the meantime.
    const chosen = slots[session.throwSlot];
    const slot = chosen?.kind === kind ? chosen : [...slots].find((other) => other.kind === kind);
    if (!slot) {
      state.throwing = '';
      return;
    }
    const { loaded } = slot;
    takeFromSlot(slot, 1);
    if (countOf(state, kind) === 0) state.throwing = '';
    this.launch(session, aim, kind, loaded);
  }

  launch(
    { sessionId, uid, state }: PlayerSession,
    { yaw, pitch }: AttackPayload,
    kind: ItemKind,
    loaded = 0,
  ): void {
    const { x, y, z } = state;
    const flight = throwFrom({ x, y, z }, yaw, pitch);
    this.flying.push({ kind, loaded, flight, from: { x, z }, uid });
    this.world.emit({
      type: ServerMessage.ItemThrown,
      payload: { sessionId, kind, x, y, z, yaw, pitch },
    });
  }

  update(dt: number): void {
    for (const { state } of this.world.sessions.values()) {
      if (state.throwing === '') continue;
      const canHold = state.status === 'alive' && !isDriver(state);
      if (!canHold || countOf(state, state.throwing) === 0) state.throwing = '';
    }
    this.flying = this.flying.filter((thrown) => {
      const { flight, hit } = stepFlight(thrown.flight, dt, this.world.surroundings);
      const zombie = this.hitZombie(thrown.flight, hit ?? flight);
      if (hit && !zombie) this.shatter(thrown.flight, hit);
      thrown.flight = flight;
      const end = zombie?.at ?? hit;
      if (end) this.land(thrown, end, zombie?.zombie ?? null);
      return end === null;
    });
  }

  clear(): void {
    this.flying = [];
  }

  private land({ kind, loaded, from, uid }: Thrown, hit: Vec3, zombie: ZombieEntity | null): void {
    const { fire, inventory, zombies } = this.systems;
    const spot = landingSpot(from, hit, this.world.surroundings);
    if (kind === 'molotov') {
      fire.ignite(spot, uid);
      return;
    }
    const sound = thrownSound(kind);
    if (sound !== 'glass') inventory.putDown(spot, kind, 1, loaded);
    // It looks for whoever did that before it hears anything fall.
    if (zombie) zombies.lure(zombie, from);
    this.world.makeNoise(spot, THROWN_NOISE[sound]);
    const { x, y, z } = hit;
    this.world.emit({ type: ServerMessage.ItemLanded, payload: { kind, x, y, z } });
  }

  /** What ends at a window takes the glass with it. */
  private shatter(from: Vec3, to: Vec3): void {
    const way = wayOf(from, to);
    if (way) this.systems.openings.shatter(from, way.direction, way.length + THROWN_RADIUS);
  }

  /** The first zombie on the way, and where it is hit. */
  private hitZombie(from: Vec3, to: Vec3): { zombie: ZombieEntity; at: Vec3 } | null {
    const way = wayOf(from, to);
    if (!way) return null;
    const { direction, length } = way;
    let nearest = Infinity;
    let first: ZombieEntity | null = null;
    for (const zombie of this.world.zombies.values()) {
      const distance = distanceTo(zombie, from, direction, length);
      if (distance === null || distance >= nearest) continue;
      nearest = distance;
      first = zombie;
    }
    if (!first) return null;
    const at = {
      x: from.x + direction.x * nearest,
      y: from.y + direction.y * nearest,
      z: from.z + direction.z * nearest,
    };
    return { zombie: first, at };
  }
}

function wayOf(from: Vec3, to: Vec3): { readonly direction: Vec3; readonly length: number } | null {
  const way = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const length = Math.hypot(way.x, way.y, way.z);
  if (length < 1e-9) return null;
  return { direction: { x: way.x / length, y: way.y / length, z: way.z / length }, length };
}

/** How far along its way something thrown meets this zombie, or null if it does not. */
function distanceTo(
  { state }: ZombieEntity,
  from: Vec3,
  direction: Vec3,
  length: number,
): number | null {
  const { radius, hitRadius = radius, height } = ZOMBIES[state.kind];
  const reach = hitRadius + THROWN_RADIUS;
  if (distanceSquared(from, state) > (length + reach) ** 2) return null;
  const floor = floorHeight(state);
  const above = from.y - floor - height;
  if (above > 0 && distanceSquared(from, state) <= reach ** 2) {
    // Over its head, where a shot counts as touching. What is thrown flies on unless it comes down on it.
    const down = direction.y < 0 ? above / -direction.y : Infinity;
    const top = { x: from.x + direction.x * down, z: from.z + direction.z * down };
    return down <= length && distanceSquared(top, state) <= reach ** 2 ? down : null;
  }
  const hit = rayCylinder(from, direction, state, reach, height, floor);
  return hit && hit.distance <= length ? hit.distance : null;
}

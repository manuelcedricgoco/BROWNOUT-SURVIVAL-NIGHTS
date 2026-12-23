import {
  directionFromAngles,
  floorHeight,
  HEADSHOT_MULTIPLIER,
  heldWeapon,
  isDriver,
  PLAYER_EYE_HEIGHT,
  rayCylinder,
  raycastStructures,
  ServerMessage,
  WEAPONS,
  ZOMBIES,
  type AttackPayload,
  countOf,
  type WeaponId,
} from '@brownout/shared';
import { removeItem, takeFromSlot } from '../inventory/bag.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World, ZombieEntity } from '../rooms/World.js';
import type { ZombieSystem } from '../zombies/ZombieSystem.js';
import type { FireSystem } from './FireSystem.js';

/** Attacks are spaced by the client, so allow for messages arriving slightly bunched up. */
const COOLDOWN_TOLERANCE_MS = 60;
/** Hits above this fraction of a zombie's height count as headshots. */
const HEAD_FRACTION = 0.84;

/** A swing sweeps up and down, so it also reaches crawlers without aiming at the ground. */
const MELEE_SWEEP_HEIGHT = 2.2;

export class CombatSystem {
  constructor(
    private readonly world: World,
    private readonly zombies: ZombieSystem,
    private readonly fire: FireSystem,
  ) {}

  update(): void {
    for (const session of this.world.sessions.values()) {
      this.updateReload(session);
    }
  }

  /** The client sends only where it aims. Position, ammunition and hits are decided here. */
  attack(session: PlayerSession, aim: AttackPayload): void {
    const { state } = session;
    const { now } = this.world;
    if (!this.world.isPlaying || state.status !== 'alive' || state.reloading) return;
    if (isDriver(state)) return;
    if (now + COOLDOWN_TOLERANCE_MS < session.nextAttackAt) return;

    const id = heldWeapon(state);
    const weapon = WEAPONS[id];
    const held = state.slots[state.activeSlot];
    if (weapon.ammo) {
      if (!held || held.loaded < 1) return;
      held.loaded -= 1;
    } else if (weapon.thrown) {
      if (!held) return;
      takeFromSlot(held, 1);
      this.fire.throw(session, aim);
    }
    // Measured from the previous slot, so the tolerance cannot add up to a faster rate of fire.
    session.nextAttackAt = Math.max(now, session.nextAttackAt) + weapon.cooldownMs;

    this.world.makeNoise(state, weapon.noise);

    let hit = false;
    const rays = weapon.thrown ? 0 : weapon.pellets;
    for (let pellet = 0; pellet < rays; pellet += 1) {
      const yaw = aim.yaw + this.randomSpread(weapon.spread);
      const pitch = aim.pitch + this.randomSpread(weapon.spread);
      const target = this.findTarget(session, id, yaw, pitch);
      if (!target) continue;
      hit = true;
      const damage = weapon.damage * (target.headshot ? HEADSHOT_MULTIPLIER : 1);
      this.zombies.damage(target.zombie, damage, session);
    }
    this.world.emit({
      type: ServerMessage.AttackPerformed,
      payload: { sessionId: session.sessionId, weapon: id, hit },
    });
  }

  reload(session: PlayerSession): void {
    const { state } = session;
    if (state.status !== 'alive' || state.reloading || isDriver(state)) return;
    const id = heldWeapon(state);
    const { ammo, magazineSize, reloadMs } = WEAPONS[id];
    const gun = state.slots[state.activeSlot];
    if (!ammo || !gun || gun.loaded >= magazineSize || countOf(state, ammo) < 1) return;
    session.reload = { slot: state.activeSlot, weapon: id, doneAt: this.world.now + reloadMs };
    state.reloading = true;
  }

  /** The rounds stay in the bag until the end, so stopping halfway costs nothing. */
  private updateReload(session: PlayerSession): void {
    const { reload, state } = session;
    if (!reload) return;
    const inHand = state.activeSlot === reload.slot && heldWeapon(state) === reload.weapon;
    const stopped = state.status !== 'alive' || !inHand;
    if (!stopped && this.world.now < reload.doneAt) return;
    session.reload = null;
    state.reloading = false;
    const { ammo, magazineSize } = WEAPONS[reload.weapon];
    const gun = state.slots[reload.slot];
    if (stopped || !ammo || !gun) return;
    gun.loaded += removeItem(state, ammo, magazineSize - gun.loaded);
  }

  private findTarget(
    session: PlayerSession,
    id: WeaponId,
    yaw: number,
    pitch: number,
  ): { zombie: ZombieEntity; headshot: boolean } | null {
    const { state } = session;
    const weapon = WEAPONS[id];
    const origin = { x: state.x, y: state.y + PLAYER_EYE_HEIGHT, z: state.z };
    const direction = directionFromAngles(yaw, pitch);

    // Walls stop bullets, so nothing beyond the first structure can be hit.
    let nearest = raycastStructures(origin, direction, weapon.range);
    let result: { zombie: ZombieEntity; headshot: boolean } | null = null;
    for (const zombie of this.world.zombies.values()) {
      const { radius, hitRadius = radius, height } = ZOMBIES[zombie.state.kind];
      const hit = rayCylinder(
        origin,
        direction,
        zombie.state,
        hitRadius + weapon.hitPadding,
        weapon.ammo ? height : MELEE_SWEEP_HEIGHT,
        floorHeight(zombie.state),
      );
      if (!hit || hit.distance > nearest) continue;
      nearest = hit.distance;
      result = { zombie, headshot: hit.height >= height * HEAD_FRACTION && hit.height <= height };
    }
    return result;
  }

  private randomSpread(spread: number): number {
    return (this.world.random() * 2 - 1) * spread;
  }
}

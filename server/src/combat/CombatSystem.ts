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
  THROW,
  WEAPONS,
  ZOMBIES,
  type AttackPayload,
  countOf,
  type Structure,
  type WeaponId,
} from '@brownout/shared';
import { removeItem, takeFromSlot } from '../inventory/bag.js';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World, ZombieEntity } from '../rooms/World.js';
import type { ZombieSystem } from '../zombies/ZombieSystem.js';
import type { GatheringSystem } from '../objectives/GatheringSystem.js';
import type { OpeningSystem } from '../objectives/OpeningSystem.js';
import type { ThrowSystem } from './ThrowSystem.js';

/** Attacks are spaced by the client, so allow for messages arriving slightly bunched up. */
const COOLDOWN_TOLERANCE_MS = 60;
/** Hits above this fraction of a zombie's height count as headshots. */
const HEAD_FRACTION = 0.84;

/** A swing sweeps up and down, so it also reaches crawlers without aiming at the ground. */
const MELEE_SWEEP_HEIGHT = 2.2;

/** What one can hit something through: a fence, but not a window. */
function isNoGlass({ seeThrough, kind }: Structure): boolean {
  return seeThrough === true && kind !== 'window';
}

export class CombatSystem {
  constructor(
    private readonly world: World,
    private readonly zombies: ZombieSystem,
    private readonly throwing: ThrowSystem,
    private readonly openings: OpeningSystem,
    private readonly gathering: GatheringSystem,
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
    if (isDriver(state) || state.climbing) return;
    if (now + COOLDOWN_TOLERANCE_MS < session.nextAttackAt) return;
    if (state.throwing !== '') {
      session.nextAttackAt = Math.max(now, session.nextAttackAt) + THROW.cooldownMs;
      this.throwing.throwReady(session, aim);
      return;
    }

    const id = heldWeapon(state);
    const weapon = WEAPONS[id];
    const held = state.slots[state.activeSlot];
    if (weapon.ammo) {
      if (!held || held.loaded < 1) return;
      held.loaded -= 1;
    } else if (weapon.thrown) {
      if (!held) return;
      takeFromSlot(held, 1);
      this.throwing.launch(session, aim, 'molotov');
    }
    // Measured from the previous slot, so the tolerance cannot add up to a faster rate of fire.
    session.nextAttackAt = Math.max(now, session.nextAttackAt) + weapon.cooldownMs;

    this.world.makeNoise(state, weapon.noise, session);

    let hit = false;
    let wood = false;
    const rays = weapon.thrown ? 0 : weapon.pellets;
    for (let pellet = 0; pellet < rays; pellet += 1) {
      const yaw = aim.yaw + this.randomSpread(weapon.spread);
      const pitch = aim.pitch + this.randomSpread(weapon.spread);
      const target = this.findTarget(session, id, yaw, pitch);
      if (!target.zombie) {
        wood ||= this.strikeTree(session, id, yaw, pitch);
        continue;
      }
      hit = true;
      const damage = weapon.damage * (target.headshot ? HEADSHOT_MULTIPLIER : 1);
      this.zombies.damage(target.zombie, damage, session);
    }
    this.world.emit({
      type: ServerMessage.AttackPerformed,
      payload: { sessionId: session.sessionId, weapon: id, hit, ...(wood ? { wood } : {}) },
    });
  }

  private strikeTree(session: PlayerSession, id: WeaponId, yaw: number, pitch: number): boolean {
    const { x, y, z } = session.state;
    const { ammo, range } = WEAPONS[id];
    if (ammo) return false;
    const origin = { x, y: y + PLAYER_EYE_HEIGHT, z };
    const direction = directionFromAngles(yaw, pitch);
    return this.gathering.chop(session, { origin, direction, reach: range }, id);
  }

  reload(session: PlayerSession): void {
    const { state } = session;
    if (state.status !== 'alive' || state.reloading || isDriver(state)) return;
    if (state.climbing) return;
    state.throwing = '';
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
    const stopped = state.status !== 'alive' || state.climbing || !inHand;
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
  ): { zombie: ZombieEntity | null; headshot: boolean } {
    const { state } = session;
    const weapon = WEAPONS[id];
    const origin = { x: state.x, y: state.y + PLAYER_EYE_HEIGHT, z: state.z };
    const direction = directionFromAngles(yaw, pitch);

    // Walls stop bullets, so nothing beyond the first structure can be hit.
    const { surroundings } = this.world;
    // Bullets go on through a window, but a blade stops at the glass.
    let nearest = weapon.ammo
      ? raycastStructures(origin, direction, weapon.range, surroundings)
      : raycastStructures(origin, direction, weapon.range, surroundings, isNoGlass);
    const reach = nearest;
    let result: { zombie: ZombieEntity | null; headshot: boolean } = {
      zombie: null,
      headshot: false,
    };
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
    this.openings.shatter(origin, direction, result.zombie ? nearest : reach);
    return result;
  }

  private randomSpread(spread: number): number {
    return (this.world.random() * 2 - 1) * spread;
  }
}

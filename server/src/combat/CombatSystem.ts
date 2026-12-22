import {
  directionFromAngles,
  HEADSHOT_MULTIPLIER,
  NOISE,
  PLAYER_EYE_HEIGHT,
  rayCylinder,
  raycastStructures,
  ServerMessage,
  WEAPONS,
  ZOMBIES,
  type AttackPayload,
  type PlayerState,
  type WeaponId,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World, ZombieEntity } from '../rooms/World.js';
import type { ZombieSystem } from '../zombies/ZombieSystem.js';

/** Attacks are spaced by the client, so allow for messages arriving slightly bunched up. */
const COOLDOWN_TOLERANCE_MS = 60;
/** Hits above this fraction of a zombie's height count as headshots. */
const HEAD_FRACTION = 0.84;

/** A swing sweeps up and down, so it also reaches crawlers without aiming at the ground. */
const MELEE_SWEEP_HEIGHT = 2.2;

type Firearm = Exclude<WeaponId, 'bolo'>;

const AMMO = {
  pistol: { magazine: 'pistolMagazine', reserve: 'pistolAmmo' },
  shotgun: { magazine: 'shotgunMagazine', reserve: 'shotgunAmmo' },
} as const satisfies Record<
  Firearm,
  { magazine: keyof PlayerState; reserve: keyof PlayerState['inventory'] }
>;

export class CombatSystem {
  constructor(
    private readonly world: World,
    private readonly zombies: ZombieSystem,
  ) {}

  update(): void {
    for (const session of this.world.sessions.values()) {
      if (session.state.reloading && this.world.now >= session.reloadDoneAt) {
        this.finishReload(session.state);
      }
    }
  }

  /** The client sends only where it aims. Position, ammunition and hits are decided here. */
  attack(session: PlayerSession, aim: AttackPayload): void {
    const { state } = session;
    const { now } = this.world;
    if (!this.world.isPlaying || state.status !== 'alive' || state.reloading) return;
    if (now + COOLDOWN_TOLERANCE_MS < session.nextAttackAt) return;

    const weapon = WEAPONS[state.weapon];
    if (state.weapon !== 'bolo') {
      const { magazine } = AMMO[state.weapon];
      if (state[magazine] < 1) return;
      state[magazine] -= 1;
    }
    // Measured from the previous slot, so the tolerance cannot add up to a faster rate of fire.
    session.nextAttackAt = Math.max(now, session.nextAttackAt) + weapon.cooldownMs;

    this.world.makeNoise(state, state.weapon === 'bolo' ? NOISE.melee : NOISE[state.weapon]);

    let hit = false;
    for (let pellet = 0; pellet < weapon.pellets; pellet += 1) {
      const yaw = aim.yaw + this.randomSpread(weapon.spread);
      const pitch = aim.pitch + this.randomSpread(weapon.spread);
      const target = this.findTarget(session, yaw, pitch);
      if (!target) continue;
      hit = true;
      const damage = weapon.damage * (target.headshot ? HEADSHOT_MULTIPLIER : 1);
      if (this.zombies.damage(target.zombie, damage, session)) {
        session.tally.zombiesKilled += 1;
        state.kills += 1;
      }
    }
    this.world.emit({
      type: ServerMessage.AttackPerformed,
      payload: { sessionId: session.sessionId, weapon: state.weapon, hit },
    });
  }

  reload(session: PlayerSession): void {
    const { state } = session;
    if (state.status !== 'alive' || state.reloading || state.weapon === 'bolo') return;
    const { magazine, reserve } = AMMO[state.weapon];
    const weapon = WEAPONS[state.weapon];
    if (state[magazine] >= weapon.magazineSize || state.inventory[reserve] < 1) return;
    state.reloading = true;
    session.reloadDoneAt = this.world.now + weapon.reloadMs;
  }

  selectWeapon(session: PlayerSession, weapon: WeaponId): void {
    const { state } = session;
    if (state.status !== 'alive' || state.weapon === weapon) return;
    if (weapon === 'shotgun' && state.inventory.shotgun < 1) return;
    state.weapon = weapon;
    state.reloading = false;
  }

  private finishReload(state: PlayerState): void {
    state.reloading = false;
    if (state.weapon === 'bolo') return;
    const { magazine, reserve } = AMMO[state.weapon];
    const space = WEAPONS[state.weapon].magazineSize - state[magazine];
    const loaded = Math.min(space, state.inventory[reserve]);
    state[magazine] += loaded;
    state.inventory[reserve] -= loaded;
  }

  private findTarget(
    session: PlayerSession,
    yaw: number,
    pitch: number,
  ): { zombie: ZombieEntity; headshot: boolean } | null {
    const { state } = session;
    const weapon = WEAPONS[state.weapon];
    const origin = { x: state.x, y: state.y + PLAYER_EYE_HEIGHT, z: state.z };
    const direction = directionFromAngles(yaw, pitch);

    // Walls stop bullets, so nothing beyond the first structure can be hit.
    let nearest = raycastStructures(origin, direction, weapon.range);
    let result: { zombie: ZombieEntity; headshot: boolean } | null = null;
    for (const zombie of this.world.zombies.values()) {
      const { radius, height } = ZOMBIES[zombie.state.kind];
      const hit = rayCylinder(
        origin,
        direction,
        zombie.state,
        radius + weapon.hitPadding,
        state.weapon === 'bolo' ? MELEE_SWEEP_HEIGHT : height,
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

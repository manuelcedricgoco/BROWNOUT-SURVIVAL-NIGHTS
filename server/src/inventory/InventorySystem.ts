import {
  directionFromAngles,
  distanceToStructure,
  fitsBackpack,
  heldWeapon,
  INTERACT_RANGE,
  isBackpack,
  isClothing,
  isConsumable,
  isVest,
  isWeaponItem,
  ITEM_SPAWNS,
  ITEMS,
  ItemState,
  QUICK_SLOTS,
  resolveCircle,
  roomFor,
  ServerMessage,
  STASH,
  wearsOnPickUp,
  WEAPONS,
  type ItemKind,
  type ItemSpawn,
  type NightDefinition,
  type Point,
  type RemovablePlace,
  type Slot,
} from '@brownout/shared';
import type { PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';
import type { SurvivalSystem } from '../survival/SurvivalSystem.js';
import { addItem, clearSlot, moveSlot, takeFromSlot, usableSlot } from './bag.js';

const DROP_DISTANCE = 0.9;
/** Time to let go of the button, or the player would pocket the backpack they just took off. */
const AFTER_BACKPACK_MS = 1500;

/** Places supplies around town, and moves items between the ground, players and the stash. */
export class InventorySystem {
  /** Items placed by the game, as opposed to dropped by a player. */
  private readonly placed = new Set<string>();

  constructor(
    private readonly world: World,
    private readonly survival: SurvivalSystem,
  ) {}

  /** Replaces the supplies nobody took with a fresh set. What players dropped stays. */
  stock(night: NightDefinition): void {
    const { state, sessions, random } = this.world;
    for (const id of this.placed) state.items.delete(id);
    this.placed.clear();

    const free = shuffle(ITEM_SPAWNS, random);
    for (const [kind, quantity] of planSupplies(night, sessions.size)) {
      const index = this.choosePoint(free, kind);
      const [point] = free.splice(index, 1);
      if (!point) return;
      this.placed.add(this.putDown(point, kind, quantity));
    }
  }

  /** Takes as much of an item on the ground as fits, or puts it on. */
  pickUp(session: PlayerSession, itemId: string): void {
    const { items } = this.world.state;
    const { state } = session;
    const item = items.get(itemId);
    if (!item) return;
    const { kind } = item;
    const worn = wearsOnPickUp(state, kind);
    const taken = worn ? 1 : addItem(state, kind, item.quantity, item.loaded);
    if (taken < 1) return;
    if (worn) {
      if (isBackpack(kind)) {
        this.putDown(item, state.backpack, 1);
        session.nextPickUpAt = this.world.now + AFTER_BACKPACK_MS;
      }
      this.wear(session, kind);
    }
    item.quantity -= taken;
    if (item.quantity === 0) {
      items.delete(itemId);
      this.placed.delete(itemId);
    }
    this.world.emit({
      type: ServerMessage.ItemPickedUp,
      payload: { kind, quantity: taken },
      to: session.sessionId,
    });
  }

  /** What tapping a slot does: hold, consume or wear what is in it. */
  use(session: PlayerSession, index: number): void {
    const { state } = session;
    const slot = this.slotOf(session, index);
    if (!slot || slot.kind === '') return;
    const { kind } = slot;
    if (isWeaponItem(kind)) {
      if (index < QUICK_SLOTS) state.activeSlot = index;
      else moveSlot(state, index, state.activeSlot);
    } else if (isConsumable(kind)) {
      if (this.survival.consume(session, kind)) takeFromSlot(slot, 1);
    } else if (isBackpack(kind) || isVest(kind) || isClothing(kind)) {
      if (isBackpack(kind) && !fitsBackpack(state, kind)) return;
      const before = this.wear(session, kind);
      if (before) slot.kind = before;
      else clearSlot(slot);
    }
  }

  move(session: PlayerSession, from: number, to: number): void {
    const { state } = session;
    if (!this.slotOf(session, from)) return;
    const { activeSlot } = state;
    const armed = heldWeapon(state) !== 'fists';
    if (!moveSlot(state, from, to) || !armed) return;
    // Rearranging quick slots does not put away the weapon in hand.
    if (from === activeSlot && to < QUICK_SLOTS) state.activeSlot = to;
    if (to === activeSlot && from < QUICK_SLOTS) state.activeSlot = from;
  }

  /** Puts one bundle on the ground in front of the player. */
  drop(session: PlayerSession, index: number): void {
    const { state } = session;
    const slot = this.slotOf(session, index);
    if (!slot || slot.kind === '') return;
    const { kind, loaded } = slot;
    const quantity = takeFromSlot(slot, ITEMS[kind].bundle);
    const forward = directionFromAngles(state.yaw, 0);
    const point = resolveCircle(
      { x: state.x + forward.x * DROP_DISTANCE, z: state.z + forward.z * DROP_DISTANCE },
      0.3,
    );
    this.putDown(point, kind, quantity, loaded);
  }

  /** Moves a whole slot into the safehouse stash. The rounds in a gun go in as ammunition. */
  store(session: PlayerSession, index: number): void {
    const slot = this.slotOf(session, index);
    if (!slot || slot.kind === '' || !isAtStash(session.state)) return;
    this.addToStash(slot.kind, slot.quantity);
    if (isWeaponItem(slot.kind)) {
      const { ammo } = WEAPONS[slot.kind];
      if (ammo && slot.loaded > 0) this.addToStash(ammo, slot.loaded);
    }
    clearSlot(slot);
  }

  /** Takes one bundle out of the safehouse stash. */
  take(session: PlayerSession, kind: ItemKind): void {
    const { stash } = this.world.state;
    const stored = stash.get(kind) ?? 0;
    if (!this.canAct(session) || !isAtStash(session.state) || stored < 1) return;
    const taken = addItem(session.state, kind, Math.min(ITEMS[kind].bundle, stored));
    if (taken === stored) stash.delete(kind);
    else stash.set(kind, stored - taken);
  }

  takeOff(session: PlayerSession, place: RemovablePlace): void {
    const { state } = session;
    const kind = state[place];
    if (!this.canAct(session) || kind === '' || roomFor(state, kind) < 1) return;
    addItem(state, kind, 1);
    state[place] = '';
  }

  /** Puts something on and returns what was worn there before. */
  private wear({ state }: PlayerSession, kind: ItemKind): ItemKind | '' {
    let before: ItemKind | '' = '';
    if (isBackpack(kind)) {
      before = state.backpack;
      state.backpack = kind;
    } else if (isVest(kind)) {
      before = state.vest;
      state.vest = kind;
    } else if (isClothing(kind)) {
      before = state.clothing;
      state.clothing = kind;
    }
    return before;
  }

  private canAct({ state }: PlayerSession): boolean {
    return this.world.isPlaying && state.status === 'alive';
  }

  private slotOf(session: PlayerSession, index: number): Slot | null {
    return this.canAct(session) ? usableSlot(session.state, index) : null;
  }

  private addToStash(kind: ItemKind, quantity: number): void {
    const { stash } = this.world.state;
    stash.set(kind, (stash.get(kind) ?? 0) + quantity);
  }

  private putDown({ x, z }: Point, kind: ItemKind, quantity: number, loaded = 0): string {
    const id = this.world.createId();
    this.world.state.items.set(id, new ItemState({ kind, quantity, loaded, x, z }));
    return id;
  }

  /** Usually somewhere the item makes sense, but not always, so searching stays interesting. */
  private choosePoint(free: readonly ItemSpawn[], kind: ItemKind): number {
    for (const area of ITEMS[kind].areas) {
      const index = free.findIndex((point) => point.area === area);
      if (index >= 0 && this.world.random() < 0.6) return index;
    }
    return 0;
  }
}

function isAtStash(at: Point): boolean {
  return distanceToStructure(at, STASH) <= INTERACT_RANGE;
}

/** What to place for one day, most important first. */
function planSupplies(night: NightDefinition, players: number): [ItemKind, number][] {
  // Larger teams find bigger piles, because there are only so many places to look.
  const pile = players > 4 ? 2 : 1;
  const piles = (kind: ItemKind, count: number, size = pile): [ItemKind, number][] =>
    Array.from({ length: Math.ceil(count / size) }, () => [kind, size * ITEMS[kind].bundle]);

  return [
    // One spare of each, so a missed one does not fail the objective.
    ...piles('fuel', night.fuelRequired + 1, 1),
    ...piles('scrap', night.scrapRequired + 1, 1),
    ...piles('water', players + 1),
    ...piles('sardines', players + 1),
    ...piles('firstAidKit', 1 + Math.ceil(players / 2)),
    ...piles('pistolAmmo', 2 + Math.floor(night.night / 3) + Math.floor(players * 0.8)),
    ...piles('wood', 3 + Math.floor(night.night / 2) + Math.floor(players / 2)),
    ...piles('battery', 1 + Math.ceil(players / 3)),
    ...(night.night >= 2 ? [...piles('shotgun', 1, 1), ...piles('shotgunAmmo', 2 * pile)] : []),
  ];
}

function shuffle<T>(values: readonly T[], random: () => number): T[] {
  return values
    .map((value) => ({ value, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ value }) => value);
}

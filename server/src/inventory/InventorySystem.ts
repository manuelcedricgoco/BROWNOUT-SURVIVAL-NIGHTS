import {
  directionFromAngles,
  fitsBackpack,
  floorHeight,
  heldWeapon,
  isBackpack,
  isClothing,
  isConsumable,
  isKey,
  isVest,
  isTownArea,
  isWeaponItem,
  ITEM_KINDS,
  ITEM_SPAWNS,
  ITEMS,
  ItemState,
  QUICK_SLOTS,
  raycastStructures,
  resolveCircle,
  roomFor,
  roomInTrunk,
  ServerMessage,
  storageAt,
  wearsOnPickUp,
  VEHICLE_KINDS,
  VEHICLES,
  type ItemKind,
  type ItemSpawn,
  type NightDefinition,
  type Point,
  type RemovablePlace,
  type Slot,
} from '@brownout/shared';
import { stopReload, type PlayerSession } from '../players/PlayerSession.js';
import type { World } from '../rooms/World.js';
import type { SurvivalSystem } from '../survival/SurvivalSystem.js';
import { addItem, clearSlot, moveSlot, takeFromSlot, usableSlot } from './bag.js';
import { put, takeOut, type Stored } from './storage.js';
import { ammoFor, planSupplies, type Supply } from './supplies.js';

const DROP_DISTANCE = 0.9;
/** Time to let go of the button, or the player would pocket the backpack they just took off. */
const AFTER_BACKPACK_MS = 1500;

/** Places supplies around town, and moves items between the ground, players, the stash and trunks. */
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

    this.layOut([
      ...this.missingKeys(),
      ...planSupplies(night, sessions.size, this.gunsOwned(), random),
    ]);
  }

  /** Puts each of these somewhere in its place. What finds no free spot there is left out. */
  layOut(supplies: readonly Supply[]): void {
    const free = new Map<Supply['place'], ItemSpawn[]>();
    for (const spot of shuffle(ITEM_SPAWNS, this.world.random)) {
      const place = isTownArea(spot.area) ? 'town' : spot.area;
      free.set(place, [...(free.get(place) ?? []), spot]);
    }
    for (const { kind, quantity, place } of supplies) {
      const spots = free.get(place) ?? [];
      const [spot] = spots.splice(this.choosePoint(spots, kind), 1);
      if (!spot) continue;
      const id = this.putDown(spot, kind, quantity);
      // Keys wait where they are until someone finds them.
      if (!isKey(kind)) this.placed.add(id);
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
      else if (moveSlot(state, index, state.activeSlot)) stopReload(session);
    } else if (isConsumable(kind)) {
      if (!this.survival.consume(session, kind)) return;
      takeFromSlot(slot, 1);
      if (kind === 'water') this.keepBottle(session, slot);
    } else if (isBackpack(kind) || isVest(kind) || isClothing(kind)) {
      if (isBackpack(kind) && !fitsBackpack(state, kind)) return;
      const before = this.wear(session, kind);
      if (before) slot.kind = before;
      else clearSlot(slot);
    }
  }

  /** Fills all empty bottles. Full ones stack just as high, so each stack stays where it is. */
  refill({ state }: PlayerSession): void {
    state.slots.forEach((slot) => {
      if (slot.kind === 'emptyBottle') slot.kind = 'water';
    });
  }

  move(session: PlayerSession, from: number, to: number): void {
    const { state } = session;
    if (!this.slotOf(session, from)) return;
    const { activeSlot } = state;
    const armed = heldWeapon(state) !== 'fists';
    if (!moveSlot(state, from, to)) return;
    if (from === activeSlot || to === activeSlot) stopReload(session);
    if (!armed) return;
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
    // Not through a wall, where nobody could pick it up again.
    const floor = floorHeight(state);
    const eye = { x: state.x, y: floor + 1, z: state.z };
    const distance = Math.max(0, raycastStructures(eye, forward, DROP_DISTANCE + 0.3) - 0.3);
    const point = resolveCircle(
      { x: state.x + forward.x * distance, z: state.z + forward.z * distance },
      0.3,
      undefined,
      floor,
    );
    this.putDown(point, kind, quantity, loaded);
    if (index === state.activeSlot) stopReload(session);
  }

  /**
   * Moves a slot into the stash or trunk the player stands at, or as much of it as fits. The rounds in a
   * gun go in as ammunition, or it stays in the bag.
   */
  store(session: PlayerSession, index: number): void {
    const slot = this.slotOf(session, index);
    const storage = this.storageOf(session);
    if (!slot || slot.kind === '' || !storage) return;
    const { kind, loaded } = slot;
    const quantity = Math.min(slot.quantity, storage.roomFor(kind));
    if (quantity < 1) return;
    put(storage.items, kind, quantity);
    const ammo = ammoFor(kind);
    if (ammo && loaded > 0) {
      if (storage.roomFor(ammo) < loaded) {
        takeOut(storage.items, kind, quantity);
        return;
      }
      put(storage.items, ammo, loaded);
    }
    takeFromSlot(slot, quantity);
    if (index === session.state.activeSlot) stopReload(session);
  }

  /** Takes one bundle out of the stash or trunk the player stands at. */
  take(session: PlayerSession, kind: ItemKind): void {
    const storage = this.canAct(session) ? this.storageOf(session) : null;
    const stored = storage?.items.get(kind) ?? 0;
    if (!storage || stored < 1) return;
    const taken = addItem(session.state, kind, Math.min(ITEMS[kind].bundle, stored));
    takeOut(storage.items, kind, taken);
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

  /** Puts down the keys of someone who leaves the match. */
  leaveKeys({ state }: PlayerSession): void {
    state.slots.forEach((slot) => {
      if (slot.kind === '' || !isKey(slot.kind)) return;
      this.putDown(state, slot.kind, 1);
      clearSlot(slot);
    });
  }

  /** Keys of locked vehicles that nobody has and that lie nowhere, each with a place to put it. */
  private missingKeys(): Supply[] {
    const { sessions, state, random } = this.world;
    const present = new Set<string>(state.stash.keys());
    state.items.forEach(({ kind }) => present.add(kind));
    state.vehicles.forEach(({ trunk }) => trunk.forEach((_, kind) => present.add(kind)));
    for (const session of sessions.values()) {
      session.state.slots.forEach(({ kind }) => present.add(kind));
    }
    return VEHICLE_KINDS.filter((kind) => {
      return state.vehicles.get(kind)?.locked === true && !present.has(VEHICLES[kind].key);
    }).map((kind) => {
      const { key, keyPlaces } = VEHICLES[kind];
      const place = keyPlaces[Math.floor(random() * keyPlaces.length)] ?? 'town';
      return { kind: key, quantity: 1, place };
    });
  }

  /** Guns in anyone's bag, in the stash or in a trunk. */
  private gunsOwned(): Set<ItemKind> {
    const { sessions, state } = this.world;
    const kinds = new Set<string>(state.stash.keys());
    state.vehicles.forEach(({ trunk }) => trunk.forEach((_, kind) => kinds.add(kind)));
    for (const session of sessions.values()) {
      session.state.slots.forEach(({ kind }) => kinds.add(kind));
    }
    return new Set(ITEM_KINDS.filter((kind) => kinds.has(kind) && ammoFor(kind) !== null));
  }

  private canAct({ state }: PlayerSession): boolean {
    return this.world.isPlaying && state.status === 'alive';
  }

  private slotOf(session: PlayerSession, index: number): Slot | null {
    return this.canAct(session) ? usableSlot(session.state, index) : null;
  }

  /** What a player can put things into right now. The stash has no limit. */
  private storageOf({
    state,
  }: PlayerSession): { items: Stored; roomFor: (kind: ItemKind) => number } | null {
    const { stash, vehicles } = this.world.state;
    const at = storageAt(this.world.state, state);
    if (at?.type === 'stash') return { items: stash, roomFor: () => Infinity };
    const vehicle = at && vehicles.get(at.id);
    if (!vehicle) return null;
    const { kind, trunk } = vehicle;
    return { items: trunk, roomFor: (item) => roomInTrunk(kind, trunk, item) };
  }

  private putDown({ x, z }: Point, kind: ItemKind, quantity: number, loaded = 0): string {
    const id = this.world.createId();
    this.world.state.items.set(id, new ItemState({ kind, quantity, loaded, x, z }));
    return id;
  }

  /** An empty bottle stays where the last full one was, or goes wherever there is room. */
  private keepBottle({ state }: PlayerSession, slot: Slot): void {
    if (slot.kind === '') {
      slot.kind = 'emptyBottle';
      slot.quantity = 1;
    } else if (addItem(state, 'emptyBottle', 1) === 0) {
      this.putDown(state, 'emptyBottle', 1);
    }
  }

  /** Usually somewhere the item makes sense, but not always, so searching stays interesting. */
  private choosePoint(free: readonly ItemSpawn[], kind: ItemKind): number {
    for (const area of ITEMS[kind].areas) {
      const index = free.findIndex((point) => point.area === area);
      if (index >= 0 && (isKey(kind) || this.world.random() < 0.6)) return index;
    }
    return 0;
  }
}

function shuffle<T>(values: readonly T[], random: () => number): T[] {
  return values
    .map((value) => ({ value, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ value }) => value);
}

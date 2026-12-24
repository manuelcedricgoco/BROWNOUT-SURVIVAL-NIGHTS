import {
  canThrow,
  fitsBackpack,
  heldWeapon,
  isBackpack,
  isDriver,
  ITEM_KINDS,
  ITEMS,
  MAX_SLOTS,
  QUICK_SLOTS,
  roomFor,
  slotCount,
  type ItemKind,
  type PlayerState,
  type RemovablePlace,
  type SurvivalState,
} from '@brownout/shared';
import type { ItemIcons } from '../environment/ItemIcons';
import { storageFor, type Storage } from '../inventory/storage';
import { describeSlot, slotActionLabel } from '../inventory/weapons';
import { el, setText } from './dom';
import { icon, iconButton, setIcon, type IconName } from './icons';
import { ItemPicture } from './ItemPicture';
import { createSlotView, type SlotView } from './SlotView';

export const BACKPACK_TOO_SMALL = 'Your things do not fit in that backpack.';

export interface InventoryCallbacks {
  use: (slot: number) => void;
  move: (from: number, to: number) => void;
  drop: (slot: number) => void;
  /** Takes it in hand, to be thrown with the attack button. */
  throw: (slot: number) => void;
  store: (slot: number) => void;
  take: (item: ItemKind) => void;
  takeAll: () => void;
  takeOff: (place: RemovablePlace) => void;
  /** Goes on to the list of what can be built. */
  build: () => void;
  close: () => void;
}

interface StashEntry {
  /** A tap takes it. */
  readonly root: HTMLButtonElement;
  readonly count: HTMLElement;
}

/** What each way of using something looks like. */
const USES: Readonly<Record<NonNullable<ReturnType<typeof slotActionLabel>>, IconName>> = {
  Hold: 'hand',
  Eat: 'hunger',
  Drink: 'drink',
  Use: 'heal',
  Wear: 'wear',
};

/** The whole bag, what is worn, and the team stash or the trunk that the player stands at. */
export class InventoryPanel {
  readonly root: HTMLElement;
  private readonly slots: readonly SlotView[];
  private readonly wornBackpack: SlotView;
  private readonly worn: Readonly<Record<RemovablePlace, SlotView>>;
  private readonly detail = el('p', { class: 'inventory-detail', attributes: { role: 'status' } });
  private readonly useButton = iconButton('hand', 'Use', () => this.useSelected(), 'primary');
  private readonly storeButton = iconButton('store', 'Store', () =>
    this.withSlot(this.callbacks.store),
  );
  private readonly dropButton = iconButton('drop', 'Drop', () =>
    this.withSlot(this.callbacks.drop),
  );
  private readonly throwButton = iconButton('throw', 'Throw', () =>
    this.withSlot(this.callbacks.throw),
  );
  private readonly storageTitle = el('h3');
  private readonly storageUse = el('span', { class: 'muted' });
  private readonly takeAllButton = iconButton('takeAll', 'Take all that fits', () =>
    this.callbacks.takeAll(),
  );
  private readonly stashList = el('div', { class: 'stash' });
  private readonly empty = el('p', { class: 'muted', text: 'Empty' });
  private readonly storage = el('div', { class: 'inventory-storage' }, [
    el('div', { class: 'inventory-storage-head' }, [
      this.storageTitle,
      this.storageUse,
      this.takeAllButton,
    ]),
    this.empty,
    this.stashList,
  ]);
  private readonly stash = new Map<ItemKind, StashEntry>();
  /** A slot, something worn, or nothing. */
  private selected: number | RemovablePlace | null = null;
  private selectedKind: ItemKind | '' = '';
  private player: PlayerState | null = null;

  constructor(
    private readonly icons: ItemIcons,
    private readonly callbacks: InventoryCallbacks,
  ) {
    this.slots = Array.from({ length: MAX_SLOTS }, (_, index) => {
      const quick = index < QUICK_SLOTS;
      const number = String(quick ? index + 1 : index + 1 - QUICK_SLOTS);
      return createSlotView({
        label: quick ? `Quick slot ${number}` : `Backpack slot ${number}`,
        caption: quick ? number : '',
        icons,
        onTap: () => this.tapSlot(index),
      });
    });
    const wornView = (label: string, sign: IconName, onTap: () => void): SlotView => {
      const view = createSlotView({ label, icons, onTap });
      view.root.prepend(icon(sign));
      return view;
    };
    this.wornBackpack = wornView('Backpack', 'bag', () => undefined);
    this.wornBackpack.root.disabled = true;
    this.worn = {
      vest: wornView('Vest', 'vest', () => this.tapWorn('vest')),
      clothing: wornView('Clothing', 'wear', () => this.tapWorn('clothing')),
    };

    this.root = el('section', { class: 'panel inventory', attributes: { 'aria-label': 'Bag' } }, [
      el('div', { class: 'inventory-head' }, [
        el('h2', { text: 'Bag' }),
        iconButton('build', 'Build', callbacks.build),
        iconButton('close', 'Close', callbacks.close),
      ]),
      el('div', { class: 'inventory-hand' }, [
        group('Wearing', [this.wornBackpack, this.worn.vest, this.worn.clothing]),
        group('Quick slots', this.slots.slice(0, QUICK_SLOTS)),
      ]),
      group('Backpack', this.slots.slice(QUICK_SLOTS)),
      el('div', { class: 'inventory-actions' }, [
        this.detail,
        this.useButton,
        this.storeButton,
        this.dropButton,
        this.throwButton,
      ]),
      this.storage,
    ]);
    this.root.hidden = true;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(): void {
    this.root.hidden = false;
    this.select(null);
  }

  close(): void {
    this.root.hidden = true;
    this.select(null);
  }

  update(state: SurvivalState, player: PlayerState): void {
    this.player = player;
    if (!this.isOpen) return;
    // What was selected may have been used up, moved or swapped in the meantime.
    if (this.kindOf(this.selected) !== this.selectedKind) this.select(null);

    const { selected } = this;
    const armed = heldWeapon(player) !== 'fists';
    const available = slotCount(player);
    this.slots.forEach((view, index) => {
      view.root.hidden = index >= available;
      const slot = player.slots[index];
      if (!slot || view.root.hidden) return;
      view.set(slot, {
        active: armed && index === player.activeSlot,
        selected: index === selected,
      });
    });
    this.wornBackpack.set(single(player.backpack), {});
    for (const place of ['vest', 'clothing'] as const) {
      this.worn[place].set(single(player[place]), { selected: place === selected });
    }

    const storage = storageFor(state, player);
    this.updateActions(player, storage);
    this.updateStorage(player, storage);
  }

  private updateActions(player: PlayerState, storage: Storage | null): void {
    const { selected, selectedKind: kind } = this;
    const slot = typeof selected === 'number' ? player.slots[selected] : undefined;
    const tooSmall = slot !== undefined && isBackpack(kind) && !fitsBackpack(player, kind);
    const removable = selected !== null && slot === undefined && kind !== '';
    const use = kind === '' ? null : slotActionLabel(kind);
    const noRoom = removable && roomFor(player, kind) < 1;

    this.useButton.hidden = !removable && use === null;
    if (removable) setIcon(this.useButton, 'wear', 'Take off', false);
    else if (use) setIcon(this.useButton, USES[use], use);
    this.useButton.disabled = tooSmall || noRoom;
    this.storeButton.hidden = slot === undefined || !storage;
    this.storeButton.disabled = kind === '' || (storage?.roomFor(kind) ?? 0) < 1;
    this.dropButton.hidden = slot === undefined;
    this.throwButton.hidden = slot === undefined || !canThrow(kind) || isDriver(player);
    setText(
      this.detail,
      tooSmall
        ? BACKPACK_TOO_SMALL
        : noRoom
          ? 'There is no free slot to put it in.'
          : slot
            ? describeSlot(slot)
            : kind === ''
              ? ''
              : ITEMS[kind].name,
    );
  }

  private updateStorage(player: PlayerState, storage: Storage | null): void {
    this.storage.hidden = !storage;
    if (!storage) return;
    // Whoever has just opened something wants to see what is in it, also on a small screen.
    this.storage.classList.toggle('first', storage.takeAll);
    this.takeAllButton.hidden = !storage.takeAll;
    setText(this.storageTitle, storage.title);
    setText(this.storageUse, storage.used ?? '');
    this.empty.hidden = ITEM_KINDS.some((kind) => (storage.items.get(kind) ?? 0) > 0);
    this.takeAllButton.disabled = !ITEM_KINDS.some((kind) => {
      return (storage.items.get(kind) ?? 0) > 0 && roomFor(player, kind) > 0;
    });
    for (const kind of ITEM_KINDS) {
      const stored = storage.items.get(kind) ?? 0;
      if (stored === 0 && !this.stash.has(kind)) continue;
      const { root, count } = this.stashEntry(kind);
      root.hidden = stored === 0;
      setText(count, stored > 1 ? `x${stored}` : '');
      root.disabled = roomFor(player, kind) < 1;
    }
  }

  private stashEntry(kind: ItemKind): StashEntry {
    let entry = this.stash.get(kind);
    if (!entry) {
      const picture = new ItemPicture(this.icons);
      picture.set(kind);
      const [{ name }, count] = [ITEMS[kind], el('span', { class: 'slot-count' })];
      // Whoever opens a crate should not have to know every picture, so the name is below it.
      const root = el(
        'button',
        {
          class: 'stash-item',
          attributes: { type: 'button', title: `Take ${name}` },
          onClick: () => this.callbacks.take(kind),
        },
        [picture.root, count, el('span', { class: 'stash-name', text: name })],
      );
      entry = { root, count };
      this.stash.set(kind, entry);
      this.stashList.append(entry.root);
    }
    return entry;
  }

  /** The first tap selects, the second moves there. */
  private tapSlot(index: number): void {
    if (typeof this.selected === 'number') {
      if (this.selected !== index) this.callbacks.move(this.selected, index);
      this.select(null);
    } else {
      this.select(index);
    }
  }

  private tapWorn(place: RemovablePlace): void {
    this.select(this.selected === place ? null : place);
  }

  private useSelected(): void {
    const { selected } = this;
    if (typeof selected === 'number') this.callbacks.use(selected);
    else if (selected !== null) this.callbacks.takeOff(selected);
  }

  private withSlot(action: (slot: number) => void): void {
    if (typeof this.selected === 'number') action(this.selected);
  }

  private select(what: number | RemovablePlace | null): void {
    const kind = this.kindOf(what);
    this.selected = kind === '' ? null : what;
    this.selectedKind = kind;
  }

  private kindOf(what: number | RemovablePlace | null): ItemKind | '' {
    if (what === null || !this.player) return '';
    return typeof what === 'number' ? (this.player.slots[what]?.kind ?? '') : this.player[what];
  }
}

function group(title: string, slots: readonly SlotView[]): HTMLElement {
  return el(
    'div',
    { class: 'slot-group slot-grid', attributes: { role: 'group', 'aria-label': title } },
    slots.map(({ root }) => root),
  );
}

function single(kind: ItemKind | ''): { kind: ItemKind | ''; quantity: number; loaded: number } {
  return { kind, quantity: kind === '' ? 0 : 1, loaded: 0 };
}

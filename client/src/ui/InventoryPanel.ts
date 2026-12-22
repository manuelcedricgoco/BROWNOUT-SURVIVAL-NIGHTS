import {
  carriedWeight,
  CARRY_CAPACITY,
  distanceToStructure,
  INTERACT_RANGE,
  ITEM_KINDS,
  ITEMS,
  roomFor,
  STASH,
  USABLE_ITEMS,
  type ItemKind,
  type PlayerState,
  type SurvivalState,
  type UsableItem,
} from '@brownout/shared';
import { button, el, setText } from './dom';

export interface InventoryCallbacks {
  useItem: (item: UsableItem) => void;
  dropItem: (item: ItemKind) => void;
  transferItem: (item: ItemKind, direction: 'store' | 'take') => void;
  close: () => void;
}

interface Row {
  readonly root: HTMLElement;
  readonly count: HTMLElement;
  readonly stored: HTMLElement;
  readonly use: HTMLButtonElement | null;
  readonly drop: HTMLButtonElement;
  readonly store: HTMLButtonElement;
  readonly take: HTMLButtonElement;
}

const USE_LABELS: Readonly<Record<UsableItem, string>> = {
  food: 'Eat',
  water: 'Drink',
  medkit: 'Heal',
  battery: 'Load',
};

/** The bag, and the team stash next to it when the player stands at the stash. */
export class InventoryPanel {
  readonly root: HTMLElement;
  private readonly weight = el('span', { class: 'muted' });
  private readonly empty = el('p', { class: 'muted', text: 'Your bag is empty.' });
  private readonly hint = el('p', { class: 'muted' });
  private readonly rows: Readonly<Record<ItemKind, Row>>;

  constructor(callbacks: InventoryCallbacks) {
    this.rows = Object.fromEntries(
      ITEM_KINDS.map((kind) => [kind, createRow(kind, callbacks)]),
    ) as Record<ItemKind, Row>;
    this.root = el('section', { class: 'panel inventory', attributes: { 'aria-label': 'Bag' } }, [
      el('div', { class: 'inventory-head' }, [
        el('h2', { text: 'Bag' }),
        this.weight,
        button('Close', callbacks.close),
      ]),
      el(
        'ul',
        { class: 'inventory-rows' },
        ITEM_KINDS.map((kind) => this.rows[kind].root),
      ),
      this.empty,
      this.hint,
    ]);
    this.root.hidden = true;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  setOpen(open: boolean): void {
    this.root.hidden = !open;
  }

  update(state: SurvivalState, player: PlayerState): void {
    if (!this.isOpen) return;
    const { inventory } = player;
    const { stash } = state;
    const atStash = distanceToStructure(player, STASH) <= INTERACT_RANGE;
    setText(this.weight, `${carriedWeight(inventory)} / ${CARRY_CAPACITY} weight`);
    let shown = 0;
    for (const kind of ITEM_KINDS) {
      const row = this.rows[kind];
      const held = inventory[kind];
      const stored = stash[kind];
      row.root.hidden = held === 0 && !(atStash && stored > 0);
      if (!row.root.hidden) shown += 1;
      setText(row.count, String(held));
      setText(row.stored, atStash ? `Stash ${stored}` : '');
      if (row.use) row.use.disabled = held === 0;
      row.drop.disabled = held === 0;
      row.store.hidden = !atStash;
      row.store.disabled = held === 0;
      row.take.hidden = !atStash;
      row.take.disabled = stored === 0 || roomFor(inventory, kind) === 0;
    }
    this.empty.hidden = shown > 0;
    setText(
      this.hint,
      atStash
        ? 'Everyone can take what is in the stash.'
        : 'Stand at the stash in the safehouse to share items.',
    );
  }
}

function createRow(kind: ItemKind, callbacks: InventoryCallbacks): Row {
  const usable = USABLE_ITEMS.find((item) => item === kind);
  const count = el('strong');
  const stored = el('span', { class: 'muted' });
  const use = usable ? button(USE_LABELS[usable], () => callbacks.useItem(usable)) : null;
  const drop = button('Drop', () => callbacks.dropItem(kind));
  const store = button('Store', () => callbacks.transferItem(kind, 'store'));
  const take = button('Take', () => callbacks.transferItem(kind, 'take'));
  const root = el('li', {}, [
    count,
    el('span', { class: 'item-name' }, [el('span', { text: ITEMS[kind].name }), stored]),
    el('span', { class: 'item-actions' }, [use, store, take, drop]),
  ]);
  return { root, count, stored, use, drop, store, take };
}

import type { ItemKind, Slot } from '@brownout/shared';
import type { ItemIcons } from '../environment/ItemIcons';
import { describeSlot, isGun } from '../inventory/weapons';
import { el, setText } from './dom';

export interface SlotView {
  readonly root: HTMLButtonElement;
  /** Shows what is in a slot. Cheap when nothing changed, because it runs every frame. */
  set: (slot: Readonly<Slot>, look: { active?: boolean; selected?: boolean }) => void;
}

/** One square of the bag: a picture, how many there are, and how many rounds a gun holds. */
export function createSlotView(options: {
  /** Read out before what is in it. */
  label: string;
  /** Short text in the corner. */
  caption?: string;
  icons: ItemIcons;
  onTap: () => void;
  /** Reacts when touched and not when let go, which also works while another finger is down. */
  immediately?: boolean;
}): SlotView {
  const icon = el('canvas', { class: 'slot-icon', attributes: { 'aria-hidden': 'true' } });
  icon.hidden = true;
  const count = el('span', { class: 'slot-count' });
  const root = el(
    'button',
    { class: 'slot', attributes: { type: 'button', 'aria-label': `${options.label}: Empty` } },
    [icon, el('span', { class: 'slot-caption', text: options.caption ?? '' }), count],
  );
  root.addEventListener(options.immediately ? 'pointerdown' : 'click', options.onTap);

  let shownKind: ItemKind | '' = '';
  let shownQuantity = 0;
  let shownLoaded = 0;
  return {
    root,
    set: (slot, { active = false, selected = false }) => {
      const { kind, quantity, loaded } = slot;
      root.classList.toggle('active', active);
      root.classList.toggle('selected', selected);
      if (kind === shownKind && quantity === shownQuantity && loaded === shownLoaded) return;
      if (kind !== shownKind) {
        icon.hidden = kind === '';
        options.icons.draw(icon, kind);
      }
      shownKind = kind;
      shownQuantity = quantity;
      shownLoaded = loaded;
      setText(count, isGun(kind) ? String(loaded) : quantity > 1 ? `x${quantity}` : '');
      root.setAttribute('aria-label', `${options.label}: ${describeSlot(slot)}`);
      root.title = kind === '' ? '' : describeSlot(slot);
      root.classList.toggle('filled', kind !== '');
    },
  };
}

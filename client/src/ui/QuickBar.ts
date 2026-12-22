import { heldWeapon, QUICK_SLOTS, type Outfit } from '@brownout/shared';
import type { ItemIcons } from '../environment/ItemIcons';
import { el } from './dom';
import { createSlotView } from './SlotView';

/** The six slots at hand. Fingers tap them; keyboards use the number keys. */
export class QuickBar {
  readonly root: HTMLElement;
  private readonly slots;

  constructor(icons: ItemIcons, use: (slot: number) => void) {
    this.slots = Array.from({ length: QUICK_SLOTS }, (_, index) =>
      createSlotView({
        label: String(index + 1),
        caption: String(index + 1),
        icons,
        onTap: () => use(index),
        immediately: true,
      }),
    );
    this.root = el(
      'div',
      { class: 'quick-bar', attributes: { role: 'group', 'aria-label': 'Quick slots' } },
      this.slots.map(({ root }) => root),
    );
    this.root.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  update(player: Outfit): void {
    const armed = heldWeapon(player) !== 'fists';
    this.slots.forEach((view, index) => {
      const slot = player.slots[index];
      if (slot) view.set(slot, { active: armed && index === player.activeSlot });
    });
  }
}

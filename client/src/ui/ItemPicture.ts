import type { ItemKind } from '@brownout/shared';
import type { ItemIcons } from '../environment/ItemIcons';
import { el, setText } from './dom';

/** The picture of an item, wherever one is shown outside a slot. Cheap when nothing changed. */
export class ItemPicture {
  /** Decoration only: the name of the item has to be in the words around it. */
  readonly root = el('canvas', { class: 'item-picture', attributes: { 'aria-hidden': 'true' } });
  private shown: ItemKind | null = null;

  constructor(private readonly icons: ItemIcons) {
    this.root.hidden = true;
  }

  set(kind: ItemKind | null): void {
    if (kind === this.shown) return;
    this.shown = kind;
    this.root.hidden = kind === null;
    this.icons.draw(this.root, kind ?? '');
  }
}

interface Need {
  readonly kind: ItemKind;
  readonly count: string;
  readonly text: string;
  readonly enough: boolean;
}

/** What something takes: a picture of each item, with how many there are and how many it takes. */
export class NeedsList {
  readonly root = el('p', { class: 'recipe-needs' });
  private readonly parts: {
    readonly root: HTMLElement;
    readonly picture: ItemPicture;
    readonly count: HTMLElement;
  }[] = [];

  constructor(private readonly icons: ItemIcons) {}

  update(needs: readonly Need[]): void {
    needs.forEach(({ kind, count, text, enough }, index) => {
      const part = (this.parts[index] ??= this.add());
      part.picture.set(kind);
      setText(part.count, count);
      part.root.classList.toggle('missing', !enough);
      if (part.root.title === text) return;
      part.root.title = text;
      part.root.setAttribute('aria-label', text);
    });
  }

  private add(): (typeof this.parts)[number] {
    const [picture, count] = [new ItemPicture(this.icons), el('span')];
    const root = el('span', { class: 'need', attributes: { role: 'img' } }, [picture.root, count]);
    this.root.append(root);
    return { root, picture, count };
  }
}

import type { ItemIcons } from '../environment/ItemIcons';
import { GUIDE, type GuideCard } from '../survival/guide';
import { el } from './dom';
import { icon, iconButton, labelledButton, type IconName } from './icons';
import { ItemPicture } from './ItemPicture';

/** How everything is done, for whoever has never played. Shown before the first match, and on demand. */
export class GuidePanel {
  readonly root: HTMLElement;
  private readonly texts: { readonly card: GuideCard; readonly root: HTMLElement }[] = [];
  private touch: boolean | null = null;

  constructor(icons: ItemIcons, close: () => void) {
    this.root = el(
      'section',
      { class: 'panel guide', attributes: { 'aria-label': 'How to play' } },
      [
        el('div', { class: 'inventory-head' }, [
          el('h2', { text: 'How to play' }),
          iconButton('close', 'Close', close),
        ]),
        el(
          'ul',
          { class: 'guide-cards' },
          GUIDE.map((card) => this.createCard(card, icons)),
        ),
        labelledButton('done', 'Got it', close, 'primary'),
      ],
    );
    this.root.hidden = true;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** The words depend on whether the player has fingers or keys. */
  setTouch(touch: boolean): void {
    if (touch === this.touch) return;
    this.touch = touch;
    for (const { card, root } of this.texts) {
      root.replaceChildren(...withPictures(touch ? card.touch : card.desktop));
    }
  }

  open(): void {
    this.root.hidden = false;
    this.root.scrollTop = 0;
  }

  close(): void {
    this.root.hidden = true;
  }

  private createCard(card: GuideCard, icons: ItemIcons): HTMLElement {
    const pictures = card.pictures.map((picture) => {
      if (typeof picture !== 'string') return icon(picture.icon);
      const item = new ItemPicture(icons);
      item.set(picture);
      return item.root;
    });
    const text = el('p');
    this.texts.push({ card, root: text });
    return el('li', {}, [el('h3', {}, [...pictures, el('span', { text: card.title })]), text]);
  }
}

/** Puts the picture of a button where its name is in the text. */
function withPictures(text: string): Node[] {
  return text
    .split(/\{(\w+)\}/)
    .map((part, index) =>
      index % 2 === 0 ? document.createTextNode(part) : icon(part as IconName),
    );
}

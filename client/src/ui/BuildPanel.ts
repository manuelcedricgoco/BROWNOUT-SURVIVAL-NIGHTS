import {
  BUILD_IDS,
  isHouse,
  PARTS,
  usesStash,
  type BuildId,
  type PlayerState,
  type SurvivalState,
} from '@brownout/shared';
import { describeBuild, type Task } from '../survival/Building';
import { button, el, setText } from './dom';

export interface BuildCallbacks {
  choose: (task: Task | null) => void;
  close: () => void;
}

const GROUPS: readonly (readonly [string, (id: BuildId) => boolean])[] = [
  ['Houses', (id) => isHouse(id)],
  ['Wood', (id) => !isHouse(id) && PARTS[id].material === 'wood'],
  ['Metal', (id) => !isHouse(id) && PARTS[id].material === 'sheet'],
];

/** Everything that can be built, what it takes, and what is missing. */
export class BuildPanel {
  readonly root: HTMLElement;
  private readonly hint = el('span', { class: 'muted' });
  private readonly stop: HTMLButtonElement;
  private readonly updates: ((state: SurvivalState, player: PlayerState) => void)[] = [];

  constructor(private readonly callbacks: BuildCallbacks) {
    this.stop = button('Stop building', () => callbacks.choose(null));
    this.root = el(
      'section',
      { class: 'panel crafting', attributes: { 'aria-label': 'Building' } },
      [
        el('div', { class: 'inventory-head' }, [
          el('h2', { text: 'Build' }),
          this.hint,
          button('Close', callbacks.close),
        ]),
        el('div', { class: 'build-actions' }, [
          button('Take something down', () => callbacks.choose('takeDown')),
          this.stop,
        ]),
        ...GROUPS.flatMap(([title, belongs]) => [
          el('h3', { class: 'build-group', text: title }),
          el(
            'ul',
            { class: 'recipes' },
            BUILD_IDS.filter(belongs).map((id) => this.createRow(id)),
          ),
        ]),
      ],
    );
    this.root.hidden = true;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(isBuilding: boolean): void {
    this.stop.hidden = !isBuilding;
    this.root.hidden = false;
    this.root.scrollTop = 0;
  }

  close(): void {
    this.root.hidden = true;
  }

  update(state: SurvivalState, player: PlayerState): void {
    if (!this.isOpen) return;
    const near = usesStash(state.town, player);
    setText(this.hint, near ? 'Uses your bag first, then the stash.' : 'Uses your bag.');
    for (const update of this.updates) update(state, player);
  }

  private createRow(id: BuildId): HTMLElement {
    const title = el('h4');
    const needs = el('p', { class: 'recipe-needs' });
    const parts: HTMLElement[] = [];
    // Also with too little, to see where it would fit and what is missing.
    const choose = button('Choose', () => this.callbacks.choose(id));
    const root = el('li', {}, [el('div', { class: 'recipe-text' }, [title, needs]), choose]);
    this.updates.push((state, player) => {
      const row = describeBuild(id, state, player);
      setText(title, row.title);
      choose.setAttribute('aria-label', `Choose ${row.title}`);
      row.needs.forEach(({ text, enough }, index) => {
        const part = (parts[index] ??= needs.appendChild(el('span')));
        setText(part, text);
        part.classList.toggle('missing', !enough);
      });
      root.classList.toggle('unavailable', !row.hasAll);
    });
    return root;
  }
}

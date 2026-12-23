import { RECIPE_IDS, type PlayerState, type RecipeId, type SurvivalState } from '@brownout/shared';
import type { ItemIcons } from '../environment/ItemIcons';
import { CraftingList, describeRecipe } from '../survival/recipes';
import { button, el, setText } from './dom';

export interface CraftingCallbacks {
  make: (recipe: RecipeId) => void;
  close: () => void;
}

interface RecipeRow {
  readonly root: HTMLElement;
  readonly drawIcon: () => void;
  readonly update: (state: SurvivalState, player: PlayerState) => void;
}

/** What the crafting table can make, what it takes, and what is missing. */
export class CraftingPanel {
  readonly root: HTMLElement;
  private readonly list = new CraftingList();
  private readonly recipes = el('ul', { class: 'recipes' });
  private readonly rows: ReadonlyMap<RecipeId, RecipeRow>;

  constructor(
    icons: ItemIcons,
    private readonly callbacks: CraftingCallbacks,
  ) {
    this.rows = new Map(RECIPE_IDS.map((id) => [id, this.createRow(id, icons)]));
    this.root = el(
      'section',
      { class: 'panel crafting', attributes: { 'aria-label': 'Crafting table' } },
      [
        el('div', { class: 'inventory-head' }, [
          el('h2', { text: 'Crafting table' }),
          el('span', { class: 'muted', text: 'Uses your bag first, then the stash.' }),
          button('Close', callbacks.close),
        ]),
        this.recipes,
      ],
    );
    this.root.hidden = true;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(state: SurvivalState, player: PlayerState): void {
    this.list.open(state, player);
    for (const id of this.list.order) {
      const row = this.rows.get(id);
      if (!row) continue;
      row.drawIcon();
      this.recipes.append(row.root);
    }
    this.root.hidden = false;
    this.root.scrollTop = 0;
  }

  close(): void {
    this.root.hidden = true;
  }

  update(state: SurvivalState, player: PlayerState): void {
    // Also while closed, because work goes on beside the table.
    this.list.update(player.workProgress, performance.now());
    if (!this.isOpen) return;
    for (const row of this.rows.values()) row.update(state, player);
  }

  private createRow(id: RecipeId, icons: ItemIcons): RecipeRow {
    const icon = el('canvas', { class: 'recipe-icon', attributes: { 'aria-hidden': 'true' } });
    let drawn = false;
    const title = el('h3');
    const needs = el('p', { class: 'recipe-needs' });
    const warning = el('p', { class: 'recipe-warning' });
    const make = button('Make', () => {
      if (this.list.ask(id, performance.now())) this.callbacks.make(id);
    });
    const root = el('li', {}, [
      icon,
      el('div', { class: 'recipe-text' }, [title, needs, warning]),
      make,
    ]);
    const parts: HTMLElement[] = [];

    return {
      root,
      drawIcon: () => {
        if (!drawn) icons.draw(icon, id);
        drawn = true;
      },
      update: (state, player) => {
        const view = describeRecipe(id, state, player);
        setText(title, view.title);
        view.needs.forEach(({ text, enough }, index) => {
          const part = (parts[index] ??= needs.appendChild(el('span')));
          setText(part, text);
          part.classList.toggle('missing', !enough);
        });
        setText(warning, view.warning ?? '');
        warning.hidden = view.warning === null;

        const making = this.list.making === id;
        root.classList.toggle('unavailable', !view.canMake);
        make.classList.toggle('making', making);
        make.style.setProperty('--progress', making ? player.workProgress.toFixed(3) : '0');
        make.disabled = !view.canMake || this.list.busy;
        setText(make, making ? 'Making' : 'Make');
        make.setAttribute('aria-label', `${making ? 'Making' : 'Make'} ${view.title}`);
      },
    };
  }
}

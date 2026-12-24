import { RECIPE_IDS, type PlayerState, type RecipeId, type SurvivalState } from '@brownout/shared';
import type { ItemIcons } from '../environment/ItemIcons';
import { CraftingList, describeRecipe } from '../survival/recipes';
import { el, setText } from './dom';
import { iconButton, setIcon } from './icons';
import { ItemPicture, NeedsList } from './ItemPicture';

export interface CraftingCallbacks {
  make: (recipe: RecipeId) => void;
  close: () => void;
}

interface RecipeRow {
  readonly root: HTMLElement;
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
          el('h2', { text: 'Craft' }),
          iconButton('close', 'Close', callbacks.close),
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
      if (row) this.recipes.append(row.root);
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
    const picture = new ItemPicture(icons);
    picture.root.classList.add('recipe-icon');
    const title = el('h3');
    const needs = new NeedsList(icons);
    const warning = el('p', { class: 'recipe-warning' });
    const make = iconButton('build', 'Make', () => {
      if (this.list.ask(id, performance.now())) this.callbacks.make(id);
    });
    const root = el('li', {}, [
      picture.root,
      el('div', { class: 'recipe-text' }, [title, needs.root, warning]),
      make,
    ]);

    return {
      root,
      update: (state, player) => {
        const view = describeRecipe(id, state, player);
        picture.set(id);
        setText(title, view.title);
        needs.update(view.needs);
        setText(warning, view.warning ?? '');
        warning.hidden = view.warning === null;

        const making = this.list.making === id;
        root.classList.toggle('unavailable', !view.canMake);
        make.classList.toggle('making', making);
        make.style.setProperty('--progress', making ? player.workProgress.toFixed(3) : '0');
        make.disabled = !view.canMake || this.list.busy;
        setIcon(make, 'build', `${making ? 'Making' : 'Make'} ${view.title}`);
      },
    };
  }
}

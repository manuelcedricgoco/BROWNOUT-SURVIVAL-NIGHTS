import { describe, expect, it } from 'vitest';
import {
  MAX_SLOTS,
  PlayerState,
  RECIPE_IDS,
  SlotState,
  SurvivalState,
  type ItemKind,
  type RecipeId,
} from '@brownout/shared';
import { slotActionLabel } from '../src/inventory/weapons';
import { CraftingList, describeMade, describeRecipe } from '../src/survival/recipes';
import { WaterWatch } from '../src/survival/WaterWatch';

type Contents = Partial<Record<ItemKind, number>>;

function team(bag: Contents, stash: Contents = {}) {
  const state = new SurvivalState();
  state.phase = 'day';
  const player = new PlayerState({ displayName: 'Ana' });
  for (let slot = 0; slot < MAX_SLOTS; slot += 1) player.slots.push(new SlotState());
  Object.entries(bag).forEach(([kind, quantity], index) => {
    Object.assign(player.slots[index]!, { kind, quantity });
  });
  for (const [kind, quantity] of Object.entries(stash)) state.stash.set(kind, quantity);
  return { state, player, view: (id: RecipeId) => describeRecipe(id, state, player) };
}

describe('a recipe in words', () => {
  it('is named after what comes out', () => {
    const { view } = team({});
    expect(RECIPE_IDS.map((id) => view(id).title)).toEqual([
      '2 bandages',
      'First aid kit',
      'Light vest',
      'Spiked bat',
      '2 molotov cocktails',
      '12 pistol rounds',
      '5 shotgun shells',
      'Steel plate',
      'Ladder',
      '5 nails',
      'Wooden door',
      'Metal door',
    ]);
  });

  it('says what is there and what is missing, in the bag and the stash together', () => {
    const { view } = team({ cloth: 1, tape: 1 }, { cloth: 2, scrap: 1 });
    expect(view('lightVest')).toEqual({
      title: 'Light vest',
      needs: [
        { kind: 'cloth', count: '3/4', text: 'Cloth 3/4', enough: false },
        { kind: 'tape', count: '1/2', text: 'Tape 1/2', enough: false },
        { kind: 'scrap', count: '1/1', text: 'Scrap 1/1', enough: true },
      ],
      canMake: false,
      warning: null,
    });
    expect(view('bandage')).toMatchObject({
      needs: [{ text: 'Cloth 3/2', enough: true }],
      canMake: true,
    });
  });

  it('warns about scrap and fuel the generator needs', () => {
    const { state, view } = team({ gunpowder: 1, scrap: 1, emptyBottle: 2, cloth: 1, fuel: 1 });
    expect(view('pistolAmmo').warning).toBeNull();
    Object.assign(state, { scrapRequired: 1, fuelRequired: 1 });
    expect(view('pistolAmmo').warning).toBe('The generator still needs this scrap tonight.');
    expect(view('molotov').warning).toBe('The generator still needs this fuel tonight.');
    expect(view('pistolAmmo').canMake).toBe(true);
    // What cannot be made uses nothing up.
    expect(view('steelPlate').warning).toBeNull();
    state.stash.set('scrap', 1);
    expect(view('pistolAmmo').warning).toBeNull();
  });
});

describe('the list at the table', () => {
  it('puts what can be made first when it opens', () => {
    const { state, player } = team({ wood: 1, nails: 2, scrap: 2, tape: 1 });
    const list = new CraftingList();
    list.open(state, player);
    expect(list.order).toEqual([
      'spikedBat',
      'steelPlate',
      'nails',
      'bandage',
      'firstAidKit',
      'lightVest',
      'molotov',
      'pistolAmmo',
      'shotgunAmmo',
      'ladder',
      'woodenDoor',
      'metalDoor',
    ]);
  });

  it('does not reorder while open', () => {
    const { state, player } = team({ wood: 1, nails: 2 });
    const list = new CraftingList();
    list.open(state, player);
    const { order } = list;
    state.stash.set('cloth', 5);
    list.update(0.5, 0);
    list.update(0, 100);
    expect(list.order).toBe(order);
    list.open(state, player);
    expect(list.order.slice(0, 2)).toEqual(['bandage', 'spikedBat']);
  });

  it('shows the work on what was asked for, and lets the others wait', () => {
    const list = new CraftingList();
    expect(list.ask('bandage', 1000)).toBe(true);
    expect([list.busy, list.making]).toEqual([true, null]);
    // A second tap before the server has answered.
    expect(list.ask('molotov', 1100)).toBe(false);
    list.update(0.05, 1200);
    expect([list.busy, list.making]).toEqual([true, 'bandage']);
    list.update(0.9, 2900);
    expect(list.ask('molotov', 2900)).toBe(false);
    list.update(0, 3000);
    expect([list.busy, list.making]).toEqual([false, null]);
    expect(list.ask('molotov', 3000)).toBe(true);
  });

  it('can be used again when the server refused', () => {
    const list = new CraftingList();
    list.ask('bandage', 1000);
    list.update(0, 1500);
    expect(list.busy).toBe(true);
    list.update(0, 2000);
    expect(list.busy).toBe(false);
    // Other work is not mistaken for it.
    list.update(0.5, 2100);
    expect([list.busy, list.making]).toEqual([true, null]);
  });
});

it('tells what was made and where it went', () => {
  const made = (kind: RecipeId, quantity: number, stored: number) =>
    describeMade({ kind, quantity, stored });
  expect(made('spikedBat', 1, 0)).toBe('Spiked bat');
  expect(made('bandage', 2, 0)).toBe('Bandage x2');
  expect(made('bandage', 2, 2)).toBe('Bandage x2. Your bag is full, so it is in the stash.');
  expect(made('pistolAmmo', 12, 7)).toBe(
    '.45 ACP rounds x12. Your bag is full: 7 are in the stash.',
  );
});

it('labels what was made in the bag', () => {
  const labels = (['molotov', 'spikedBat', 'steelPlate', 'cloth'] as const).map(slotActionLabel);
  expect(labels).toEqual(['Hold', 'Hold', null, null]);
});

describe('water', () => {
  it('is heard when it is drunk or filled in, but not when a bottle is picked up', () => {
    const { player } = team({ emptyBottle: 1 });
    const watch = new WaterWatch();
    const put = (kind: ItemKind | '', quantity = 1, loaded = 0): boolean => {
      Object.assign(player.slots[0]!, { kind, quantity, loaded });
      return watch.update(player);
    };
    expect(watch.update(player)).toBe(false);
    expect(put('water')).toBe(true);
    expect(put('water')).toBe(false);
    expect(put('water', 2)).toBe(false);
    player.thirst = 30;
    expect(put('water', 2)).toBe(false);
    player.thirst = 70;
    expect(put('emptyBottle')).toBe(true);
    // With one drink left, then filled up, then with one drink missing.
    expect(put('canteen', 1, 2)).toBe(true);
    expect(put('canteen')).toBe(true);
    expect(put('canteen', 1, 1)).toBe(false);
  });
});

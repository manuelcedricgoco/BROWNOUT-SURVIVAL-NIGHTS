import { ITEMS, LADDER, RECIPES, type ItemKind, type RecipeId } from '@brownout/shared';
import type { IconName } from '../ui/icons';

export interface GuideCard {
  readonly title: string;
  /** Things as they lie on the ground, or the sign of a button. */
  readonly pictures: readonly (ItemKind | { readonly icon: IconName })[];
  /** Words for fingers, and for keyboard and mouse. `{hand}` becomes the picture of that button. */
  readonly touch: string;
  readonly desktop: string;
}

/** What a recipe takes, as in "3 wood and 2 nails". */
function needs(id: RecipeId): string {
  return RECIPES[id].needs
    .map(({ kind, quantity }) => `${quantity} ${ITEMS[kind].name.toLowerCase()}`)
    .join(' and ');
}

/** The same for everyone, whatever they play on. */
const both = (text: string): Pick<GuideCard, 'touch' | 'desktop'> => ({
  touch: text,
  desktop: text,
});

/** What nobody finds out alone, in the order in which one needs it. Read before a match begins. */
export const GUIDE: readonly GuideCard[] = [
  {
    title: 'Get items',
    pictures: ['sardines', 'water', 'scrap'],
    touch:
      'Tap an item on the ground to take it. Tap a cabinet, freezer or crate to search it. The hand button {hand} does the same for what is in front of you.',
    desktop:
      'Click an item on the ground to take it, or press E. Click a cabinet, freezer or crate to search it, or hold E.',
  },
  {
    title: 'Open a door',
    pictures: [{ icon: 'exit' }],
    touch:
      'Tap a door to open it, and tap it again to close it. With wood in your bag, hold {hand} at a door or window to board it up.',
    desktop:
      'Click a door or press E to open it. E also closes it. With wood in your bag, hold E at a door or window to board it up.',
  },
  {
    title: 'Use your bag',
    pictures: [{ icon: 'bag' }],
    touch:
      'Open it with {bag}. Tap an item and then a quick slot to put it there. During the game, tap a quick slot to use what is in it.',
    desktop:
      'Open it with Tab. Click an item and then a quick slot to put it there. The keys 1 to 6 use the quick slots.',
  },
  {
    title: 'Wood and scrap',
    pictures: ['axe', 'wood', 'scrap'],
    touch:
      'Strike a tree with a knife, bolo or axe until it falls, then take the wood. Tap a heap of metal or a wreck for scrap.',
    desktop:
      'Strike a tree with a knife, bolo or axe until it falls, then take the wood. Hold E at a heap of metal or a wreck for scrap.',
  },
  {
    title: 'Craft',
    pictures: ['nails', 'ladder', 'bandage'],
    ...both(
      'The table in the safehouse makes nails, doors, ladders, bandages and more. It takes what it needs from your bag and from the stash.',
    ),
  },
  {
    title: 'Put up a door',
    pictures: ['woodenDoor', 'metalDoor'],
    touch: `Craft a door: ${needs('woodenDoor')}. Go to a doorway whose door is broken and tap it, or hold {hand}. Wait until the bar is full.`,
    desktop: `Craft a door: ${needs('woodenDoor')}. Go to a doorway whose door is broken and hold E until the bar is full.`,
  },
  {
    title: 'Build walls and houses',
    pictures: [{ icon: 'build' }],
    touch:
      'Open your bag, tap {build} and choose. Where the outline is green, hold {build}. Turn it with {turn}, stop with {close}.',
    desktop:
      'Press B and choose. Where the outline is green, hold E to build. R turns it, and B stops.',
  },
  {
    title: 'Climb',
    pictures: [{ icon: 'climb' }],
    touch:
      'Walk up to a crate, a car or a fence. The jump button changes to {climb}: hold it and keep walking until you are on top.',
    desktop:
      'Walk up to a crate, a car or a fence. Hold Space and keep walking until you are on top.',
  },
  {
    title: 'Get onto a roof',
    pictures: ['ladder'],
    touch: `Craft a ladder: ${needs('ladder')}. Look at a wall up to ${LADDER.longest} metres high and hold {hand} to put it up. Then walk against the ladder to climb.`,
    desktop: `Craft a ladder: ${needs('ladder')}. Look at a wall up to ${LADDER.longest} metres high and hold E to put it up. Then walk against the ladder to climb.`,
  },
  {
    title: 'Survive the night',
    pictures: ['fuel', { icon: 'moon' }],
    ...both(
      'Bring scrap and then fuel to the generator on the plaza. Its light slows the dead. By day they only hear you, so stay quiet. At night they see you.',
    ),
  },
  {
    title: 'Stay together',
    pictures: [{ icon: 'heal' }],
    touch:
      'Tap a teammate who is down to help them up. Whoever leaves can come back with the room code, which is in the menu {settings}.',
    desktop:
      'Hold E at a teammate who is down to help them up. Whoever leaves can come back with the room code, which is in the menu.',
  },
];

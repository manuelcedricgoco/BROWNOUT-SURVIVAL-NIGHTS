import { ITEMS, LADDER, RECIPES } from '@brownout/shared';
import { expect, it } from 'vitest';
import { GUIDE } from '../src/survival/guide';

const texts = GUIDE.flatMap(({ touch, desktop }) => [touch, desktop]);

it('names what the recipes really take', () => {
  for (const [title, recipe] of [
    ['Put up a door', RECIPES.woodenDoor],
    ['Get onto a roof', RECIPES.ladder],
  ] as const) {
    const card = GUIDE.find((other) => other.title === title);
    expect(card, title).toBeDefined();
    for (const { kind, quantity } of recipe.needs) {
      const words = `${quantity} ${ITEMS[kind].name.toLowerCase()}`;
      expect(card?.touch, title).toContain(words);
      expect(card?.desktop, title).toContain(words);
    }
  }
  expect(texts.filter((text) => text.includes(`${LADDER.longest} metres`))).toHaveLength(2);
});

it('tells fingers about buttons, and only keyboards about keys', () => {
  for (const { title, touch, desktop } of GUIDE) {
    expect(touch, title).not.toMatch(/\b(click|press|key|hold [A-Z])\b/i);
    expect(desktop, title).not.toMatch(/\btap\b|\{/i);
  }
});

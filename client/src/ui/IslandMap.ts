import {
  heartOf,
  START_TOWN_IDS,
  TOWNS,
  type Point,
  type StartTownId,
  type SurvivalState,
} from '@brownout/shared';
import { clueLines } from '../survival/locks';
import { button, el, setText } from './dom';
import { mapMarks, townOnMap, type MapMark } from './mapMarks';
import { drawMap, onMap } from './mapPicture';

const percent = (share: number): string => `${(share * 100).toFixed(2)}%`;

function picture(): HTMLCanvasElement {
  const canvas = el('canvas', { attributes: { 'aria-hidden': 'true' } });
  drawMap(canvas);
  return canvas;
}

/** The island in the lobby, with the six towns to start in. Guests see what the host has chosen. */
export class TownChoice {
  readonly root: HTMLElement;
  private readonly towns: ReadonlyMap<StartTownId, HTMLButtonElement>;
  private readonly name = el('strong');
  private readonly difficulty = el('span', { class: 'difficulty' });
  private readonly character = el('p', { class: 'muted' });
  private key = '';

  constructor(choose: (town: StartTownId) => void) {
    this.towns = new Map(
      START_TOWN_IDS.map((id) => {
        const { left, top } = townOnMap(id);
        const mark = button('', () => choose(id), 'map-town');
        mark.append(el('span', { text: TOWNS[id].name }));
        mark.style.left = percent(left);
        mark.style.top = percent(top);
        return [id, mark];
      }),
    );
    this.root = el('div', { class: 'town-choice' }, [
      el(
        'div',
        { class: 'island-map', attributes: { role: 'group', 'aria-label': 'Town to start in' } },
        [picture(), ...this.towns.values()],
      ),
      el('div', { class: 'town-about', attributes: { role: 'status' } }, [
        el('p', {}, [this.name, this.difficulty]),
        this.character,
      ]),
    ]);
  }

  update(chosen: StartTownId, isHost: boolean): void {
    const key = `${chosen} ${isHost}`;
    if (key === this.key) return;
    this.key = key;
    for (const [id, mark] of this.towns) {
      mark.setAttribute('aria-pressed', String(id === chosen));
      mark.disabled = !isHost;
    }
    const { name, difficulty, character } = TOWNS[chosen];
    this.name.textContent = name;
    this.difficulty.textContent = difficulty;
    this.difficulty.dataset['difficulty'] = difficulty;
    this.character.textContent = `${character}.`;
  }
}

/** The map during a match. The match goes on behind it. */
export class MapPanel {
  readonly root: HTMLElement;
  private readonly map = el('div', { class: 'island-map' });
  private readonly marks: HTMLElement[] = [];
  private readonly clues = el('ul', {
    class: 'map-clues',
    attributes: { 'aria-label': 'Keys and codes' },
  });
  private listed = '';
  private drawn = false;

  constructor(close: () => void) {
    this.root = el('section', { class: 'panel map-panel', attributes: { 'aria-label': 'Map' } }, [
      el('div', { class: 'inventory-head' }, [
        el('h2', { text: 'Map' }),
        el('span', { class: 'muted', text: 'North is up.' }),
        button('Close', close),
      ]),
      this.map,
      this.clues,
    ]);
    this.root.hidden = true;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(player: Point): void {
    if (!this.drawn) this.map.prepend(picture());
    this.drawn = true;
    this.root.hidden = false;
    // On a phone only part of it fits on the screen, so it starts where the player is.
    this.root.scrollTop = onMap(player).top * this.map.clientHeight - this.root.clientHeight / 2;
  }

  close(): void {
    this.root.hidden = true;
  }

  update(state: SurvivalState, sessionId: string, yaw: number): void {
    if (!this.isOpen) return;
    this.show(mapMarks(state, sessionId, yaw));
    const lines = clueLines(state.clues, state.players.get(sessionId) ?? heartOf(state.town).stash);
    if (lines.join() === this.listed) return;
    this.listed = lines.join();
    this.clues.replaceChildren(...lines.map((text) => el('li', { text })));
  }

  private show(marks: readonly MapMark[]): void {
    while (this.marks.length < marks.length) {
      const mark = el('span', {}, [el('i'), el('b')]);
      this.marks.push(mark);
      this.map.append(mark);
    }
    this.marks.forEach((root, index) => {
      const mark = marks[index];
      root.hidden = !mark;
      if (!mark) return;
      const className = `map-mark ${mark.kind}`;
      if (root.className !== className) root.className = className;
      root.style.left = percent(mark.left);
      root.style.top = percent(mark.top);
      const [symbol, name] = root.children as unknown as [HTMLElement, HTMLElement];
      symbol.style.transform = mark.yaw === undefined ? '' : `rotate(${mark.yaw.toFixed(2)}rad)`;
      setText(name, mark.name);
    });
  }
}

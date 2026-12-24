import {
  START_TOWN_IDS,
  TOWNS,
  type Point,
  type StartTownId,
  type SurvivalState,
} from '@brownout/shared';
import { clueLines } from '../survival/locks';
import { currentObjectives } from '../survival/objectives';
import { button, el, setText } from './dom';
import { icon, iconButton } from './icons';
import { heading, mapMarks, townOnMap, Trail, whereabouts, type MapMark } from './mapMarks';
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

const SVG = 'http://www.w3.org/2000/svg';
/** How long the map shows who shouted, in milliseconds. */
const CALL_MS = 10_000;

function line(className: string): {
  root: SVGPolylineElement;
  draw: (way: readonly Point[]) => void;
} {
  const root = document.createElementNS(SVG, 'polyline');
  root.setAttribute('class', className);
  root.setAttribute('vector-effect', 'non-scaling-stroke');
  return {
    root,
    draw: (way) => {
      const points = way.map((point) => {
        const { left, top } = onMap(point);
        return `${left.toFixed(4)},${top.toFixed(4)}`;
      });
      root.setAttribute('points', points.join(' '));
    },
  };
}

/**
 * The map during a match: where the player is, the way they came and where they are heading. The match goes on
 * behind it. Nothing of this is on the screen while it is closed, so finding the way takes the map.
 */
export class MapPanel {
  readonly root: HTMLElement;
  private readonly place = el('h2');
  private readonly wind = el('strong', { class: 'map-wind' });
  private readonly came = line('map-trail');
  private readonly ahead = line('map-heading');
  private readonly map = el('div', { class: 'island-map' });
  private readonly marks: HTMLElement[] = [];
  private readonly objectives = el('ul', {
    class: 'map-objectives',
    attributes: { 'aria-label': 'What to do' },
  });
  private readonly clues = el('ul', {
    class: 'map-clues',
    attributes: { 'aria-label': 'Keys and codes' },
  });
  private readonly trail = new Trail();
  /** Who shouted, and until when that is shown. */
  private readonly calls = new Map<string, number>();
  private listed = '';
  private drawn = false;

  constructor(close: () => void) {
    const lines = document.createElementNS(SVG, 'svg');
    lines.setAttribute('viewBox', '0 0 1 1');
    lines.setAttribute('preserveAspectRatio', 'none');
    lines.setAttribute('aria-hidden', 'true');
    lines.append(this.came.root, this.ahead.root);
    this.map.append(
      lines,
      el('span', { class: 'map-north', attributes: { 'aria-hidden': 'true' } }, [
        el('i'),
        el('b', { text: 'N' }),
      ]),
    );
    this.root = el('section', { class: 'panel map-panel', attributes: { 'aria-label': 'Map' } }, [
      el('div', { class: 'inventory-head' }, [
        this.place,
        this.wind,
        iconButton('close', 'Close', close),
      ]),
      this.map,
      el('div', { class: 'map-notes' }, [this.objectives, this.clues]),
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

  /** Makes a teammate stand out for a while. */
  showCall(sessionId: string): void {
    this.calls.set(sessionId, performance.now() + CALL_MS);
  }

  /** Also while it is closed, to remember the way the player came. */
  update(state: SurvivalState, sessionId: string, yaw: number): void {
    const me = state.players.get(sessionId);
    if (me) this.trail.add(me);
    if (!this.isOpen || !me) return;
    for (const [id, until] of this.calls) if (until < performance.now()) this.calls.delete(id);
    this.show(mapMarks(state, sessionId, yaw, new Set(this.calls.keys())));
    const { place, wind } = whereabouts(me, yaw);
    setText(this.place, place);
    setText(this.wind, wind);
    this.came.draw([...this.trail.points, me]);
    this.ahead.draw(heading(me, yaw));
    this.list(state, me);
  }

  private list(state: SurvivalState, me: Point): void {
    const objectives = currentObjectives(state);
    const lines = clueLines(state.clues, me);
    const key = JSON.stringify([objectives, lines]);
    if (key === this.listed) return;
    this.listed = key;
    this.objectives.replaceChildren(
      ...objectives.map(({ icon: name, text, count, done }) =>
        el('li', { class: done ? 'done' : '' }, [
          icon(done ? 'done' : name),
          el('span', { text: `${text} ${count}` }),
        ]),
      ),
    );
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
      const className = `map-mark ${mark.kind}${mark.calling ? ' calling' : ''}`;
      if (root.className !== className) root.className = className;
      root.style.left = percent(mark.left);
      root.style.top = percent(mark.top);
      const [symbol, name] = root.children as unknown as [HTMLElement, HTMLElement];
      symbol.style.transform = mark.yaw === undefined ? '' : `rotate(${mark.yaw.toFixed(2)}rad)`;
      setText(name, mark.name);
    });
  }
}

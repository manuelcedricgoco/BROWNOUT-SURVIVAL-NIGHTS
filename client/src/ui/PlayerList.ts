import type { ReportReason } from '@brownout/shared';
import { BLOCKED_NAME, hasBlocked, hideBlocked } from '../multiplayer/blocking';
import { button, el } from './dom';
import { iconButton } from './icons';
import { listPeople, type Person } from './people';

const REASONS: readonly (readonly [ReportReason, string])[] = [
  ['voice', 'Abusive voice'],
  ['name', 'Offensive name'],
  ['behaviour', 'Spoils the game on purpose'],
  ['cheating', 'Cheating'],
];

export interface PlayerListCallbacks {
  report: (sessionId: string, reason: ReportReason) => void;
  block: (sessionId: string, on: boolean) => void;
}

/** Everybody else in the room, to report or to block. */
export class PlayerList {
  readonly root: HTMLElement;
  private readonly list = el('ul', { class: 'people' });
  private readonly status = el('p', { class: 'muted', attributes: { role: 'status' } });
  private readonly seen = new Map<string, Person>();
  private readonly reported = new Set<string>();
  private people: readonly Person[] = [];
  /** Whose reasons are open. */
  private asking: string | null = null;
  private key = '';

  constructor(private readonly callbacks: PlayerListCallbacks) {
    this.root = el('section', {}, [el('h3', { text: 'Players' }), this.list, this.status]);
  }

  /** Runs every frame, also while the menu is closed: it has to know who was here. */
  update(players: Iterable<[string, { readonly displayName: string }]>, me: string): void {
    this.people = listPeople(this.seen, players, me);
    this.render();
  }

  /** The server says whether it has saved a report. */
  answer({ sessionId, saved }: { sessionId: string; saved: boolean }): void {
    if (saved) this.reported.add(sessionId);
    this.status.textContent = saved
      ? 'Thank you. The report was sent.'
      : 'The report was not sent. Try again.';
    this.render();
  }

  /** The results name everybody, also those who left before. */
  hide<T extends { readonly displayName: string }>(players: readonly T[]): T[] {
    return hideBlocked(players, new Map([...this.seen].map(([id, { name }]) => [id, name])));
  }

  private render(): void {
    const rows = this.people.map((person) => ({
      ...person,
      blocked: hasBlocked(person.id),
      reported: this.reported.has(person.id),
      asking: this.asking === person.id,
    }));
    // Only what changed is worth new buttons, which would lose the focus.
    const key = JSON.stringify(rows);
    if (key === this.key) return;
    this.key = key;
    this.root.hidden = rows.length === 0;
    this.list.replaceChildren(
      ...rows.map(({ id, name, left, blocked, reported, asking }) => {
        const shown = blocked ? BLOCKED_NAME : name;
        const flag = iconButton(
          reported ? 'done' : 'flag',
          reported ? `${shown} was reported` : `Report ${shown}`,
          () => this.ask(asking ? null : id),
        );
        flag.disabled = reported;
        flag.setAttribute('aria-expanded', String(asking));
        const block = iconButton('block', blocked ? `Unblock ${shown}` : `Block ${shown}`, () =>
          this.callbacks.block(id, !blocked),
        );
        block.setAttribute('aria-pressed', String(blocked));
        return el('li', { class: left ? 'left' : '' }, [
          el('span', { class: 'name', text: left ? `${shown} (left)` : shown }),
          flag,
          block,
          asking && !reported ? this.reasons(id) : null,
        ]);
      }),
    );
  }

  private ask(id: string | null): void {
    this.asking = id;
    this.status.textContent = '';
    this.render();
  }

  private reasons(id: string): HTMLElement {
    return el(
      'div',
      { class: 'reasons', attributes: { role: 'group', 'aria-label': 'Reason' } },
      REASONS.map(([reason, text]) =>
        button(text, () => {
          this.ask(null);
          this.callbacks.report(id, reason);
        }),
      ),
    );
  }
}

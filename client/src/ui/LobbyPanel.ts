import { MAX_PLAYERS_PER_ROOM, type StartTownId, type SurvivalState } from '@brownout/shared';
import { button, el } from './dom';
import { iconButton, setIcon } from './icons';
import { TownChoice } from './IslandMap';
import { voiceMark } from './VoiceBar';

export interface LobbyCallbacks {
  setReady: (ready: boolean) => void;
  chooseTown: (town: StartTownId) => void;
  startMatch: () => void;
  /** Sound, voice chat and graphics. */
  openMenu: () => void;
  leave: () => void;
}

/** The waiting room: who is here, who is ready, and the code to share. */
export class LobbyPanel {
  readonly root: HTMLElement;
  private readonly towns: TownChoice;
  private readonly players = el('ul', { class: 'lobby-players' });
  private readonly hint = el('p', { class: 'muted', attributes: { role: 'status' } });
  private readonly startButton: HTMLButtonElement;
  private readonly readyButton: HTMLButtonElement;
  private ready = false;
  private key = '';

  constructor(
    private readonly sessionId: string,
    roomCode: string,
    callbacks: LobbyCallbacks,
  ) {
    this.towns = new TownChoice(callbacks.chooseTown);
    this.startButton = button('Start game', callbacks.startMatch, 'primary');
    this.readyButton = button('', () => callbacks.setReady(!this.ready), 'primary');
    // Which of the two it is depends on who is the host, which update() finds out.
    this.startButton.hidden = this.readyButton.hidden = true;
    const code = el('code', { text: roomCode });
    const copy = iconButton('copy', 'Copy', () => {
      // Clipboard access needs a secure page; selecting the code always works.
      const select = (): void => window.getSelection()?.selectAllChildren(code);
      if (!navigator.clipboard) {
        select();
        return;
      }
      navigator.clipboard.writeText(roomCode).then(() => {
        setIcon(copy, 'done', 'Copied');
        window.setTimeout(() => setIcon(copy, 'copy', 'Copy'), 1500);
      }, select);
    });
    this.root = el('section', { class: 'panel lobby' }, [
      el('div', { class: 'lobby-head' }, [
        el('h2', { text: 'Gather in the safehouse' }),
        iconButton('settings', 'Menu, with voice chat', callbacks.openMenu),
      ]),
      el('div', { class: 'room-code' }, [
        el('span', { class: 'muted', text: 'Room code' }),
        code,
        copy,
      ]),
      this.towns.root,
      el('div', { class: 'lobby-people' }, [
        this.players,
        this.hint,
        el('p', {
          class: 'muted rotate-hint',
          text: 'Turn your phone sideways for the best view.',
        }),
        this.startButton,
        this.readyButton,
        button('Leave room', callbacks.leave),
      ]),
    ]);
  }

  update(state: SurvivalState, speaking: ReadonlySet<string>): void {
    this.towns.update(state.town, state.hostSessionId === this.sessionId);
    const players = [...state.players.entries()].map(([id, player]) => ({
      id,
      name: player.displayName,
      host: id === state.hostSessionId,
      ready: player.ready,
      connected: player.connected,
      heard: player.microphone,
      speaking: speaking.has(id),
    }));
    const key = JSON.stringify(players);
    if (key === this.key) return;
    this.key = key;

    this.players.replaceChildren(
      ...players.map(({ id, name, host, ready, connected, heard, speaking: speaks }) => {
        const status = !connected ? 'Reconnecting' : host ? 'Host' : ready ? 'Ready' : 'Not ready';
        const tone = !connected ? 'offline' : host || ready ? 'ready' : 'waiting';
        return el('li', { class: tone }, [
          el('span', { text: id === this.sessionId ? `${name} (you)` : name }, [
            heard ? voiceMark(speaks) : null,
          ]),
          el('span', { class: 'status', text: status }),
        ]);
      }),
    );

    const isHost = state.hostSessionId === this.sessionId;
    this.ready = players.find(({ id }) => id === this.sessionId)?.ready ?? false;
    // The same rule the server applies when the host presses Start.
    const waiting = players.filter(
      ({ id, ready, connected }) => id !== state.hostSessionId && connected && !ready,
    );
    this.startButton.hidden = !isHost;
    this.startButton.disabled = waiting.length > 0;
    this.readyButton.hidden = isHost;
    this.readyButton.textContent = this.ready ? 'Unready' : 'Ready';
    const count = `${players.length} of ${MAX_PLAYERS_PER_ROOM} players.`;
    if (waiting.length > 0) {
      this.hint.textContent = `${count} Waiting for ${waiting.map(({ name }) => name).join(', ')}.`;
    } else {
      this.hint.textContent = isHost
        ? `${count} Everyone is ready.`
        : `${count} The host chooses the town and starts the game.`;
    }
  }
}

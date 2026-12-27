import { MAX_PLAYERS_PER_ROOM, type StartTownId, type SurvivalState } from '@brownout/shared';
import { shownName } from '../multiplayer/blocking';
import { button, el } from './dom';
import { iconButton } from './icons';
import { TownChoice } from './IslandMap';
import { roomCode } from './RoomCode';
import { voiceMark } from './VoiceBar';

export interface LobbyCallbacks {
  setReady: (ready: boolean) => void;
  chooseTown: (town: StartTownId) => void;
  startMatch: () => void;
  /** Sound, voice chat and graphics. */
  openMenu: () => void;
  /** How everything is done. */
  openGuide: () => void;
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
    code: string,
    callbacks: LobbyCallbacks,
  ) {
    this.towns = new TownChoice(callbacks.chooseTown);
    this.startButton = button('Start game', callbacks.startMatch, 'primary');
    this.readyButton = button('', () => callbacks.setReady(!this.ready), 'primary');
    // Which of the two it is depends on who is the host, which update() finds out.
    this.startButton.hidden = this.readyButton.hidden = true;
    this.root = el('section', { class: 'panel lobby' }, [
      el('div', { class: 'lobby-head' }, [
        el('h2', { text: 'Gather in the safehouse' }),
        iconButton('help', 'How to play', callbacks.openGuide),
        iconButton('settings', 'Menu, with voice chat and players', callbacks.openMenu),
      ]),
      roomCode(code),
      this.towns.root,
      el('div', { class: 'lobby-people' }, [
        this.players,
        this.hint,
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
      name: shownName(id, player),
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

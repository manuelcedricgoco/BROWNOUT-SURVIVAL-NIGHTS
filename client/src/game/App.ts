import type { User } from 'firebase/auth';
import { createFirebaseClient } from '../firebase/app';
import { AuthService, isSessionExpired } from '../firebase/AuthService';
import { PlayerDataService } from '../firebase/PlayerDataService';
import { findHeldSeat, holdSeat, releaseSeat } from '../multiplayer/heldSeat';
import { NetworkClient, type SurvivalRoomConnection } from '../multiplayer/NetworkClient';
import { createAuthScreen } from '../ui/AuthScreen';
import { ConnectionNotice } from '../ui/ConnectionNotice';
import { createDeleteAccountScreen } from '../ui/DeleteAccountScreen';
import { button, el } from '../ui/dom';
import { createMenuScreen, type MenuScreen } from '../ui/MenuScreen';
import { createProfileScreen } from '../ui/ProfileScreen';
import { createResultsScreen, type MatchSummary } from '../ui/ResultsScreen';
import { createTermsScreen } from '../ui/TermsScreen';
import type { ClientConfig } from './config';
import { acceptTerms, hasAcceptedTerms } from './terms';

/** What the web page about deleting an account links to. */
const DELETE_ACCOUNT = '#delete-account';

/** Moves between screens: sign in, choose a name, menu, match, results. */
export class App {
  private readonly auth: AuthService;
  private readonly data: PlayerDataService;
  private readonly network: NetworkClient;
  private readonly notice: ConnectionNotice;
  private user: User | null = null;
  /** Set while a logout that the player asked for on this page is under way. */
  private loggingOut = false;
  /** What the login says after an account was deleted. */
  private farewell = '';
  private endMatch: (() => void) | null = null;
  /** Ends the menu's live data. Set only while the menu is open or loading. */
  private stopWatching: (() => void) | null = null;

  constructor(
    private readonly root: HTMLElement,
    config: ClientConfig,
  ) {
    const firebase = createFirebaseClient(config);
    this.auth = new AuthService(firebase.auth);
    this.data = new PlayerDataService(firebase.firestore);
    this.network = new NetworkClient(config.serverUrl, (refresh) => this.getIdToken(refresh));
    this.notice = new ConnectionNotice(document.body);
  }

  start(): void {
    this.showLoading('Checking the fuse box');
    this.network.wake();
    this.auth.onChange((user) => {
      // Firebase also ends sessions by itself, for example after a password change elsewhere.
      const unexpected = !user && this.user !== null && !this.loggingOut;
      this.loggingOut = false;
      this.user = user;
      this.endMatch?.();
      this.endMatch = null;
      if (user) {
        this.welcome(user);
      } else {
        releaseSeat();
        const wanted =
          location.hash === DELETE_ACCOUNT && !this.farewell
            ? 'Log in to delete your account.'
            : '';
        const notice = unexpected ? 'You have been logged out. Log in to play again.' : wanted;
        this.show(createAuthScreen(this.auth, this.farewell || notice));
        this.farewell = '';
      }
    });
  }

  private async getIdToken(refresh = false): Promise<string> {
    try {
      return await this.auth.getIdToken(refresh);
    } catch (error) {
      if (isSessionExpired(error)) void this.auth.logout();
      throw error;
    }
  }

  /** Leaves the match first, so the place is given up and not held for someone who logged out. */
  private async logout(): Promise<void> {
    this.endMatch?.();
    this.endMatch = null;
    this.stopWatching?.();
    this.stopWatching = null;
    this.loggingOut = true;
    await this.auth.logout();
  }

  private welcome(user: User): void {
    if (location.hash === DELETE_ACCOUNT) {
      history.replaceState(null, '', location.pathname + location.search);
      this.showDeletion(user);
    } else if (hasAcceptedTerms()) {
      void this.returnToMatch(user);
    } else {
      // Also for accounts that are older than the terms.
      this.show(
        createTermsScreen({
          accept: () => {
            acceptTerms();
            this.welcome(user);
          },
          logout: () => void this.logout(),
        }),
      );
    }
  }

  private showDeletion(user: User): void {
    this.show(
      createDeleteAccountScreen({
        email: user.email ?? '',
        deleteAccount: async (password) => {
          await this.auth.confirmPassword(password);
          await this.network.deleteAccount();
          this.farewell = 'Your account was deleted, and everything we stored about you with it.';
          await this.logout();
        },
        cancel: () => this.welcome(user),
      }),
    );
  }

  /** After a page reload, goes back into the match if the server still holds the place. */
  private async returnToMatch(user: User): Promise<void> {
    const token = findHeldSeat(user.uid);
    if (token === null) return this.showMenu();
    releaseSeat();
    this.showLoading('Finding your way back');
    let room: SurvivalRoomConnection;
    try {
      room = await this.network.resume(token);
    } catch {
      // The match is over or the place was given up. That is not an error worth showing.
      if (this.user === user) await this.showMenu();
      return;
    }
    if (this.user === user) await this.play(room);
    else void room.leave();
  }

  private async showMenu(notice?: string): Promise<void> {
    const { user } = this;
    if (!user) return;
    this.showLoading('Loading your survivor');
    try {
      const profile = await this.data.getProfile(user.uid);
      if (this.user !== user) return;
      if (profile) this.openMenu(user, profile.displayName, notice);
      else this.showProfile(user);
    } catch (error) {
      if (this.user === user) this.showLoadError(error);
    }
  }

  /** Shows the menu when the player's record arrives and keeps it current while it is open. */
  private openMenu(user: User, displayName: string, notice: string | undefined): void {
    let menu: MenuScreen | null = null;
    let matches: Parameters<MenuScreen['setMatches']>[0] = [];

    const stopRecord = this.data.watchRecord(
      user.uid,
      (record) => {
        if (menu) {
          menu.setRecord(record);
          return;
        }
        menu = createMenuScreen({
          displayName,
          record,
          notice,
          join: async (request) => this.play(await this.network.join(request)),
          editName: () => this.showProfile(user, displayName),
          logout: () => void this.logout(),
          deleteAccount: () => this.showDeletion(user),
        });
        menu.setMatches(matches);
        // Replacing the loading screen must not stop the listeners that feed the menu.
        this.stopWatching = null;
        this.show(menu.root);
        this.stopWatching = stop;
      },
      (error) => {
        // With the menu already open, the last known numbers are better than an error page.
        if (menu) console.error('Live updates stopped:', error);
        else this.showLoadError(error);
      },
    );
    const stopMatches = this.data.watchRecentMatches(
      user.uid,
      (latest) => {
        matches = latest;
        menu?.setMatches(latest);
      },
      // History is a nice extra; a missing index should not block playing.
      (error) => console.error('Match history is unavailable:', error),
    );
    const stop = (): void => {
      stopRecord();
      stopMatches();
    };
    this.stopWatching = stop;
  }

  private showLoadError(error: unknown): void {
    console.error(error);
    this.show(
      el('main', { class: 'screen' }, [
        el('section', { class: 'panel' }, [
          el('h2', { text: 'Your profile did not load.' }),
          el('p', { text: 'Check your connection, then try again.' }),
          button('Try again', () => void this.showMenu(), 'primary'),
          button('Log out', () => void this.logout()),
        ]),
      ]),
    );
  }

  private showProfile(user: User, currentName?: string): void {
    this.show(
      createProfileScreen({
        ...(currentName === undefined ? {} : { currentName }),
        save: async (displayName) => {
          if (currentName === undefined) await this.data.createProfile(user.uid, displayName);
          else await this.data.updateDisplayName(user.uid, displayName);
          await this.showMenu();
        },
        cancel:
          currentName === undefined
            ? { label: 'Log out', run: () => void this.logout() }
            : { label: 'Cancel', run: () => void this.showMenu() },
      }),
    );
  }

  private async play(room: SurvivalRoomConnection): Promise<void> {
    this.showLoading('Walking into town');
    try {
      // Babylon.js is most of the download, so it loads with the first match and not the menu.
      const { GameSession } = await import('./GameSession');
      const container = el('div', { class: 'game' });
      this.show(container);
      const hold = (): void => {
        if (this.user) holdSeat({ uid: this.user.uid, token: room.reconnectionToken });
      };
      const session = new GameSession(container, room, {
        getIdToken: () => this.getIdToken(),
        seatChanged: hold,
        warn: (warning) => this.notice.setMatchWarning(warning),
        logout: () => void this.logout(),
        ended: (ending) => {
          releaseSeat();
          session.dispose();
          this.endMatch = null;
          if (ending.summary) this.showResults(ending.summary);
          else void this.showMenu(ending.notice);
        },
      });
      hold();
      this.endMatch = () => {
        releaseSeat();
        void room.leave();
        session.dispose();
      };
      session.start();
    } catch (error) {
      console.error(error);
      void room.leave();
      await this.showMenu('The game could not start. Your browser may not support WebGL.');
    }
  }

  private showResults(summary: MatchSummary): void {
    this.show(createResultsScreen(summary, () => void this.showMenu()));
  }

  private showLoading(message: string): void {
    this.show(
      el('main', { class: 'screen' }, [
        el('p', { class: 'loading', text: message, attributes: { role: 'status' } }),
      ]),
    );
  }

  private show(screen: HTMLElement): void {
    this.stopWatching?.();
    this.stopWatching = null;
    this.root.replaceChildren(screen);
  }
}

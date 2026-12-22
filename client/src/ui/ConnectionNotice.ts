import { el, setText } from './dom';

/** A bar above every screen that says when the connection is in trouble. */
export class ConnectionNotice {
  private readonly root = el('div', {
    class: 'connection-notice',
    attributes: { role: 'alert' },
  });
  private matchWarning: string | null = null;

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.append(this.root);
    window.addEventListener('online', () => this.update());
    window.addEventListener('offline', () => this.update());
    this.update();
  }

  /** A match knows more about its connection than the browser does. */
  setMatchWarning(warning: string | null): void {
    if (warning === this.matchWarning) return;
    this.matchWarning = warning;
    this.update();
  }

  private update(): void {
    const text =
      this.matchWarning ?? (navigator.onLine ? '' : 'You are offline. Check your connection.');
    setText(this.root, text);
    this.root.hidden = text === '';
  }
}

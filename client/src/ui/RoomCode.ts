import { el } from './dom';
import { iconButton, setIcon } from './icons';

/** The code that brings friends into the room, and back into it. */
export function roomCode(value: string): HTMLElement {
  const code = el('code', { text: value });
  const copy = iconButton('copy', 'Copy', () => {
    // Clipboard access needs a secure page; selecting the code always works.
    const select = (): void => window.getSelection()?.selectAllChildren(code);
    if (!navigator.clipboard) {
      select();
      return;
    }
    navigator.clipboard.writeText(value).then(() => {
      setIcon(copy, 'done', 'Copied');
      window.setTimeout(() => setIcon(copy, 'copy', 'Copy'), 1500);
    }, select);
  });
  return el('div', { class: 'room-code' }, [
    el('span', { class: 'muted', text: 'Room code' }),
    code,
    copy,
  ]);
}

import { describeAuthError } from '../firebase/AuthService';
import { AccountError } from '../multiplayer/deleteAccount';
import { button, el, runAction } from './dom';
import { passwordField } from './PasswordField';

/** Longer than a normal answer, so only a server that is still starting shows the message. */
const SLOW_MS = 5000;

export function createDeleteAccountScreen(options: {
  email: string;
  /** Rejects when the password is wrong or the server does not answer. */
  deleteAccount: (password: string) => Promise<void>;
  cancel: () => void;
}): HTMLElement {
  const password = passwordField('Password');
  password.input.autocomplete = 'current-password';
  const status = el('p', { class: 'form-error', attributes: { role: 'alert' } });
  const waiting = el('p', { class: 'muted', attributes: { role: 'status' } });
  const submit = el('button', {
    class: 'destructive',
    text: 'Delete my account',
    attributes: { type: 'submit' },
  });
  const cancel = button('Keep my account', options.cancel);
  const form = el('form', { class: 'panel' }, [
    el('h2', { text: 'Delete your account' }),
    el('p', {
      text: 'Your login, name, progress, achievements and numbers will be deleted at once. Nobody can bring them back.',
    }),
    el('p', {
      text: 'Matches you played with others stay in their history, without your name.',
    }),
    el('p', { class: 'muted', text: options.email }),
    password.root,
    waiting,
    status,
    submit,
    cancel,
  ]);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    password.hide();
    waiting.textContent = 'Deleting';
    const slow = setTimeout(() => {
      waiting.textContent = 'The game server is waking up. This can take about a minute.';
    }, SLOW_MS);
    void runAction(
      [password.input, password.reveal, submit, cancel],
      status,
      () => options.deleteAccount(password.input.value),
      describeDeletionError,
    ).finally(() => {
      clearTimeout(slow);
      waiting.textContent = '';
    });
  });
  return el('main', { class: 'screen' }, [form]);
}

function describeDeletionError(error: unknown): string {
  // Fetch rejects with a TypeError when there is no answer at all.
  if (error instanceof AccountError || error instanceof TypeError) {
    return 'Your account was not deleted. Check your connection, then try again in a minute.';
  }
  return describeAuthError(error);
}

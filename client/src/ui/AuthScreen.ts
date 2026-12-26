import { GAME_TAGLINE, GAME_TITLE } from '@brownout/shared';
import { describeAuthError, type AuthService } from '../firebase/AuthService';
import { button, el, field, runAction, titleBlock } from './dom';
import { acceptTerms } from '../game/terms';
import { consent, legalLinks } from './legal';
import { passwordField } from './PasswordField';

const MIN_PASSWORD_LENGTH = 8;

/** Login and registration. App reacts to the resulting authentication change. */
export function createAuthScreen(auth: AuthService, notice = ''): HTMLElement {
  let registering = false;

  const email = field('Email', { type: 'email', autocomplete: 'email' });
  const password = passwordField('Password');
  const agreement = consent();
  const status = el('p', { class: 'form-error', attributes: { role: 'alert' } });
  const submit = el('button', { class: 'primary', attributes: { type: 'submit' } });
  const toggle = button('', () => {
    registering = !registering;
    render();
  });
  const forgot = button('Forgot password', () => {
    if (!email.input.reportValidity()) return;
    void runAction(
      controls,
      status,
      async () => {
        await auth.resetPassword(email.input.value);
        // Worded the same either way, so this cannot be used to find out who has an account.
        status.textContent = 'If that email has an account, a reset link is on its way.';
      },
      describeAuthError,
    );
  });
  const controls = [
    ...[email.input, password.input, password.reveal],
    ...[agreement.input, submit, toggle, forgot],
  ];

  function render(): void {
    submit.textContent = registering ? 'Create account' : 'Log in';
    toggle.textContent = registering ? 'I already have an account' : 'Create an account';
    forgot.hidden = registering;
    agreement.root.hidden = !registering;
    // A hidden box that must be ticked would block the login without a word.
    agreement.input.required = registering;
    password.input.autocomplete = registering ? 'new-password' : 'current-password';
    password.input.minLength = registering ? MIN_PASSWORD_LENGTH : 0;
    status.textContent = '';
  }
  render();
  status.textContent = notice;

  const form = el('form', { class: 'panel' }, [
    email.root,
    password.root,
    agreement.root,
    status,
    submit,
    el('div', { class: 'row' }, [toggle, forgot]),
    legalLinks(),
  ]);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    // Browsers offer to save it only from a password box, and could remember it as plain text.
    password.hide();
    const { value: address } = email.input;
    const { value: secret } = password.input;
    void runAction(
      controls,
      status,
      async () => {
        // Before the account exists, because App goes on as soon as it does.
        if (registering) acceptTerms();
        await (registering ? auth.register(address, secret) : auth.login(address, secret));
      },
      describeAuthError,
    );
  });

  return el('main', { class: 'screen' }, [titleBlock(GAME_TITLE, GAME_TAGLINE), form]);
}

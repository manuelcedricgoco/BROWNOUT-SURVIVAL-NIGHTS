import { button, el } from './dom';
import { consent } from './legal';

/** For accounts that are new on this device, or older than the terms. */
export function createTermsScreen(options: {
  accept: () => void;
  logout: () => void;
}): HTMLElement {
  const agreement = consent();
  const form = el('form', { class: 'panel' }, [
    el('h2', { text: 'Before you go on' }),
    el('p', {
      text: 'Other people play here. Do not insult or threaten them, by voice or by name. You can report and block players in the menu of a match.',
    }),
    agreement.root,
    el('button', { class: 'primary', text: 'Continue', attributes: { type: 'submit' } }),
    button('Log out', options.logout),
  ]);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    options.accept();
  });
  return el('main', { class: 'screen' }, [form]);
}

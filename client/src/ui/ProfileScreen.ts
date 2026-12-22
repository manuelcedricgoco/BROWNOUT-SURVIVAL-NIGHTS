import { DISPLAY_NAME_MAX, displayNameSchema } from '@brownout/shared';
import { button, el, field, runAction } from './dom';

/** Chooses or changes the display name. */
export function createProfileScreen(options: {
  currentName?: string;
  save: (displayName: string) => Promise<void>;
  cancel: { label: string; run: () => void };
}): HTMLElement {
  const name = field('Name other survivors will see', {
    type: 'text',
    autocomplete: 'nickname',
    maxlength: String(DISPLAY_NAME_MAX),
  });
  name.input.value = options.currentName ?? '';
  const status = el('p', { class: 'form-error', attributes: { role: 'alert' } });
  const submit = el('button', {
    class: 'primary',
    text: 'Save name',
    attributes: { type: 'submit' },
  });

  const form = el('form', { class: 'panel' }, [
    el('h2', { text: options.currentName ? 'Change your name' : 'Who are you?' }),
    name.root,
    status,
    submit,
    button(options.cancel.label, options.cancel.run),
  ]);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const parsed = displayNameSchema.safeParse(name.input.value);
    if (!parsed.success) {
      status.textContent = parsed.error.issues[0]?.message ?? 'Choose another name.';
      return;
    }
    void runAction(
      [name.input, submit],
      status,
      () => options.save(parsed.data),
      () => 'Your name was not saved. Check your connection and try again.',
    );
  });
  return el('main', { class: 'screen' }, [form]);
}

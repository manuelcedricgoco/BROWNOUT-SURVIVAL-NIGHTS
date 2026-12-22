import { button, el, field, type Field } from './dom';

export interface PasswordField extends Field {
  readonly reveal: HTMLButtonElement;
  readonly hide: () => void;
}

const EYE = [
  'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z',
  'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
];
const CROSSED_OUT = 'M4 4l16 16';

/** A password box with a button that shows what was typed. */
export function passwordField(label: string): PasswordField {
  const { root, input } = field(label, {
    type: 'password',
    // Once visible it is a normal text box, which phones would otherwise "correct".
    autocapitalize: 'none',
    autocorrect: 'off',
    spellcheck: 'false',
  });
  const reveal = button('', () => show(input.type === 'password'), 'reveal');

  function show(visible: boolean): void {
    const { selectionStart, selectionEnd } = input;
    input.type = visible ? 'text' : 'password';
    // Changing the type moves the cursor to the start.
    if (document.activeElement === input) input.setSelectionRange(selectionStart, selectionEnd);
    const action = visible ? 'Hide password' : 'Show password';
    reveal.setAttribute('aria-label', action);
    reveal.title = action;
    reveal.replaceChildren(icon(visible ? [...EYE, CROSSED_OUT] : EYE));
  }
  show(false);
  // Keeps the cursor in the box, so the keyboard of a phone stays open.
  reveal.addEventListener('mousedown', (event) => event.preventDefault());

  return {
    // Beside the label and not in it, or screen readers would read the button as part of the name.
    root: el('div', { class: 'password' }, [root, reveal]),
    input,
    reveal,
    hide: () => show(false),
  };
}

function icon(paths: readonly string[]): SVGSVGElement {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const shape of paths) {
    const path = document.createElementNS(namespace, 'path');
    path.setAttribute('d', shape);
    svg.append(path);
  }
  return svg;
}

import title from './pictures/title.webp';

interface ElementOptions {
  class?: string;
  /** Always set as text, never as HTML, because some strings come from other players. */
  text?: string;
  attributes?: Record<string, string>;
  onClick?: () => void;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElementOptions = {},
  children: readonly (Node | null)[] = [],
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (options.class) element.className = options.class;
  if (options.text !== undefined) element.textContent = options.text;
  for (const [name, value] of Object.entries(options.attributes ?? {})) {
    element.setAttribute(name, value);
  }
  if (options.onClick) element.addEventListener('click', options.onClick);
  element.append(...children.filter((child) => child !== null));
  return element;
}

export function button(text: string, onClick: () => void, className = ''): HTMLButtonElement {
  return el('button', { text, onClick, class: className, attributes: { type: 'button' } });
}

export interface Field {
  readonly root: HTMLElement;
  readonly input: HTMLInputElement;
}

export function field(label: string, attributes: Record<string, string>): Field {
  const input = el('input', { attributes: { required: '', ...attributes } });
  return { root: el('label', { class: 'field' }, [el('span', { text: label }), input]), input };
}

/** The name of the game as a picture, and the line below it with the dead in red. */
export function titleBlock(name: string, tagline: string): HTMLElement {
  const words = tagline.split(/(\bdead\b)/).map((text) => {
    return text === 'dead' ? el('em', { text }) : document.createTextNode(text);
  });
  return el('header', { class: 'title' }, [
    el('h1', {}, [
      el('img', { attributes: { src: title, alt: name, width: '728', height: '238' } }),
    ]),
    el('p', { class: 'tagline' }, words),
  ]);
}

/** Runs an async action from a form or button: blocks repeats and shows failures. */
export async function runAction(
  controls: readonly (HTMLButtonElement | HTMLInputElement | HTMLSelectElement)[],
  status: HTMLElement,
  action: () => Promise<void>,
  describeError: (error: unknown) => string,
): Promise<void> {
  status.textContent = '';
  for (const control of controls) control.disabled = true;
  try {
    await action();
  } catch (error) {
    console.error(error);
    status.textContent = describeError(error);
  } finally {
    for (const control of controls) control.disabled = false;
  }
}

/** Skips the write when nothing changed, because this runs every frame. */
export function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

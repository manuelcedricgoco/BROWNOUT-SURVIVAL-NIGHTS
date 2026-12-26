import { el } from './dom';

/** Opens beside the game, so that nothing typed is lost. */
function pageLink(href: string, text: string): HTMLElement {
  return el('a', { text, attributes: { href, target: '_blank', rel: 'noopener' } });
}

const terms = (): HTMLElement => pageLink('/terms.html', 'terms of use');
const privacy = (): HTMLElement => pageLink('/privacy.html', 'privacy policy');

export function legalLinks(): HTMLElement {
  return el('p', { class: 'legal' }, [
    pageLink('/terms.html', 'Terms of use'),
    pageLink('/privacy.html', 'Privacy policy'),
  ]);
}

export interface Consent {
  readonly root: HTMLElement;
  readonly input: HTMLInputElement;
}

/** The tick without which nobody plays. */
export function consent(): Consent {
  const input = el('input', { attributes: { type: 'checkbox', required: '' } });
  const text = el('span', { text: 'I am at least 13 years old and accept the ' });
  text.append(terms(), ' and the ', privacy(), '.');
  return { root: el('label', { class: 'check consent' }, [input, text]), input };
}

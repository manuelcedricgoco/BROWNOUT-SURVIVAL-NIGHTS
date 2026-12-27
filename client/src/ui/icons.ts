import { el } from './dom';

const SVG = 'http://www.w3.org/2000/svg';

/** An arrow almost all the way round, for whatever turns or fills up again. */
const AROUND = 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.2v4.2h-4.2';
const FORK_AND_KNIFE = 'M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 3v18M17.5 21V3c-2.6 1.6-3.8 5-3.8 10h3.8';

/** Line drawings on a grid of 24. */
const PATHS = {
  // Voice chat
  microphone:
    'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6',
  speaker: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  ear: 'M7 10a5 5 0 0 1 10 0c0 4-4 4.5-4 8a2.5 2.5 0 0 1-4.6 1.4M10 10.5a2 2 0 0 1 4 0c0 1.6-1.6 1.8-1.8 3.2',

  // How the player and the vehicle are
  health: 'M12 20S4 15.2 4 9.4A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 8 2.2C20 15.2 12 20 12 20z',
  sprint:
    'M15 3.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM5 11l3.4-3.2 4.8.7-2.7 5 3.7 2.8L13 21M10 14.5 8.3 18H4M13.2 8.5l2.3 3h3.7',
  hunger: FORK_AND_KNIFE,
  thirst: 'M12 3.2s6.2 6.7 6.2 11.3a6.2 6.2 0 0 1-12.4 0C5.8 9.9 12 3.2 12 3.2z',
  battery: 'M3.5 8h14v8h-14zM20.5 10.5v3M7 10.8v2.4M10.5 10.8v2.4M14 10.8v2.4',
  car: 'M3.5 17v-4.5L6 7h12l2.5 5.5V17zM3.5 12.5h17M6 17v2.5M18 17v2.5M6.5 14.8h1.5M16 14.8h1.5',
  fuel: 'M5.5 9 9 5.5h9.5V20.5h-13zM12 5.5V3h4.5v2.5M9 11l6 6.5M15 11l-6 6.5',
  infected:
    'M12 3.5c-4.7 0-7.5 3-7.5 6.8 0 2.5 1.2 4.2 3 5.2v4h9v-4c1.8-1 3-2.7 3-5.2 0-3.8-2.8-6.8-7.5-6.8zM9 10v1.8M15 10v1.8M10.5 19.5V17M13.5 19.5V17',
  bandaged:
    'M4.8 14.2 14.2 4.8a3.5 3.5 0 0 1 5 5L9.8 19.2a3.5 3.5 0 0 1-5-5zM9.5 9.5l5 5M12 12h.01',
  slowed: 'M6 5.5l6 6 6-6M6 12.5l6 6 6-6',

  // The day and the work to do
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4',
  sunset:
    'M3 17.5h18M7 17.5a5 5 0 0 1 10 0M12 3v6M9 6.5 12 9.5l3-3M4.5 11.5l1.3 1.2M19.5 11.5l-1.3 1.2',
  sunrise:
    'M3 17.5h18M7 17.5a5 5 0 0 1 10 0M12 9.5v-6M9 6l3-3 3 3M4.5 11.5l1.3 1.2M19.5 11.5l-1.3 1.2',
  moon: 'M19.5 14.5A8.3 8.3 0 0 1 9.5 4.5a8.3 8.3 0 1 0 10 10z',
  repair:
    'M20 7.5a5 5 0 0 1-6.7 5.2L7.5 18.5a2.1 2.1 0 0 1-3-3l5.8-5.8A5 5 0 0 1 15.5 3l-2.8 3.3.5 3 3 .5z',
  boards:
    'M3.5 5h17v4h-17zM3.5 10.5h17v4h-17zM3.5 16h17v4h-17zM6.5 7h.01M17.5 7h.01M6.5 12.5h.01M17.5 12.5h.01M6.5 18h.01M17.5 18h.01',
  power: 'M13.5 3 5.5 13.5h5.7L10.3 21l8.2-11h-5.8z',
  done: 'M5 12.5l5 5L19.5 7',

  // What the buttons do
  aim: 'M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5',
  blade: 'M20 4l-4.8.8L7.2 12.8l4 4 8-8zM5 12.2l6.8 6.8M8 16l-4 4',
  throw:
    'M5.5 16.2a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6zM6.5 13C8.5 8 13 5.5 19 7.5M15.8 3.8l3.7 3.8-4.7 2.5',
  horn: 'M5.8 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM8.6 12h3.4c3 0 4.5-2 6-5v10c-1.5-3-3-5-6-5M20.8 9.5v5',
  jump: 'M6 11.5l6-6 6 6M6 18.5l6-6 6 6',
  climb: 'M7.5 3v18M16.5 3v18M7.5 7h9M7.5 12h9M7.5 17h9',
  wheel:
    'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 9.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM3.7 11.2l6.2.2M20.3 11.2l-6.2.2M12 14.2v6.3',
  hand: 'M8 13V6.3a1.5 1.5 0 0 1 3 0V11M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v6M17 12V8.8a1.4 1.4 0 0 1 2.8 0V15c0 3.7-2.3 6-5.8 6-3 0-4.5-1.2-6-3.8l-3-4.7c-.9-1.6 1.2-2.9 2.3-1.5L8 13',
  exit: 'M13 4H5v16h8M10 12h10.5M16.8 8.3l3.7 3.7-3.7 3.7',
  build: 'M13.2 8.8 4 18l2.5 2.5 9.2-9.2M9.5 5.5C12 3 15.5 3.2 17.5 5.2L21 8.7l-3.5 3.5-7-7',
  reload: `${AROUND}M10.3 15.5v-4c0-1.5.7-2.5 1.7-3.3 1 .8 1.7 1.8 1.7 3.3v4z`,
  turn: AROUND,
  phone:
    'M7.5 2.5h9a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1zM10.5 18.8h3',
  swap: 'M4 8h15M15.3 4.3 19 8l-3.7 3.7M20 16H5M8.7 12.3 5 16l3.7 3.7',
  shout: 'M4 9.8v4.4l10.5 4.3v-13zM7 15.3V20h3.2v-3.3M17.5 9l3-1.8M18 12h3.3M17.5 15l3 1.8',
  light:
    'M3 9.8h8.5v4.4H3zM11.5 9.8 15.5 7v10l-4-2.8M18.3 9l2.5-1.3M18.8 12h2.7M18.3 15l2.5 1.3M6.5 12h1.5',
  map: 'M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20zM9 4v13.5M15 6.5V20',
  bag: 'M5.5 20.5V10a6.5 6.5 0 0 1 13 0v10.5zM9.5 4V2.8h5V4M8.5 20.5V14h7v6.5M9.5 9.3h5',
  settings:
    'M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1',
  close: 'M6 6l12 12M18 6L6 18',

  // The bag
  drop: 'M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5M4.5 20h15',
  store: 'M4 11v9.5h16V11M12 3v12M8 11l4 4 4-4',
  take: 'M4 14v6.5h16V14M12 16V4M8 8l4-4 4 4',
  takeAll: 'M4 15v5.5h16V15M8.5 16V5M5.5 8l3-3 3 3M15.5 16V5M12.5 8l3-3 3 3',
  wear: 'M8.5 3.8 3.5 7l2 4.2L7.8 10v10.5h8.4V10l2.3 1.2 2-4.2-5-3.2a3.5 3.5 0 0 1-7 0z',
  vest: 'M7 3.5v5.5c0 1.5-1.5 2-1.5 4v7.5h13V13c0-2-1.5-2.5-1.5-4V3.5h-3a2 2 0 0 1-4 0zM12 5.5v15M8 14.5h1.5M14.5 14.5H16',
  drink: 'M10 3h4v3.5c0 1.5 2.5 2.2 2.5 4.5v9.5h-9V11c0-2.3 2.5-3 2.5-4.5zM7.5 13h9',
  heal: 'M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z',
  bullet: 'M9 20.5v-9c0-3 1.3-6 3-8 1.7 2 3 5 3 8v9zM9 16.5h6',
  erase: 'M8.5 5.5H20.5v13H8.5L3 12zM11.5 9.5l5 5M16.5 9.5l-5 5',

  // The menus
  play: 'M7.5 4.5 19 12 7.5 19.5z',
  fullScreen: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  help: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9.3 9.6a2.7 2.7 0 1 1 4 2.4c-.9.5-1.3 1-1.3 2M12 16.8h.01',
  keys: 'M3 6.5h18v11H3zM6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9',
  flag: 'M5.5 21V3.5M5.5 4.5h12l-2.8 4.2 2.8 4.3h-12',
  block: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM6 6l12 12',
  copy: 'M8.5 8.5h11v12h-11zM15.5 8.5v-5h-11v12h4',
} as const;

export type IconName = keyof typeof PATHS;
const CROSSED_OUT = 'M4 4l16 16';

/** Decoration only: the element around it needs a name in words. */
export function icon(name: IconName, on = true): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', on ? PATHS[name] : PATHS[name] + CROSSED_OUT);
  svg.append(path);
  return svg;
}

/** Gives a button a picture and says in words what it does. Cheap when nothing changed. */
export function setIcon(element: HTMLElement, name: IconName, label: string, on = true): void {
  const key = `${name} ${on}`;
  if (element.dataset['icon'] !== key) {
    element.dataset['icon'] = key;
    element.querySelector(':scope > .icon')?.remove();
    element.prepend(icon(name, on));
  }
  if (element.getAttribute('aria-label') === label) return;
  element.setAttribute('aria-label', label);
  element.title = label;
}

/** A button with only a picture on it. Whoever points at it, or has it read out, gets the words. */
export function iconButton(
  name: IconName,
  label: string,
  onClick: () => void,
  className = '',
): HTMLButtonElement {
  const element = el('button', {
    class: `icon-button ${className}`.trim(),
    attributes: { type: 'button' },
    onClick,
  });
  setIcon(element, name, label);
  return element;
}

/** For menus, where there is room for a word next to the picture. */
export function labelledButton(
  name: IconName,
  label: string,
  onClick: () => void,
  className = '',
): HTMLButtonElement {
  return el(
    'button',
    {
      class: `labelled ${className}`.trim(),
      attributes: { type: 'button' },
      onClick,
    },
    [icon(name), el('span', { text: label })],
  );
}

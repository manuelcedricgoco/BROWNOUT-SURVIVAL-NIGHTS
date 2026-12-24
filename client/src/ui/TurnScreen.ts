import { button, el } from './dom';
import { enterFullscreen } from './fullscreen';
import { icon } from './icons';

/** Long enough for a phone to turn its screen. */
const TURNING_MS = 900;

/**
 * Covers the whole page while a phone is held upright, because the game is played sideways. The
 * styles show and hide it. Browsers only turn the screen after a tap, so it cannot happen by itself.
 */
export function createTurnScreen(): HTMLElement {
  // Where the browser cannot turn the screen, as on iPhones, the player has to.
  const help = el('p', {
    class: 'turn-help',
    text: 'Turn your phone sideways. If the picture stays upright, switch off the rotation lock, or open this page in Chrome or Safari.',
    attributes: { role: 'status' },
  });
  // Nobody is locked out by a phone that does not turn, such as inside a chat app.
  const upright = button('Play upright', () => root.remove());
  help.hidden = true;
  upright.hidden = true;

  const turn = async (): Promise<void> => {
    await enterFullscreen(true);
    await new Promise((resolve) => window.setTimeout(resolve, TURNING_MS));
    const isStuck = window.matchMedia('(orientation: portrait)').matches;
    help.hidden = !isStuck;
    upright.hidden = !isStuck;
  };
  const root = el('section', { class: 'screen turn-screen' }, [
    el('button', { class: 'turn', onClick: () => void turn(), attributes: { type: 'button' } }, [
      icon('phone'),
      el('span', { text: 'Tap to turn' }),
    ]),
    help,
    upright,
  ]);
  return root;
}

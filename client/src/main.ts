import './ui/styles.css';
import './ui/inventory.css';
import './ui/map.css';
import './ui/voice.css';
import './ui/guide.css';
import { App } from './game/App';
import { loadClientConfig } from './game/config';
import { el } from './ui/dom';
import { createTurnScreen } from './ui/TurnScreen';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('#app is missing from index.html');

document.body.append(createTurnScreen());

try {
  new App(root, loadClientConfig()).start();
} catch (error) {
  // Almost always a missing environment file, so show the reason instead of a blank page.
  root.replaceChildren(
    el('main', { class: 'screen' }, [
      el('p', {
        class: 'form-error',
        text: error instanceof Error ? error.message : String(error),
      }),
    ]),
  );
  throw error;
}

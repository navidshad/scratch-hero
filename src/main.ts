import './styles.css';
import type { Screen, Unmount } from './app';
import { connectScreen } from './screens/connect';
import { practiceScreen } from './screens/practice';
import { resultsScreen } from './screens/results';

const routes: Record<string, Screen> = {
  connect: connectScreen,
  practice: practiceScreen,
  results: resultsScreen,
};

const root = document.getElementById('app')!;
let unmount: Unmount | void;

function route() {
  const [name, param] = location.hash.replace(/^#\/?/, '').split('/');
  const screen = routes[name];
  if (!screen) {
    location.replace('#/connect');
    return;
  }
  unmount?.();
  root.innerHTML = '';
  window.scrollTo(0, 0);
  unmount = screen(root, param);
}

window.addEventListener('hashchange', route);
route();

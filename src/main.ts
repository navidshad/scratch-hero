import './styles.css';
import type { Screen, Unmount } from './app';
import { connectScreen } from './screens/connect';
import { practiceScreen } from './screens/practice';
import { resultsScreen } from './screens/results';
import { lessonsScreen } from './screens/lessons';
import { homeScreen } from './screens/home';
import { isSetupDone } from './storage';
import { initNav } from './nav';

const routes: Record<string, Screen> = {
  home: homeScreen,
  connect: connectScreen,
  practice: practiceScreen,
  results: resultsScreen,
  lessons: lessonsScreen,
  free: (root) => practiceScreen(root, 'free'),
};

/** Screens that need setup done first. */
const NEEDS_SETUP = ['lessons', 'practice', 'free', 'results'];

const root = document.getElementById('app')!;
let unmount: Unmount | void;

function route() {
  const [name, param] = location.hash.replace(/^#\/?/, '').split('/');
  const screen = routes[name];
  if (!screen) {
    location.replace('#/home');
    return;
  }
  // Lessons and play wait for setup: until then they go to it.
  if (!isSetupDone() && NEEDS_SETUP.includes(name)) {
    location.replace('#/connect');
    return;
  }
  unmount?.();
  root.innerHTML = '';
  window.scrollTo(0, 0);
  unmount = screen(root, param);
}

initNav();
window.addEventListener('hashchange', route);
route();

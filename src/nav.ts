import { LOGO, MENU_ICON } from './app';
import { exerciseById, exercisesFor, SCRATCH_TYPES, scratchById } from './music/catalog';
import { isSetupDone, loadSettings } from './storage';
import { versionLink } from './version';

/**
 * The app-wide menu: a drawer that slides in from the left, opened by the
 * ≡ button every screen puts in its top-left corner (menuButton() in app.ts). It lives
 * outside the screens, so it is the same everywhere; add new pages to
 * PAGES below.
 *
 * Only the user closes it: with the ≡ button (inside the drawer it sits in
 * the same corner) or by clicking the dimmed page. Picking an item keeps it
 * open, so you can jump between exercises; it just updates to the new page.
 */

interface Page {
  hash: string;
  label: string;
  icon: string;
  /** Open before setup is done (the rest wait for it). */
  always?: boolean;
}

const icon = (d: string) =>
  `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="${d}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const PAGES: Page[] = [
  { hash: '#/home', label: 'Home', icon: icon('M3 9.5 10 4l7 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z') },
  { hash: '#/connect', label: 'Setup', icon: icon('M10 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4'), always: true },
  { hash: '#/lessons', label: 'All lessons', icon: icon('M4 4h5a2 2 0 0 1 2 2v10a2 2 0 0 0-2-2H4zM16 4h-5M16 4v10h-5') },
  { hash: '#/free', label: 'Free play', icon: icon('M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 9.5v1M10 3v3') },
  { hash: 'guide/', label: 'Practice guide', icon: icon('M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM8 8a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2M10 14v.01'), always: true },
];

/**
 * `root`: the way from this page to the app's page. Empty in the app; '../'
 * on the practice guide (guide/), so the menu's links lead back into the app.
 */
export function initNav(root = ''): void {
  const scrim = document.createElement('div');
  scrim.className = 'nav-scrim';
  const drawer = document.createElement('nav');
  drawer.className = 'nav-drawer';
  drawer.id = 'nav-drawer';
  drawer.setAttribute('aria-label', 'Main menu');
  drawer.setAttribute('aria-hidden', 'true');
  drawer.inert = true;
  document.body.append(scrim, drawer);

  let opener: HTMLElement | null = null;
  const isOpen = () => document.body.classList.contains('nav-open');

  /**
   * Build the drawer. `autoOpen`: open the current exercise's group (when the
   * menu opens). On a redraw while open it is false: only the groups the user
   * opened stay open (the hashchange handler restores them).
   */
  const render = (autoOpen: boolean) => {
    const here = /\/guide\/(index\.html)?$/.test(location.pathname) ? 'guide/' : location.hash.split('/').slice(0, 2).join('/');
    const exId = location.hash.startsWith('#/practice/') ? location.hash.split('/')[2] : null;
    // The exercise in the address wins: on a page change this runs before
    // the practice screen saves it as the last exercise.
    const last = exerciseById(exId ?? loadSettings().exerciseId);
    const lastType = scratchById(last.scratchId);
    const ready = isSetupDone();
    drawer.innerHTML = `
      <div class="nav-head">
        <button class="icon-btn menu-btn" data-menu-close aria-label="Close menu" aria-expanded="true">${MENU_ICON}</button>
        <a class="brand" href="${root}#/home">${LOGO}<span>SCRATCH HERO</span></a>
      </div>
      <ul class="nav-pages">
        ${PAGES.filter((p) => ready || p.always || p.hash === '#/home')
          .map(
            (p) =>
              `<li><a href="${root}${p.hash}"${p.hash === here ? ' aria-current="page"' : ''}>${p.icon}<span>${p.label}</span></a></li>`,
          )
          .join('')}
        ${ready ? '' : '<li class="nav-locked">Lessons and free play open once setup is done.</li>'}
        <li${ready ? '' : ' class="hidden"'}><a href="${root}#/practice/${last.id}"${here === '#/practice' ? ' aria-current="page"' : ''}>${icon('M6 4l10 6-10 6z')}<span>Practice<small>${lastType.name} · ${last.title}</small></span></a></li>
      </ul>
      <h2 class="nav-title${ready ? '' : ' hidden'}">Lessons</h2>
      <div class="nav-lessons${ready ? '' : ' hidden'}">
        ${SCRATCH_TYPES.filter((t) => t.playable)
          .map(
            (t) => `
          <details${autoOpen && t.id === last.scratchId ? ' open' : ''}>
            <summary>${t.name}<span>${exercisesFor(t.id).length}</span></summary>
            <ol>${exercisesFor(t.id)
              .map(
                (e, i) =>
                  `<li><a href="${root}#/practice/${e.id}"${e.id === exId ? ' aria-current="page"' : ''}><b>${i + 1}</b>${e.title}</a></li>`,
              )
              .join('')}</ol>
          </details>`,
          )
          .join('')}
      </div>
      <footer class="nav-foot">Scratch Hero ${versionLink('nav-version')}</footer>`;
  };

  const open = (from: HTMLElement | null) => {
    opener = from;
    render(true);
    drawer.inert = false;
    drawer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('nav-open');
    document.querySelectorAll('[data-menu-open]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
    (drawer.querySelector('[aria-current="page"]') ?? drawer.querySelector('a'))?.scrollIntoView({ block: 'nearest' });
    drawer.querySelector<HTMLElement>('[data-menu-close]')?.focus();
  };

  const close = () => {
    if (!isOpen()) return;
    document.body.classList.remove('nav-open');
    drawer.inert = true;
    drawer.setAttribute('aria-hidden', 'true');
    document.querySelectorAll('[data-menu-open]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    if (opener?.isConnected) opener.focus();
    opener = null;
  };

  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const btn = t.closest<HTMLElement>('[data-menu-open]');
    if (btn) {
      e.stopPropagation();
      isOpen() ? close() : open(btn);
    } else if (t.closest('[data-menu-close]') || t === scrim) {
      close();
    }
  });

  // Capture phase, so while the menu is open its keys don't reach the screen below
  // (Esc would otherwise also stop a practice run).
  window.addEventListener(
    'keydown',
    (e) => {
      if (!isOpen()) return;
      if (e.code === 'Escape') {
        e.stopImmediatePropagation();
        e.preventDefault();
        close();
      } else if (e.code === 'Enter' || e.code === 'Space' || e.code.startsWith('Arrow')) {
        // Let the menu use these (links, <details>) without starting or steering a run.
        e.stopImmediatePropagation();
      } else if (e.code === 'Tab') {
        // Keep focus inside the open drawer.
        const items = [...drawer.querySelectorAll<HTMLElement>('a, button, summary')].filter((x) => x.offsetParent);
        const first = items[0];
        const lastItem = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          lastItem.focus();
        } else if (!e.shiftKey && document.activeElement === lastItem) {
          e.preventDefault();
          first.focus();
        }
      }
    },
    true,
  );

  // A new page under the open menu: redraw it to mark the new page, keeping
  // which groups are open, where it is scrolled to, and the focused item.
  window.addEventListener('hashchange', () => {
    if (!isOpen()) return;
    const openGroups = [...drawer.querySelectorAll('details[open] summary')].map((s) => s.firstChild?.textContent);
    const focused = (document.activeElement as HTMLElement | null)?.getAttribute('href');
    const scroll = drawer.scrollTop;
    render(false);
    drawer.querySelectorAll('details').forEach((d) => {
      if (openGroups.includes(d.querySelector('summary')?.firstChild?.textContent)) d.open = true;
    });
    drawer.scrollTop = scroll;
    if (focused) drawer.querySelector<HTMLElement>(`[href="${focused}"]`)?.focus();
  });
}

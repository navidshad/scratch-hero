import type { Summary } from './game/scoring';

/** A finished run, handed from Practice to Results. */
export interface RunResult {
  exerciseId: string;
  bpm: number;
  /** How long the run lasted (s), count-in not included. */
  seconds: number;
  summary: Summary;
}

export const session: { lastRun: RunResult | null } = { lastRun: null };

export type Unmount = () => void;
export type Screen = (root: HTMLElement, param?: string) => Unmount | void;

export const LOGO = `<svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true"><circle cx="14" cy="14" r="12" stroke="#38bdf8" stroke-width="2.5"/><circle cx="14" cy="14" r="3" fill="#38bdf8"/><path d="M14 2v6" stroke="#fbbf24" stroke-width="2.5" stroke-linecap="round"/></svg>`;

export const MENU_ICON = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

/** Listen to a rhythm (the computer plays it), and stop it. */
export const LISTEN_ICON = `<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor"/><path d="M13 7a4 4 0 0 1 0 6M15.5 4.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
export const STOP_ICON = `<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor"/></svg>`;

/** The ≡ button that opens the app menu (src/nav.ts). Put it at the left of a screen's header. */
export const menuButton = () =>
  `<button class="icon-btn menu-btn" data-menu-open aria-label="Open menu" aria-haspopup="dialog" aria-controls="nav-drawer" aria-expanded="false">${MENU_ICON}</button>`;

export const topbar = (meta: string) =>
  `<header class="topbar"><div class="topbar-l">${menuButton()}<a class="brand" href="#/connect">${LOGO}<span>SCRATCH HERO</span></a></div><span class="meta">${meta}</span></header>`;

export const go = (hash: string) => {
  location.hash = hash;
};

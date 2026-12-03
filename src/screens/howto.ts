/**
 * Small animated pictures that show each "learn" move on a controller,
 * seen from above. They only animate on the row the user is on
 * (CSS: `.learn-row.current .howto …`).
 */

const PLATTER = `
  <circle cx="40" cy="40" r="30" fill="#1b2030" stroke="#2a3142" stroke-width="2"/>
  <circle cx="40" cy="40" r="22" fill="none" stroke="#232938" stroke-width="1.5"/>
  <circle cx="40" cy="40" r="9" fill="#232938"/>
  <circle cx="40" cy="40" r="2.5" fill="#4a5266"/>`;

/** Crossfader: the cap slides from one end to the other and back. */
export const HOWTO_FADER = `
<svg class="howto-svg" viewBox="0 0 80 80" width="80" height="80" fill="none" role="img" aria-label="Slide the crossfader from left to right and back">
  <rect x="4" y="22" width="72" height="36" rx="8" fill="#1b2030" stroke="#2a3142" stroke-width="2"/>
  <rect x="12" y="38" width="56" height="4" rx="2" fill="#0b0d12"/>
  <g class="hz-fader-cap">
    <rect x="34" y="28" width="12" height="24" rx="3" fill="#e9ecf4"/>
    <rect x="34" y="39" width="12" height="2" fill="#8e97ab"/>
  </g>
  <path d="M10 14l-5 4 5 4M70 14l5 4-5 4M5 18h70" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>
</svg>`;

/** Jog: a finger on the platter turns it one full turn forward, then back. */
export const HOWTO_JOG = `
<svg class="howto-svg" viewBox="0 0 80 80" width="80" height="80" fill="none" role="img" aria-label="Turn the jog wheel one full turn forward, then one full turn back">
  ${PLATTER}
  <path d="M40 4A36 36 0 1 1 22 8.8" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3 4" stroke-linecap="round" opacity=".7"/>
  <path d="M22 8.8l-2.5 5.4M22 8.8l-6-.5" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity=".7"/>
  <g class="hz-jog-turn">
    <path d="M40 40V12" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
    <circle cx="40" cy="17" r="7" fill="#e9ecf4" fill-opacity=".9" stroke="#0b0d12" stroke-width="2"/>
  </g>
</svg>`;

/** Touch: a hand presses flat on top of the platter, the platter lights up. */
/** A deck's Play button (the round ▶‖ key at the bottom of each deck), pressed. */
export const HOWTO_PLAY = `
<svg class="howto-svg" viewBox="0 0 80 80" width="80" height="80" fill="none" role="img" aria-label="Press the Play button on each deck">
  <rect x="12" y="20" width="56" height="40" rx="10" fill="#1b1f2b" stroke="#3a4152" stroke-width="2"/>
  <g class="hz-play-key">
    <circle cx="40" cy="40" r="13" fill="#262c3b" stroke="#34d399" stroke-width="2.5"/>
    <path d="M34 34v12l9-6z" fill="#34d399"/>
    <path d="M45 34v12M48.5 34v12" stroke="#34d399" stroke-width="2" stroke-linecap="round"/>
  </g>
</svg>`;

export const HOWTO_TOUCH = `
<svg class="howto-svg" viewBox="0 0 80 80" width="80" height="80" fill="none" role="img" aria-label="Rest your hand flat on top of the jog wheel">
  ${PLATTER}
  <circle class="hz-touch-ring" cx="40" cy="40" r="30" stroke="#34d399" stroke-width="3"/>
  <g class="hz-touch-hand">
    <rect x="28" y="30" width="24" height="22" rx="9" fill="#e9ecf4" fill-opacity=".92"/>
    <rect x="29" y="16" width="5" height="18" rx="2.5" fill="#e9ecf4" fill-opacity=".92"/>
    <rect x="35.5" y="13" width="5" height="20" rx="2.5" fill="#e9ecf4" fill-opacity=".92"/>
    <rect x="42" y="14" width="5" height="19" rx="2.5" fill="#e9ecf4" fill-opacity=".92"/>
    <rect x="48" y="19" width="4.5" height="15" rx="2.25" fill="#e9ecf4" fill-opacity=".92"/>
    <rect x="19" y="34" width="12" height="5" rx="2.5" transform="rotate(-30 25 36.5)" fill="#e9ecf4" fill-opacity=".92"/>
  </g>
</svg>`;

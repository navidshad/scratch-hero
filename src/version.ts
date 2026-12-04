/** Set at build time from package.json (see vite.config.ts). */
declare const __APP_VERSION__: string;

export const VERSION = __APP_VERSION__;

/** The GitHub release page of this version (the release workflow publishes it when the version reaches main). */
export const RELEASE_URL = `https://github.com/navidshad/scratch-hero/releases/tag/v${VERSION}`;

/** A small "v1.2.3" link to this version's release notes. */
export const versionLink = (cls: string) =>
  `<a class="${cls}" href="${RELEASE_URL}" target="_blank" rel="noopener" title="What's new in this version">v${VERSION}</a>`;

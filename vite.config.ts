import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** The app's version, from package.json (`npm run version:*` sets it; merging it to main releases it). */
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// Relative base so the build works under https://<user>.github.io/<repo>/
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
});

import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { guidePage, homeHeadTags, seoFiles, staticSummary } from './src/seo';

/** The app's version, from package.json (`npm run version:*` sets it; merging it to main releases it). */
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

/**
 * Search and AI-assistant files (see src/seo.ts): adds the static summary and
 * structured data to index.html, fills in the practice guide page
 * (guide/index.html), and writes llms.txt, llms-full.txt, robots.txt and
 * sitemap.xml. The dev server serves them too.
 */
function seo(): Plugin {
  const files = () => seoFiles(version, new Date().toISOString().slice(0, 10));
  return {
    name: 'scratch-hero-seo',
    transformIndexHtml: {
      // Before Vite reads the page, so the guide's own script gets bundled.
      order: 'pre',
      handler(html, ctx) {
        if (ctx.path.startsWith('/guide/')) return guidePage(version);
        return html
          .replace('</head>', `${homeHeadTags(version)}\n</head>`)
          .replace('<div id="app"></div>', `<div id="app">${staticSummary()}</div>`);
      },
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(files())) this.emitFile({ type: 'asset', fileName, source });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0].replace(/^\//, '');
        const body = files()[path];
        if (!body) return next();
        const type = path.endsWith('.xml') ? 'application/xml' : 'text/plain';
        res.setHeader('Content-Type', `${type}; charset=utf-8`);
        res.end(body);
      });
    },
  };
}

// Relative base so the build works under https://<user>.github.io/<repo>/
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  plugins: [seo()],
  build: {
    rollupOptions: {
      // Two pages: the app, and the practice guide.
      input: { main: 'index.html', guide: 'guide/index.html' },
    },
  },
});

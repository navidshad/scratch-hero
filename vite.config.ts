import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { homeHeadTags, seoFiles, staticSummary } from './src/seo';

/** The app's version, from package.json (`npm run version:*` sets it; merging it to main releases it). */
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

/**
 * Search and AI-assistant files (see src/seo.ts): adds the static summary and
 * structured data to index.html, and writes the guide page, llms.txt,
 * llms-full.txt, robots.txt and sitemap.xml. The dev server serves them too.
 */
function seo(): Plugin {
  const files = () => seoFiles(version, new Date().toISOString().slice(0, 10));
  return {
    name: 'scratch-hero-seo',
    transformIndexHtml(html) {
      return html
        .replace('</head>', `${homeHeadTags(version)}\n</head>`)
        .replace('<div id="app"></div>', `<div id="app">${staticSummary()}</div>`);
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(files())) this.emitFile({ type: 'asset', fileName, source });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0].replace(/^\//, '').replace(/^guide\/?$/, 'guide/index.html');
        const body = files()[path];
        if (!body) return next();
        const type = path.endsWith('.html') ? 'text/html' : path.endsWith('.xml') ? 'application/xml' : 'text/plain';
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
});

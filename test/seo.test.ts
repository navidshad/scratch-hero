import { describe, expect, it } from 'vitest';
import { EXERCISES, SCRATCH_TYPES } from '../src/music/catalog';
import { GUIDE_URL, SITE_URL, guidePage, homeHeadTags, seoFiles, staticSummary } from '../src/seo';

const files = { ...seoFiles('9.9.9', '2026-01-02'), 'guide/index.html': guidePage('9.9.9') };

/** Every JSON-LD block in a page, parsed (throws if one is not valid JSON). */
const jsonLd = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

describe('seo files', () => {
  it('writes every file', () => {
    expect(Object.keys(seoFiles('9.9.9', '2026-01-02')).sort()).toEqual(['llms-full.txt', 'llms.txt', 'robots.txt', 'sitemap.xml']);
  });

  it('lists both pages in the sitemap, and the sitemap in robots.txt', () => {
    expect(files['sitemap.xml']).toContain(`<loc>${SITE_URL}</loc>`);
    expect(files['sitemap.xml']).toContain(`<loc>${GUIDE_URL}</loc>`);
    expect(files['sitemap.xml']).toContain('<lastmod>2026-01-02</lastmod>');
    expect(files['robots.txt']).toContain(`Sitemap: ${SITE_URL}sitemap.xml`);
  });

  it('covers every scratch and exercise in the guide and llms-full.txt', () => {
    for (const t of SCRATCH_TYPES) {
      expect(files['guide/index.html']).toContain(`id="${t.id}"`);
      expect(files['llms-full.txt']).toContain(`#### ${t.name} scratch`);
    }
    for (const e of EXERCISES) expect(files['llms-full.txt']).toContain(`${e.title} (`);
  });

  it('starts llms.txt with a title and a summary quote (llmstxt.org)', () => {
    expect(files['llms.txt']).toMatch(/^# Scratch Hero\n\n> /);
  });

  it('has valid structured data on both pages', () => {
    const [app] = jsonLd(homeHeadTags('9.9.9'));
    expect(app['@type']).toBe('WebApplication');
    expect(app.softwareVersion).toBe('9.9.9');
    const [guide] = jsonLd(files['guide/index.html']);
    expect(guide['@graph'].map((n: { '@type': string }) => n['@type'])).toEqual(['Course', 'HowTo', 'FAQPage']);
  });

  it('gives crawlers without JavaScript a heading and a way to the guide', () => {
    const html = staticSummary();
    expect(html).toContain('<h1>');
    expect(html).toContain('href="./guide/"');
  });
});

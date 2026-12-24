import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SITE_URL, TOOL_PAGES, TOOLS_HUB, seoFiles } from '../../src/seo/toolPages';
import { TOOL_GROUPS, TOOL_LINKS } from '../../src/seo/toolLinks';

const files = seoFiles();
const slugs = [TOOLS_HUB.slug, ...TOOL_PAGES.map((p) => p.slug)];
const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8')) as {
  rewrites: { source: string; destination: string }[];
};

const tag = (html: string, re: RegExp) => re.exec(html)?.[1];

describe('SEO tool pages', () => {
  it('writes one page for every tool, the hub, privacy/terms and the sitemap', () => {
    expect(Object.keys(files).sort()).toEqual(
      [...slugs.map((s) => `${s}.html`), 'privacy.html', 'terms.html', 'sitemap.xml'].sort()
    );
  });

  it('gives every page its own title, description and canonical address', () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const slug of slugs) {
      const html = files[`${slug}.html`];
      const title = tag(html, /<title>([^<]+)<\/title>/)!;
      const description = tag(html, /<meta name="description" content="([^"]+)"/)!;
      expect(title.length, slug).toBeLessThanOrEqual(90);
      expect(description.length, slug).toBeGreaterThan(70);
      expect(description.length, slug).toBeLessThanOrEqual(170);
      titles.add(title);
      descriptions.add(description);
      expect(tag(html, /<link rel="canonical" href="([^"]+)"/)).toBe(`${SITE_URL}/${slug}`);
      expect(html.match(/<h1>/g)).toHaveLength(1);
      expect(html).toContain('<a class="cta" href="/">Open the editor</a>');
    }
    expect(titles.size).toBe(slugs.length);
    expect(descriptions.size).toBe(slugs.length);
  });

  it('links only to pages that exist', () => {
    const known = new Set(['/', ...slugs.map((s) => `/${s}`), '/favicon.svg?v=3', '/apple-touch-icon.png']);
    for (const slug of slugs) {
      for (const [, href] of files[`${slug}.html`].matchAll(/(?:href|src)="([^"]+)"/g)) {
        if (href.startsWith(SITE_URL)) continue;
        expect(known.has(href), `${slug} links to ${href}`).toBe(true);
      }
    }
  });

  it('has valid structured data that cannot close its script tag', () => {
    for (const slug of slugs) {
      const blocks = [...files[`${slug}.html`].matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
      expect(blocks.length, slug).toBeGreaterThan(0);
      for (const [, json] of blocks) {
        expect(json).not.toContain('<');
        expect(() => JSON.parse(json)).not.toThrow();
      }
    }
  });

  it('runs no script, so the site security policy needs no change', () => {
    for (const slug of slugs) {
      const scripts = files[`${slug}.html`].match(/<script(?![^>]*application\/ld\+json)[^>]*>/g);
      expect(scripts, slug).toBeNull();
    }
  });

  it('links from the start screen to every tool page', () => {
    expect(TOOL_LINKS).toEqual(TOOL_PAGES.map(({ slug, name }) => ({ slug, name })));
  });

  it('puts every guide in exactly one group on the start screen', () => {
    expect(TOOL_GROUPS.flatMap((g) => g.slugs).sort()).toEqual(TOOL_LINKS.map((l) => l.slug).sort());
  });

  it('lists every page in the sitemap', () => {
    const locs = [...files['sitemap.xml'].matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual([`${SITE_URL}/`, ...slugs.map((s) => `${SITE_URL}/${s}`)]);
  });

  it('serves every page at its short address before the app takes over', () => {
    const catchAll = vercel.rewrites.findIndex((r) => r.destination === '/index.html');
    for (const slug of slugs) {
      const i = vercel.rewrites.findIndex((r) => r.source === `/${slug}` && r.destination === `/${slug}.html`);
      expect(i, slug).toBeGreaterThanOrEqual(0);
      expect(i, slug).toBeLessThan(catchAll);
    }
  });
});

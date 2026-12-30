import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = resolve(ROOT, 'dist');

describe('Astro static build output', () => {
  const requiredFiles = [
    'index.html',
    'posts/lambda-with-dependency-injection/index.html',
    'docs/iso27001/module-1/index.html',
    'docs/iso27001/unit-1-1/index.html',
    'archive/index.html',
    'archive/aws/index.html',
    'archive/aws-lambda/index.html',
    'archive/typescript/index.html',
    'author/irihit/index.html',
    'feed.xml',
    'feed.json',
    'sitemap-index.xml',
    '404.html',
    'pagefind/pagefind-ui.js',
  ];

  it('emits every required preserved URL and static asset', () => {
    for (const relPath of requiredFiles) {
      const fullPath = resolve(DIST, relPath);
      assert.equal(existsSync(fullPath), true, `Expected dist/${relPath} to exist`);
    }
  });

  it('does not emit an HTML route for empty 0-byte doc unit-1-2.md', () => {
    assert.equal(
      existsSync(resolve(DIST, 'docs/iso27001/unit-1-2/index.html')),
      false,
      'Empty unit-1-2.md must not emit a public HTML route',
    );
    assert.equal(
      existsSync(resolve(ROOT, 'src/content/docs/iso27001/unit-1-2.md')),
      true,
      'Empty unit-1-2.md source file must be preserved',
    );
  });

  it('renders TOC, Shiki highlight, plain-text OGP meta, Pagefind body without @lumeland/ds', () => {
    const html = readFileSync(
      resolve(DIST, 'posts/lambda-with-dependency-injection/index.html'),
      'utf-8',
    );
    assert.match(html, /class="toc"/);
    assert.match(html, /astro-code/);
    assert.match(html, /property="og:title"/);
    assert.match(html, /data-pagefind-body/);
    assert.equal(html.includes('@lumeland/ds'), false);
    assert.equal(
      html.includes('[Inversify](https://inversify.io/)'),
      false,
      'Meta/OGP description must not leak raw Markdown link syntax',
    );
  });

  it('bundles .sr-only for GFM footnotes and data-theme overrides for GitHub alerts', () => {
    const astroDir = resolve(DIST, '_astro');
    const cssFiles = readdirSync(astroDir).filter((f) => f.endsWith('.css'));
    assert.ok(cssFiles.length > 0, 'Expected compiled CSS bundle in dist/_astro');
    const css = cssFiles.map((f) => readFileSync(resolve(astroDir, f), 'utf-8')).join('\n');

    assert.match(css, /\.sr-only\b/, 'Expected .sr-only utility rule for GFM footnote label');
    assert.match(
      css,
      /\[data-theme=["']?dark["']?\]\s+\.markdown-alert[^}]*--color-accent-fg/,
      'Expected dark [data-theme] GitHub alert CSS variable overrides',
    );
    assert.match(
      css,
      /\[data-theme=["']?light["']?\]\s+\.markdown-alert[^}]*--color-accent-fg/,
      'Expected light [data-theme] GitHub alert CSS variable overrides',
    );
  });

  it('generates valid RSS feed.xml and JSON Feed 1.1 feed.json with plain-text descriptions', () => {
    const expectedPostUrl =
      'https://irihit.github.io/posts/lambda-with-dependency-injection/';

    const rssXml = readFileSync(resolve(DIST, 'feed.xml'), 'utf-8');
    assert.match(rssXml, /<rss\b/);
    assert.equal(rssXml.includes(expectedPostUrl), true);
    assert.equal(rssXml.includes('[Inversify](https://inversify.io/)'), false);
    assert.equal(rssXml.includes('Inversify'), true);

    const jsonFeed = JSON.parse(readFileSync(resolve(DIST, 'feed.json'), 'utf-8')) as {
      version: string;
      items: Array<{ url: string; summary: string }>;
    };
    assert.equal(jsonFeed.version, 'https://jsonfeed.org/version/1.1');
    assert.equal(jsonFeed.items[0]?.url, expectedPostUrl);
    assert.equal(jsonFeed.items[0]?.summary.includes('[Inversify](https://inversify.io/)'), false);
    assert.equal(jsonFeed.items[0]?.summary.includes('Inversify'), true);
  });

  it('contains no legacy Deno configuration files at repository root', () => {
    assert.equal(existsSync(resolve(ROOT, 'deno.json')), false);
    assert.equal(existsSync(resolve(ROOT, 'deno.lock')), false);
  });
});

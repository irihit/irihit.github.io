import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { slugify } from '../src/utils/slug.ts';
import {
  extractExcerpt,
  extractPlainTextExcerpt,
  calculateReadingTimeMinutes,
  formatDate,
  isPublishedPost,
  sortPostsByDateDesc,
  collectUniqueTags,
  collectUniqueAuthors,
} from '../src/utils/post.ts';
import { isPublishedDoc } from '../src/utils/docs.ts';
import { buildJsonFeed } from '../src/utils/feed.ts';

describe('slugify', () => {
  it('matches Lume slugifyUrls for tags and authors', () => {
    assert.equal(slugify('AWS'), 'aws');
    assert.equal(slugify('AWS Lambda'), 'aws-lambda');
    assert.equal(slugify('TypeScript'), 'typescript');
    assert.equal(slugify('@irihit'), 'irihit');
    assert.equal(slugify('  技術 メモ!  '), '技術-メモ');
    assert.equal(slugify('foo___bar  baz'), 'foo-bar-baz');
  });
});

describe('extractExcerpt', () => {
  it('extracts text before <!--more--> case-insensitively with whitespace', () => {
    assert.equal(extractExcerpt('First para.\n\n<!-- more -->\n\nSecond para.'), 'First para.');
    assert.equal(extractExcerpt('Lead text.\n<!--MORE-->\nBody'), 'Lead text.');
  });

  it('falls back to first paragraph capped at 200 chars when marker absent', () => {
    assert.equal(extractExcerpt('Only intro.\n\nSecond paragraph.'), 'Only intro.');
    assert.equal(extractExcerpt('\r\n\r\nFirst CRLF.\r\n\r\nSecond CRLF.'), 'First CRLF.');
    const longLine = 'あ'.repeat(250);
    const truncated = extractExcerpt(longLine);
    assert.equal(Array.from(truncated).length, 201);
    assert.equal(truncated.endsWith('…'), true);
    assert.equal(extractExcerpt(undefined), '');
  });
});

describe('extractPlainTextExcerpt', () => {
  it('strips Markdown links, images, emphasis, code, and headings to plain text', () => {
    const md =
      '軽量なライブラリとして [Inversify](https://inversify.io/) か `TSyringe` や **DI** を使います。\n\n<!--more-->\n\n## 次';
    assert.equal(
      extractPlainTextExcerpt(md),
      '軽量なライブラリとして Inversify か TSyringe や DI を使います。',
    );
    assert.equal(
      extractPlainTextExcerpt('![alt text](/img.png) # Heading\n\nSecond'),
      'alt text Heading',
    );
  });
});

describe('calculateReadingTimeMinutes', () => {
  it('counts Japanese CJK chars (600/min) and English words (200/min), minimum 1', () => {
    assert.equal(calculateReadingTimeMinutes('短い文'), 1);
    assert.equal(calculateReadingTimeMinutes('あ'.repeat(1200)), 2);
    assert.equal(calculateReadingTimeMinutes(Array(400).fill('word').join(' ')), 2);
    assert.equal(calculateReadingTimeMinutes(''), 1);
  });

  it('combines mixed Japanese and English counts and ignores fenced code and HTML comments', () => {
    const mixed = `${'あ'.repeat(300)} ${Array(150).fill('word').join(' ')}`;
    // 300/600 (0.5) + 150/200 (0.75) = 1.25 -> ceil = 2
    assert.equal(calculateReadingTimeMinutes(mixed), 2);

    const mostlyCodeAndComment = [
      '短い本文',
      '<!-- ' + Array(1000).fill('ignored').join(' ') + ' -->',
      '```ts',
      Array(1000).fill('const x = 1;').join('\n'),
      '```',
    ].join('\n');
    assert.equal(calculateReadingTimeMinutes(mostlyCodeAndComment), 1);
  });
});

describe('formatDate and isPublishedPost', () => {
  it('formats date consistently as YYYY-MM-DD in UTC', () => {
    assert.equal(formatDate(new Date('2025-02-24T00:00:00Z')), '2025-02-24');
  });

  it('filters out draft posts', () => {
    assert.equal(isPublishedPost({ data: { draft: false } }), true);
    assert.equal(isPublishedPost({ data: {} }), true);
    assert.equal(isPublishedPost({ data: { draft: true } }), false);
  });
});

describe('isPublishedDoc', () => {
  it('rejects empty 0-byte files, untitled entries (even with body), and drafts', () => {
    assert.equal(isPublishedDoc({ data: {}, body: '' }), false);
    assert.equal(isPublishedDoc({ data: {}, body: 'has body but no title' }), false);
    assert.equal(isPublishedDoc({ data: { title: 'Unit 1-2' }, body: '   \n' }), false);
    assert.equal(isPublishedDoc({ data: { title: 'Draft', draft: true }, body: 'content' }), false);
    assert.equal(isPublishedDoc({ data: { title: 'Unit 1-1', draft: false }, body: 'content' }), true);
  });
});

describe('post collections helpers and JSON feed', () => {
  it('sorts posts descending, collects unique tags/authors, and strips markdown in JSON feed summaries', () => {
    const p1 = {
      id: 'old',
      data: { title: 'Old', date: new Date('2025-01-01'), author: '@irihit', tags: ['AWS', 'AWS Lambda'] },
      body: 'Old body',
    };
    const p2 = {
      id: 'new',
      data: { title: 'New', date: new Date('2026-01-01'), author: '@irihit', tags: ['AWS', 'TypeScript'] },
      body: 'See [Inversify](https://inversify.io/) now.\n<!--more-->\nMore',
    };
    const sorted = sortPostsByDateDesc([p1, p2]);
    assert.deepEqual(sorted.map((p) => p.id), ['new', 'old']);
    assert.deepEqual(
      collectUniqueTags(sorted).map((t) => t.slug),
      ['aws', 'aws-lambda', 'typescript'],
    );
    assert.deepEqual(collectUniqueAuthors(sorted), [{ name: '@irihit', slug: 'irihit', count: 2 }]);

    const feed = buildJsonFeed(sorted);
    assert.equal(feed.version, 'https://jsonfeed.org/version/1.1');
    const items = feed.items as Array<{ url: string; summary: string }>;
    assert.equal(items[0].url, 'https://irihit.github.io/posts/new/');
    assert.equal(items[0].summary, 'See Inversify now.');
  });
});

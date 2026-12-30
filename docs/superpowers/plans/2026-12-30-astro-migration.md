# Astro Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate `irihit.github.io` from Deno + Lume v3 to a self-contained Astro 7 static site with Pagefind search, RSS/JSON feeds, sitemap, and GitHub Pages Actions deployment while preserving every existing URL.

**Architecture:** Use Astro 7 static output (`output: 'static'`, `build.format: 'directory'`) with two Content Collections (`posts`, `docs`) defined via `astro/zod` and `glob()` loaders, pure TypeScript utilities tested via Node's native `node --test`, zero-framework semantic CSS with light/dark theming, and post-build `pagefind --site dist`. Legacy Deno/Lume files and `@lumeland/ds` dependencies are completely removed.

**Tech Stack:** Node.js `v24` (`>=22.23.4`), `npm`, `astro@^7.5.5`, `@astrojs/rss@^4.0.20`, `@astrojs/sitemap@^3.7.8`, `pagefind@^1.6.0`, `remark-github-blockquote-alert@^2.1.1`, `@astrojs/check@^0.9.12`, `typescript@^6.0.3`, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-30-astro-migration-design.md`

## Global Constraints

- Runtime & toolchain: Node.js `>=22.23.4` (local `v24.22.1`, CI `node-version: 24`) and `npm` only; zero Deno/Lume files or references remain (`deno.json`, `deno.lock`, `@lumeland/ds`).
- Astro 7 / Zod 4 API: Content Collection schemas MUST import `z` from `'astro/zod'` (never `'astro:content'`), and use `glob()` from `'astro/loaders'`.
- TypeScript version: Pin `typescript@^6.0.3` to satisfy `@astrojs/check` peer dependency (`^5.0.0 || ^6.0.0`).
- Site & output config: `site: 'https://irihit.github.io'`, no `base` path, `output: 'static'`, `build.format: 'directory'`.
- Strict URL preservation: `/`, `/posts/lambda-with-dependency-injection/`, `/docs/iso27001/module-1/`, `/docs/iso27001/unit-1-1/`, `/archive/`, `/archive/aws/`, `/archive/aws-lambda/`, `/archive/typescript/`, `/author/irihit/`, `/feed.xml`, `/feed.json`, `/sitemap-index.xml`, `/404.html`.
- Non-goals excluded: No SSR, no Tailwind/Starlight/external UI library, no Mastodon/Bluesky comments (`@oom/mastodon-comments`).
- Empty file preservation: `src/content/docs/iso27001/unit-1-2.md` MUST remain in the repository as 0 bytes without failing build or generating a public HTML route.
- Client JS minimalism: Only inline theme initialization/toggle script and Pagefind UI loader on `/` and `/archive/`.

## Review Focus

1. **Empty or draft `docs` entries (`unit-1-2.md`, missing `title`, or `draft: true`)** — Must pass schema validation without crashing and be excluded from `getStaticPaths()` so no empty HTML page is emitted (pinned in Task 2 & Task 5 tests).
2. **Tag/author slugification with spaces, `@` prefixes, symbols, and Unicode/Japanese** — `"AWS Lambda"` -> `"aws-lambda"`, `"@irihit"` -> `"irihit"`, `"技術 メモ!"` -> `"技術-メモ"` without producing leading/trailing hyphens or empty slugs (pinned in Task 2 tests).
3. **Posts missing `<!--more-->` or using varied whitespace (`<!-- more -->`, `<!--MORE-->`)** — Must split cleanly on case-insensitive `/<!--\s*more\s*-->/i` and fall back to the first non-empty paragraph (capped at 200 chars) when absent (pinned in Task 2 tests).
4. **Mixed Japanese (CJK) and English reading time calculation** — CJK characters (600 chars/min) and ASCII words (200 words/min) must be counted separately after stripping markdown code fences/syntax, clamping at minimum `1` minute (pinned in Task 2 tests).
5. **Pagefind UI missing during `astro dev` (before `dist/pagefind/` exists)** — `Search.astro` must check/catch dynamic load failure without uncaught runtime errors, while working seamlessly after `npm run build` (verified in Task 3 & Task 5).

---

### Task 1: Project Scaffolding, Content Migration & Collection Schema

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `astro.config.mjs`
- Create: `src/content.config.ts`
- Create: `src/config/site.ts`
- Create: `public/robots.txt`
- Create: `public/favicon.svg`
- Move & Update: `src/posts/lambda-with-dependency-injection.md` -> `src/content/posts/lambda-with-dependency-injection.md`
- Move & Update: `src/docs/iso27001/module-1.md` -> `src/content/docs/iso27001/module-1.md` (remove `layout: layouts/page.vto` line)
- Move & Update: `src/docs/iso27001/unit-1-1.md` -> `src/content/docs/iso27001/unit-1-1.md` (remove `layout: layouts/page.vto` line)
- Move: `src/docs/iso27001/unit-1-2.md` -> `src/content/docs/iso27001/unit-1-2.md` (keep 0 bytes)
- Delete: `deno.json`, `deno.lock`, `_config.ts`, `_data.yml`, `mod.ts`, `plugins.ts`, `src/_data.yml`, `src/_data/i18n.yml`, `src/_includes/` (entire dir), `src/posts/_data.yml`, `src/index.vto`, `src/404.md`, `src/archive.page.js`, `src/archive_result.page.js`, `src/styles.css`
- Modify: `.gitignore`
- Modify: `.vscode/settings.json`

**Interfaces:**
- Produces `src/content.config.ts`:
  - Exports `collections = { posts, docs }`
  - `posts` entry `data`: `{ title: string; date: Date; author: string; tags: string[]; description?: string; image?: string; draft: boolean }`
  - `docs` entry `data`: `{ title?: string; subtitle?: string; date?: Date; author?: string; tags: string[]; draft: boolean }`
- Produces `src/config/site.ts`:
  - Exports `SITE = { url: 'https://irihit.github.io', title: '@irihit', description: 'The blog written by @irihit', lang: 'ja', locale: 'ja_JP', author: '@irihit', homeWelcome: 'Hello', pageSize: 10, homePostCount: 3 } as const`
  - Exports `UI_TEXT` with labels matching legacy `src/_data/i18n.yml` (`toc`, `nextPost`, `previousPost`, `continueReading`, `archiveTitle`, `archiveLinkPrefix`, `archiveLinkLabel`, `back`, `page`, `next`, `previous`, `by`, `readingTime`, `byAuthor`, `byTag`, `tags`, `authors`).

- [ ] **Step 1: Move markdown content files and remove legacy Deno/Lume files**

Move `src/posts/lambda-with-dependency-injection.md` to `src/content/posts/lambda-with-dependency-injection.md` unchanged.
Move `src/docs/iso27001/{module-1,unit-1-1,unit-1-2}.md` to `src/content/docs/iso27001/`. Remove only the `layout: layouts/page.vto` frontmatter line from `module-1.md` and `unit-1-1.md`; leave `unit-1-2.md` at 0 bytes.
Delete all legacy Deno/Lume files listed in **Files**.

- [ ] **Step 2: Create `package.json`, `tsconfig.json`, `astro.config.mjs`, `.gitignore`, `.vscode/settings.json`, `public/robots.txt`, `public/favicon.svg`**

- `package.json`: `"type": "module"`, scripts:
  - `"dev": "astro dev"`
  - `"build": "astro build && npx pagefind --site dist"`
  - `"preview": "astro preview"`
  - `"check": "astro check"`
  - `"test": "node --test tests/*.test.ts"`
  Dependencies: `astro@^7.5.5`, `@astrojs/rss@^4.0.20`, `@astrojs/sitemap@^3.7.8`, `remark-github-blockquote-alert@^2.1.1`.
  DevDependencies: `@astrojs/check@^0.9.12`, `pagefind@^1.6.0`, `typescript@^6.0.3`.
- `tsconfig.json`: extends `"astro/tsconfigs/strict"`, includes `[".astro/types.d.ts", "**/*"]`, excludes `["dist"]`.
- `astro.config.mjs`:
  - `site: 'https://irihit.github.io'`
  - `output: 'static'`
  - `build: { format: 'directory' }`
  - `integrations: [sitemap()]`
  - `markdown: { remarkPlugins: [remarkAlert], shikiConfig: { themes: { light: 'github-light', dark: 'github-dark' } } }`
- `.gitignore`: `dist/`, `.astro/`, `node_modules/`, `.DS_Store` (remove `_site`, `_cache`).
- `.vscode/settings.json`: remove `"deno.enable": true` (leave `{}` or remove file if empty).
- `public/robots.txt`: `User-agent: *\nAllow: /\n\nSitemap: https://irihit.github.io/sitemap-index.xml\n`.
- `public/favicon.svg`: simple clean minimalist SVG icon (light/dark aware via `prefers-color-scheme`).

- [ ] **Step 3: Create `src/content.config.ts` and `src/config/site.ts`**

Implement `src/content.config.ts` using `defineCollection` from `'astro:content'`, `z` from `'astro/zod'`, and `glob` from `'astro/loaders'` matching the exact **Interfaces** schemas.
Implement `src/config/site.ts` exporting `SITE` and `UI_TEXT` matching **Interfaces**.

- [ ] **Step 4: Install dependencies and verify Astro content sync & typecheck**

Run: `npm install && npx astro sync && npm run check`
Expected: Exit code `0`, `0 errors` from `astro check` (confirms `posts` and `docs` schemas validate existing files including 0-byte `unit-1-2.md`).

- [ ] **Step 5: Verify no Deno/Lume files remain**

Run: `test ! -e deno.json && test ! -e deno.lock && test ! -e plugins.ts && test -f src/content/docs/iso27001/unit-1-2.md`
Expected: Exit code `0`.

---

### Task 2: Pure Content Utilities with TDD (`slug`, `post`, `docs`, `feed`)

**Files:**
- Create: `tests/utils.test.ts`
- Create: `src/utils/slug.ts`
- Create: `src/utils/post.ts`
- Create: `src/utils/docs.ts`
- Create: `src/utils/feed.ts`

**Interfaces:**
- Consumes: `SITE` from `src/config/site.ts` (for canonical URLs in `feed.ts`).
- Produces `src/utils/slug.ts`:
  - `slugify(input: string): string`
- Produces `src/utils/post.ts`:
  - `extractExcerpt(markdown: string | undefined, maxLength?: number): string`
  - `calculateReadingTimeMinutes(markdown: string | undefined): number`
  - `formatDate(date: Date): string` (e.g., `YYYY-MM-DD` or human-readable Japanese/ISO date)
  - `isPublishedPost(entry: { data: { draft?: boolean } }): boolean`
  - `sortPostsByDateDesc<T extends { data: { date: Date } }>(posts: T[]): T[]`
  - `collectUniqueTags<T extends { data: { tags: string[] } }>(posts: T[]): Array<{ name: string; slug: string; count: number }>`
  - `collectUniqueAuthors<T extends { data: { author: string } }>(posts: T[]): Array<{ name: string; slug: string; count: number }>`
- Produces `src/utils/docs.ts`:
  - `isPublishedDoc(entry: { data: { title?: string; draft?: boolean }; body?: string }): boolean`
- Produces `src/utils/feed.ts`:
  - `buildJsonFeed(posts: Array<{ id: string; data: { title: string; date: Date; author: string; tags: string[]; description?: string }; body?: string }>): Record<string, unknown>`

- [ ] **Step 1: Write failing unit tests in `tests/utils.test.ts`**

Write tests using `node:test` and `node:assert/strict` covering all Review Focus items #1–#4:
```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { slugify } from '../src/utils/slug.ts';
import {
  extractExcerpt,
  calculateReadingTimeMinutes,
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
    const longLine = 'あ'.repeat(250);
    assert.equal(extractExcerpt(longLine).length <= 201, true);
    assert.equal(extractExcerpt(undefined), '');
  });
});

describe('calculateReadingTimeMinutes', () => {
  it('counts Japanese CJK chars (600/min) and English words (200/min), minimum 1', () => {
    assert.equal(calculateReadingTimeMinutes('短い文'), 1);
    assert.equal(calculateReadingTimeMinutes('あ'.repeat(1200)), 2);
    assert.equal(calculateReadingTimeMinutes(Array(400).fill('word').join(' ')), 2);
    assert.equal(calculateReadingTimeMinutes(''), 1);
  });
});

describe('isPublishedDoc', () => {
  it('rejects empty 0-byte files, untitled entries, and drafts', () => {
    assert.equal(isPublishedDoc({ data: {}, body: '' }), false);
    assert.equal(isPublishedDoc({ data: { title: 'Unit 1-2' }, body: '   \n' }), false);
    assert.equal(isPublishedDoc({ data: { title: 'Draft', draft: true }, body: 'content' }), false);
    assert.equal(isPublishedDoc({ data: { title: 'Unit 1-1', draft: false }, body: 'content' }), true);
  });
});

describe('post collections helpers and JSON feed', () => {
  it('sorts posts descending and collects unique tags/authors', () => {
    const p1 = { id: 'old', data: { title: 'Old', date: new Date('2025-01-01'), author: '@irihit', tags: ['AWS', 'AWS Lambda'] }, body: 'Old body' };
    const p2 = { id: 'new', data: { title: 'New', date: new Date('2026-01-01'), author: '@irihit', tags: ['AWS', 'TypeScript'] }, body: 'New body' };
    const sorted = sortPostsByDateDesc([p1, p2]);
    assert.deepEqual(sorted.map((p) => p.id), ['new', 'old']);
    assert.deepEqual(
      collectUniqueTags(sorted).map((t) => t.slug),
      ['aws', 'aws-lambda', 'typescript'],
    );
    assert.deepEqual(collectUniqueAuthors(sorted), [{ name: '@irihit', slug: 'irihit', count: 2 }]);

    const feed = buildJsonFeed(sorted);
    assert.equal(feed.version, 'https://jsonfeed.org/version/1.1');
    assert.equal((feed.items as Array<{ url: string }>)[0].url, 'https://irihit.github.io/posts/new/');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/utils.test.ts`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `src/utils/*.ts`).

- [ ] **Step 3: Implement `src/utils/slug.ts`, `src/utils/post.ts`, `src/utils/docs.ts`, `src/utils/feed.ts`**

- `slugify`: Unicode NFKC normalize, lowercase, replace whitespace/underscores with `-`, strip chars outside `[\p{L}\p{N}-]` (Unicode letter/number/hyphen), collapse consecutive `-`, trim leading/trailing `-`.
- `extractExcerpt`: Split on `/<!--\s*more\s*-->/i`; if marker found, trim first segment; otherwise split on `/\r?\n\s*\r?\n/`, take first non-empty block, and if length > `maxLength` (default `200`), slice using `Array.from(text).slice(0, maxLength).join('') + '…'`.
- `calculateReadingTimeMinutes`: Strip fenced code markers/HTML comments, count CJK chars (`[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]`) divided by `600`, count Latin/alphanumeric words (`[A-Za-z0-9_]+`) divided by `200`, return `Math.max(1, Math.ceil(cjk / 600 + words / 200))`.
- `isPublishedDoc`: `entry.data.draft !== true && Boolean(entry.data.title?.trim()) && Boolean(entry.body?.trim())`.
- `buildJsonFeed`: Returns JSON Feed 1.1 object (`version`, `title`, `home_page_url`, `feed_url`, `description`, `language`, `items` with `id`, `url`, `title`, `summary`, `date_published`, `authors`, `tags`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/utils.test.ts`
Expected: All tests PASS, exit code `0`.

---

### Task 3: Self-Contained CSS, Layouts & Shared UI Components

**Files:**
- Create: `src/styles/global.css`
- Create: `src/layouts/BaseLayout.astro`
- Create: `src/layouts/PostLayout.astro`
- Create: `src/layouts/PageLayout.astro`
- Create: `src/components/PostDetails.astro`
- Create: `src/components/PostList.astro`
- Create: `src/components/Pagination.astro`
- Create: `src/components/TableOfContents.astro`
- Create: `src/components/Search.astro`

**Interfaces:**
- Consumes: `SITE`, `UI_TEXT` from `src/config/site.ts`; `slugify`, `formatDate`, `calculateReadingTimeMinutes` from `src/utils/post.ts` & `src/utils/slug.ts`.
- Produces:
  - `BaseLayout.astro` props: `{ title?: string; description?: string; image?: string; bodyClass?: string; ogType?: 'website' | 'article' }`
  - `PostLayout.astro` props: `{ post: CollectionEntry<'posts'>; headings: MarkdownHeading[]; prevPost?: CollectionEntry<'posts'>; nextPost?: CollectionEntry<'posts'> }`
  - `PageLayout.astro` props: `{ title: string; subtitle?: string }`
  - `PostDetails.astro` props: `{ date: Date; author?: string; tags?: string[]; readingMinutes: number }`
  - `PostList.astro` props: `{ posts: CollectionEntry<'posts'>[]; showExcerpt?: boolean }`
  - `Pagination.astro` props: `{ currentPage: number; lastPage: number; prevUrl?: string; nextUrl?: string }`
  - `TableOfContents.astro` props: `{ headings: MarkdownHeading[] }`
  - `Search.astro`: no required props; mounts Pagefind UI into `<div id="search" class="search"></div>`.

- [ ] **Step 1: Create `src/styles/global.css`**

Implement self-contained minimalist blog CSS (no `@lumeland/ds`, no Tailwind):
- Light theme variables on `:root` and dark theme overrides on `:root[data-theme="dark"]`.
- Readable typography, `main` max-width `min(100% - 2rem, 45em)` centered, navbar (`.navbar`, `.navbar-home`, `.navbar-links`, theme toggle button), article typography (`.post`, `.post-header`, `.post-title`, `.post-details`, `.post-tags`, `.badge`, `.post-body`), TOC (`.toc`), footnotes (`.footnotes`), pagination (`.pagination`, `.page-pagination`), Shiki dual-theme rules (`[data-theme="dark"] .astro-code, [data-theme="dark"] .astro-code span { color: var(--shiki-dark) !important; background-color: var(--shiki-dark-bg) !important; }`), GitHub Alert styles (`.markdown-alert`, `.markdown-alert-note`, `.markdown-alert-tip`, `.markdown-alert-important`, `.markdown-alert-warning`, `.markdown-alert-caution`), and Pagefind UI CSS variable integration for light/dark contrast.

- [ ] **Step 2: Create `BaseLayout.astro`, `PostLayout.astro`, and `PageLayout.astro`**

- `BaseLayout.astro`:
  - Imports `../styles/global.css` and `remark-github-blockquote-alert/alert.css`.
  - Renders `<html lang={SITE.lang}>`, `<title>`, canonical URL, OGP tags (`og:title`, `og:description`, `og:type`, `og:url`, `og:site_name`, `og:locale`, optional `og:image`), `twitter:card`, `<link rel="alternate">` for `/feed.xml` and `/feed.json`, `<link rel="sitemap" href="/sitemap-index.xml">`, `<link rel="icon" type="image/svg+xml" href="/favicon.svg">`.
  - Inline `<script is:inline>` in `<head>` setting `document.documentElement.dataset.theme` from `localStorage.getItem('theme')` or `prefers-color-scheme` to prevent FOUC.
  - Navbar: Home link (`@irihit`), `Archive` link (`/archive/` with `aria-current="page"` when active), and theme toggle `<button type="button" aria-label="Toggle color theme">◐</button>`.
- `PostLayout.astro`: Wraps `<article class="post" data-pagefind-body data-title={post.data.title} data-pagefind-index-attrs="data-title">`, renders `PostDetails`, `TableOfContents`, `<slot />`, and prev/next post navigation.
- `PageLayout.astro`: Wraps `<article class="post" data-pagefind-body>`, renders title, optional subtitle, and `<slot />`.

- [ ] **Step 3: Create `PostDetails.astro`, `PostList.astro`, `Pagination.astro`, `TableOfContents.astro`, and `Search.astro`**

- `PostDetails.astro`: Links author to `/author/${slugify(author)}/`, renders `<time>`, reading time (`{readingMinutes} min read`), and tag badges linking to `/archive/${slugify(tag)}/`.
- `TableOfContents.astro`: Groups `h2` (`depth === 2`) with nested `h3` (`depth === 3`) children into `<nav class="toc">`; renders nothing when no `h2`/`h3` headings exist.
- `Search.astro`: Renders `<div id="search" class="search"></div>` and a client `<script is:inline>` that checks `fetch('/pagefind/pagefind-ui.js', { method: 'HEAD' })` (or catches load errors) before dynamically injecting `/pagefind/pagefind-ui.css` + `/pagefind/pagefind-ui.js` and initializing `new window.PagefindUI({ element: '#search', showSubResults: true })`, staying silent if Pagefind assets are absent in `astro dev`.

- [ ] **Step 4: Run `npm run check` to verify all layouts and components typecheck**

Run: `npm run check`
Expected: Exit code `0`, `0 errors`.

---

### Task 4: Page Routes (Home, Posts, Docs, Archives, Tag/Author Pages, 404)

**Files:**
- Create: `src/pages/index.astro`
- Create: `src/pages/404.astro`
- Create: `src/pages/posts/[...slug].astro`
- Create: `src/pages/docs/[...slug].astro`
- Create: `src/pages/archive/[...page].astro`
- Create: `src/pages/archive/[tag]/[...page].astro`
- Create: `src/pages/author/[author]/[...page].astro`

**Interfaces:**
- Consumes: `getCollection`, `render` from `'astro:content'`; Layouts & Components from Task 3; Utilities from Task 2; `SITE`, `UI_TEXT` from `src/config/site.ts`.
- Produces static HTML routes matching the Spec Section 6.4 URL matrix verbatim.

- [ ] **Step 1: Create `src/pages/index.astro` and `src/pages/404.astro`**

- `src/pages/index.astro`: Fetches published `posts`, sorts descending, slices top `SITE.homePostCount` (`3`), renders `Hello` heading, `<Search />`, `<PostList posts={latestPosts} showExcerpt={true} />` (with "Continue reading →" link), and link to `/archive/`.
- `src/pages/404.astro`: Uses `BaseLayout`, displays "Content not found." and link back to `/`.

- [ ] **Step 2: Create `src/pages/posts/[...slug].astro` and `src/pages/docs/[...slug].astro`**

- `src/pages/posts/[...slug].astro`:
  - `getStaticPaths()`: Queries `getCollection('posts', isPublishedPost)`, sorts descending by date, passes `{ post, prevPost, nextPost }` (where `prevPost` is older post and `nextPost` is newer post), with `params: { slug: post.id }`.
  - Calls `const { Content, headings } = await render(post);` and renders inside `PostLayout`.
- `src/pages/docs/[...slug].astro`:
  - `getStaticPaths()`: Queries `getCollection('docs', isPublishedDoc)`, maps to `{ params: { slug: doc.id }, props: { doc } }`.
  - Calls `const { Content } = await render(doc);` and renders inside `PageLayout`.

- [ ] **Step 3: Create Archive, Tag Archive, and Author Archive paginated routes**

- `src/pages/archive/[...page].astro`:
  - Uses Astro `paginate(sortedPosts, { pageSize: SITE.pageSize })` so page 1 outputs `/archive/index.html` and page 2+ outputs `/archive/2/index.html`.
  - Page 1 shows RSS/JSON links (`/feed.xml`, `/feed.json`), `<Search />`, Author nav (when >1 author), and Tag nav (`collectUniqueTags(sortedPosts)`).
  - Renders `<PostList posts={page.data} />` and `<Pagination />`.
- `src/pages/archive/[tag]/[...page].astro`:
  - Iterates `collectUniqueTags(sortedPosts)`, calls `paginate(tagPosts, { params: { tag: tag.slug }, props: { tagName: tag.name }, pageSize: SITE.pageSize })`.
  - Renders back link to `/archive/`, heading `Tagged “{tagName}”`, `<PostList />`, and `<Pagination />`.
- `src/pages/author/[author]/[...page].astro`:
  - Iterates `collectUniqueAuthors(sortedPosts)`, calls `paginate(authorPosts, { params: { author: author.slug }, props: { authorName: author.name }, pageSize: SITE.pageSize })`.
  - Renders back link to `/archive/`, heading `Posts by {authorName}`, `<PostList />`, and `<Pagination />`.

- [ ] **Step 4: Run `npm run check` and `npm run build` to verify all routes compile**

Run: `npm run check && npm run build`
Expected: Exit code `0`, `astro build` emits all routes and `pagefind --site dist` indexes `dist/` with non-zero pages indexed.

---

### Task 5: Feeds (`/feed.xml`, `/feed.json`), GitHub Actions CI & Full Build Verification

**Files:**
- Create: `src/pages/feed.xml.ts`
- Create: `src/pages/feed.json.ts`
- Modify: `.github/workflows/pages.yml`
- Create: `tests/build-output.test.ts`

**Interfaces:**
- Consumes: `getCollection` from `'astro:content'`; `isPublishedPost`, `sortPostsByDateDesc`, `extractExcerpt` from `src/utils/post.ts`; `buildJsonFeed` from `src/utils/feed.ts`; `SITE` from `src/config/site.ts`.
- Produces: Static endpoints `/feed.xml` (RSS 2.0 via `@astrojs/rss`) and `/feed.json` (JSON Feed 1.1), updated GitHub Pages workflow, and automated end-to-end build verification test suite.

- [ ] **Step 1: Write failing build verification test `tests/build-output.test.ts`**

Write tests using `node:test`, `node:assert/strict`, `node:fs` validating every criterion from Spec Section 7:
- Required files exist in `dist/`: `index.html`, `posts/lambda-with-dependency-injection/index.html`, `docs/iso27001/module-1/index.html`, `docs/iso27001/unit-1-1/index.html`, `archive/index.html`, `archive/aws/index.html`, `archive/aws-lambda/index.html`, `archive/typescript/index.html`, `author/irihit/index.html`, `feed.xml`, `feed.json`, `sitemap-index.xml`, `404.html`, `pagefind/pagefind-ui.js`.
- Empty doc excluded: `existsSync('dist/docs/iso27001/unit-1-2/index.html') === false`.
- Post HTML checks (`dist/posts/lambda-with-dependency-injection/index.html`): includes `class="toc"`, `astro-code`, `property="og:title"`, `data-pagefind-body`, does NOT include `@lumeland/ds`.
- Feed checks: `dist/feed.xml` contains `<rss` and `https://irihit.github.io/posts/lambda-with-dependency-injection/`; `dist/feed.json` parses as valid JSON with `version === 'https://jsonfeed.org/version/1.1'` and first item URL `https://irihit.github.io/posts/lambda-with-dependency-injection/`.
- De-Deno check: `deno.json` and `deno.lock` do not exist at repo root.

- [ ] **Step 2: Run build output test to verify feed assertions fail before feed endpoints exist**

Run: `node --test tests/build-output.test.ts`
Expected: FAIL on missing `dist/feed.xml` and `dist/feed.json`.

- [ ] **Step 3: Create `src/pages/feed.xml.ts`, `src/pages/feed.json.ts`, and update `.github/workflows/pages.yml`**

- `src/pages/feed.xml.ts`: Uses `rss()` from `@astrojs/rss`, `title: SITE.title`, `description: SITE.description`, `site: context.site ?? SITE.url`, `items` mapped from `sortPostsByDateDesc(publishedPosts)` with `link: /posts/${post.id}/`, `pubDate: post.data.date`, `description: post.data.description ?? extractExcerpt(post.body)`.
- `src/pages/feed.json.ts`: Returns `new Response(JSON.stringify(buildJsonFeed(sortedPosts), null, 2), { headers: { 'Content-Type': 'application/feed+json; charset=utf-8' } })`.
- `.github/workflows/pages.yml`: Replaces `denoland/setup-deno@v2` + `deno task build` with `actions/setup-node@v4` (`node-version: 24`, `cache: 'npm'`), `npm ci`, `npm run build`, and `actions/upload-pages-artifact@v3` with `path: dist`.

- [ ] **Step 4: Run full verification suite (`check`, `build`, and all tests)**

Run: `npm run check && npm run build && npm test`
Expected: Exit code `0`; `astro check` reports 0 errors; `astro build` + `pagefind` succeed; all tests in `tests/utils.test.ts` and `tests/build-output.test.ts` PASS.

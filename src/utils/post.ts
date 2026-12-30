import { slugify } from './slug.ts';

const MORE_MARKER = /<!--\s*more\s*-->/i;
const CJK_REGEX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
const LATIN_WORD_REGEX = /[A-Za-z0-9_]+/g;

export function extractExcerpt(markdown: string | undefined, maxLength = 200): string {
  if (!markdown) return '';

  const trimmed = markdown.trim();
  if (!trimmed) return '';

  if (MORE_MARKER.test(trimmed)) {
    return trimmed.split(MORE_MARKER)[0].trim();
  }

  const firstParagraph = trimmed
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.trim())
    .find((block) => block.length > 0);

  if (!firstParagraph) return '';

  const chars = Array.from(firstParagraph);
  if (chars.length <= maxLength) {
    return firstParagraph;
  }

  return `${chars.slice(0, maxLength).join('')}…`;
}

export function extractPlainTextExcerpt(markdown: string | undefined, maxLength = 200): string {
  const raw = extractExcerpt(markdown, maxLength * 2);
  if (!raw) return '';

  const plain = raw
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__|~~)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/(^|\s)#{1,6}\s+/g, '$1')
    .replace(/^\s*>\s?/gm, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const chars = Array.from(plain);
  if (chars.length <= maxLength) {
    return plain;
  }

  return `${chars.slice(0, maxLength).join('')}…`;
}

export function calculateReadingTimeMinutes(markdown: string | undefined): number {
  if (!markdown) return 1;

  const cleaned = markdown
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ');

  const cjkCount = (cleaned.match(CJK_REGEX) ?? []).length;
  const wordCount = (cleaned.match(LATIN_WORD_REGEX) ?? []).length;
  const minutes = cjkCount / 600 + wordCount / 200;

  return Math.max(1, Math.ceil(minutes));
}

export function formatDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isPublishedPost(entry: { data: { draft?: boolean } }): boolean {
  return entry.data.draft !== true;
}

export function sortPostsByDateDesc<T extends { data: { date: Date } }>(posts: T[]): T[] {
  return [...posts].sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export function collectUniqueTags<T extends { data: { tags: string[] } }>(
  posts: T[],
): Array<{ name: string; slug: string; count: number }> {
  const map = new Map<string, { name: string; slug: string; count: number }>();

  for (const post of posts) {
    for (const tag of post.data.tags) {
      const slug = slugify(tag);
      if (!slug) continue;
      const existing = map.get(slug);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(slug, { name: tag, slug, count: 1 });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => a.slug.localeCompare(b.slug));
}

export function collectUniqueAuthors<T extends { data: { author: string } }>(
  posts: T[],
): Array<{ name: string; slug: string; count: number }> {
  const map = new Map<string, { name: string; slug: string; count: number }>();

  for (const post of posts) {
    const author = post.data.author;
    const slug = slugify(author);
    if (!slug) continue;
    const existing = map.get(slug);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(slug, { name: author, slug, count: 1 });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.slug.localeCompare(b.slug));
}

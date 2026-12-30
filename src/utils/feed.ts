import { SITE } from '../config/site.ts';
import { extractPlainTextExcerpt } from './post.ts';

export interface FeedPostInput {
  id: string;
  data: {
    title: string;
    date: Date;
    author: string;
    tags: string[];
    description?: string;
  };
  body?: string;
}

export function buildJsonFeed(posts: FeedPostInput[]): Record<string, unknown> {
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: SITE.title,
    home_page_url: `${SITE.url}/`,
    feed_url: `${SITE.url}/feed.json`,
    description: SITE.description,
    language: SITE.lang,
    items: posts.map((post) => {
      const url = `${SITE.url}/posts/${post.id}/`;
      return {
        id: url,
        url,
        title: post.data.title,
        summary: post.data.description ?? extractPlainTextExcerpt(post.body),
        date_published: post.data.date.toISOString(),
        authors: [{ name: post.data.author }],
        tags: post.data.tags,
      };
    }),
  };
}

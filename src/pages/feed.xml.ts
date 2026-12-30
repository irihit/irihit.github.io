import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';
import { SITE } from '../config/site';
import { extractPlainTextExcerpt, isPublishedPost, sortPostsByDateDesc } from '../utils/post';

export async function GET(context: APIContext) {
  const posts = sortPostsByDateDesc(await getCollection('posts', isPublishedPost));

  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site ?? SITE.url,
    items: posts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.date,
      description: post.data.description ?? extractPlainTextExcerpt(post.body),
      link: `/posts/${post.id}/`,
    })),
    customData: `<language>${SITE.lang}</language>`,
  });
}

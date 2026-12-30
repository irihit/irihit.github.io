import { getCollection } from 'astro:content';
import { isPublishedPost, sortPostsByDateDesc } from '../utils/post';
import { buildJsonFeed } from '../utils/feed';

export async function GET() {
  const posts = sortPostsByDateDesc(await getCollection('posts', isPublishedPost));
  const feed = buildJsonFeed(posts);

  return new Response(JSON.stringify(feed, null, 2), {
    headers: {
      'Content-Type': 'application/feed+json; charset=utf-8',
    },
  });
}

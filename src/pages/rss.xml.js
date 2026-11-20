import { getCollection } from 'astro:content';
import rss from '@astrojs/rss';
import { SITE_DESCRIPTION, SITE_TITLE } from '../consts';

export async function GET() {
  const [blog, recipes] = await Promise.all([getCollection('blog'), getCollection('recipes')]);
  const posts = [...blog, ...recipes].sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf(),
  );
  return rss({
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    site: import.meta.env.SITE,
    items: posts.map((post) => ({
      ...post.data,
      link: `/${post.collection}/${post.id}/`,
    })),
  });
}

import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { articleDate } from './content/article-date';

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: articleDate,
      updatedDate: articleDate.optional(),
      heroImage: z.optional(image()),
      presentation: z.literal('doom').optional(),
    }),
});

export const collections = { blog };

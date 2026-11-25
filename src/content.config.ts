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

const recipes = defineCollection({
  loader: glob({ base: './src/content/recipes', pattern: '**/*.{md,mdx}' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: articleDate,
    preview: z.enum(['genie', 'wing']).optional(),
  }),
});

export const collections = { blog, recipes };

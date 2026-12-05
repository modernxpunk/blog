import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { articleDate } from './content/article-date';

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) =>
    z.object({
      title: z.string().trim().min(1),
      description: z.string().trim().min(1),
      pubDate: articleDate,
      updatedDate: articleDate.optional(),
      heroImage: z.optional(image()),
      heroImageAlt: z.string().trim().min(1).optional(),
      presentation: z.literal('doom').optional(),
    }),
});

const recipes = defineCollection({
  loader: glob({ base: './src/content/recipes', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) =>
    z.object({
      title: z.string().trim().min(1),
      searchTitle: z.string().trim().min(1).optional(),
      description: z.string().trim().min(1),
      pubDate: articleDate,
      updatedDate: articleDate.optional(),
      heroImage: image().optional(),
      heroImageAlt: z.string().trim().min(1).optional(),
      preview: z.literal('genie').optional(),
    }),
});

export const collections = { blog, recipes };

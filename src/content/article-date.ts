import { z } from 'astro/zod';

export const articleDate = z.iso.date().transform((value) => new Date(value));

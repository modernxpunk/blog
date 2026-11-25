import type { APIRoute } from 'astro';
import { getEntry } from 'astro:content';
import { createClient } from '@libsql/client/http';
import { createReaderVotes, feedbackResponse } from './reader-votes.mts';

export const prerender = false;

const vote = createReaderVotes(() => {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) throw new Error('Missing Turso configuration');
  return createClient({ url, authToken });
});

export const ALL: APIRoute = async ({ request, params }) => {
  const entry = params.entry ?? '';
  const match = /^(blog|recipes)\/([a-z0-9]+(?:[-/][a-z0-9]+)*)$/.exec(entry);
  if (!match || !(await getEntry(match[1] as 'blog' | 'recipes', match[2])))
    return feedbackResponse(404);
  return vote(request, entry);
};

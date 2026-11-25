import { existsSync, mkdirSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client/sqlite3';
import { createReaderVotes, feedbackPrefix } from './reader-votes.mts';

// Local development, Astro preview and the optional standalone SQLite service.
export function feedbackHandler(development = false) {
  const vote = createReaderVotes(() => {
    const file = process.env.READER_FEEDBACK_DB || '.reader-data/feedback.sqlite';
    if (file === ':memory:') return createClient({ url: ':memory:' });
    mkdirSync(dirname(resolve(file)), { recursive: true });
    return createClient({ url: pathToFileURL(resolve(file)).href });
  });

  return async (req: IncomingMessage, res: ServerResponse, next?: () => void) => {
    if (!req.url?.startsWith(feedbackPrefix)) {
      if (next) return next();
      res.writeHead(404).end();
      return;
    }
    const protocol = process.env.FEEDBACK_SECURE_COOKIE === '1' ? 'https://' : 'http://';
    const url = URL.parse(req.url, protocol + req.headers.host);
    const entry = url?.pathname.slice(feedbackPrefix.length);
    if (
      !url ||
      !entry ||
      !/^(blog|recipes)\/[a-z0-9]+(?:[-/][a-z0-9]+)*$/.test(entry) ||
      !(development
        ? ['md', 'mdx'].some((ext) => existsSync(join('src/content', entry + '.' + ext)))
        : existsSync(join('dist', entry, 'index.html')))
    ) {
      res
        .writeHead(404, {
          'Cache-Control': 'private, no-store',
          'Content-Type': 'application/json',
        })
        .end('{}');
      return;
    }
    const headers = { cookie: req.headers.cookie ?? '', origin: req.headers.origin ?? '' };
    if (req.method !== 'PUT' && req.method !== 'GET') {
      res
        .writeHead(405, {
          Allow: 'GET, PUT',
          'Cache-Control': 'private, no-store',
          'Content-Type': 'application/json',
        })
        .end('{}');
      return;
    }
    const response = await vote(new Request(url, { method: req.method, headers }), entry);
    res.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text());
  };
}

if (import.meta.main) {
  createServer(feedbackHandler()).listen(Number(process.env.PORT || 4334), '127.0.0.1');
}

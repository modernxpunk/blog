import { randomUUID } from 'node:crypto';
import type { Client, InStatement } from '@libsql/client';

export const feedbackPrefix = '/api/feedback/';
const choices = ['useful', 'tried', 'unclear'] as const;
const cookieName = 'mp_feedback';
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const schema = `CREATE TABLE IF NOT EXISTS votes (
  entry TEXT NOT NULL, reader TEXT NOT NULL,
  vote TEXT NOT NULL CHECK (vote IN ('useful','tried','unclear')),
  PRIMARY KEY (entry, reader)
) WITHOUT ROWID`;

export function feedbackResponse(
  status: number,
  data: unknown = {},
  headers?: Record<string, string>,
) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', ...headers },
  });
}

export function createReaderVotes(connect: () => Client) {
  let ready: Promise<Client> | undefined;
  function database() {
    if (!ready) {
      const client = connect();
      ready = client
        .execute(schema)
        .then(() => client)
        .catch((error) => {
          ready = undefined;
          client.close();
          throw error;
        });
    }
    return ready;
  }

  return async (request: Request, entry: string) => {
    const url = new URL(request.url);
    const id = request.headers
      .get('cookie')
      ?.split(/;\s*/)
      .find((kv) => kv.startsWith(cookieName + '='))
      ?.slice(cookieName.length + 1);
    const knownReader = id && uuid.test(id) ? id : undefined;
    const reader = knownReader ?? randomUUID();
    let mutation: InStatement | undefined;
    if (request.method === 'PUT') {
      if (!knownReader || request.headers.get('origin') !== url.origin)
        return feedbackResponse(403);
      const vote = url.searchParams.get('vote');
      if (vote === 'none') {
        mutation = { sql: 'DELETE FROM votes WHERE entry=? AND reader=?', args: [entry, reader] };
      } else if (vote && choices.some((choice) => choice === vote)) {
        mutation = {
          sql: 'INSERT INTO votes (entry,reader,vote) VALUES (?,?,?) ON CONFLICT(entry,reader) DO UPDATE SET vote=excluded.vote',
          args: [entry, reader, vote],
        };
      } else return feedbackResponse(400);
    } else if (request.method !== 'GET') return feedbackResponse(405, {}, { Allow: 'GET, PUT' });

    try {
      const client = await database();
      const query = {
        sql: `SELECT vote, COUNT(*) AS total, MAX(reader = ?) AS mine FROM votes WHERE entry=? GROUP BY vote`,
        args: [reader, entry],
      };
      const result = mutation
        ? (await client.batch([mutation, query], 'write'))[1]
        : await client.execute(query);
      const counts = { useful: 0, tried: 0, unclear: 0 };
      let mine = null;
      for (const row of result.rows) {
        const choice = row.vote as (typeof choices)[number];
        counts[choice] = Number(row.total);
        if (Number(row.mine)) mine = choice;
      }
      const secure = url.protocol === 'https:' || process.env.FEEDBACK_SECURE_COOKIE === '1';
      return feedbackResponse(
        200,
        { counts, mine },
        knownReader
          ? {}
          : {
              'Set-Cookie':
                cookieName +
                '=' +
                reader +
                '; HttpOnly; SameSite=Lax; Path=' +
                feedbackPrefix +
                '; Max-Age=31536000' +
                (secure ? '; Secure' : ''),
            },
      );
    } catch (error) {
      // Database errors can contain connection details. Log only the driver error code.
      console.error(
        'Reader feedback unavailable',
        error instanceof Error && 'code' in error ? error.code : 'DATABASE_UNAVAILABLE',
      );
      return feedbackResponse(503);
    }
  };
}

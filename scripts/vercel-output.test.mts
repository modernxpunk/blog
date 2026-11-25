import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const output = new URL('../.vercel/output/', import.meta.url);
const artifact = (path: string) => readFile(new URL(path, output), 'utf8');
const entryPath = '/api/feedback/recipes/the-genie-effect';

test('Vercel serves the built pages as files and routes votes to Node 24', async () => {
  for (const file of [
    'index.html',
    'play/doom/index.html',
    'recipes/index.html',
    'recipes/the-genie-effect/index.html',
    'blog/the-math-behind-doom/index.html',
    'rss.xml',
    'sitemap-index.xml',
    'robots.txt',
  ]) {
    assert.ok((await artifact('static/' + file)).length > 0, file);
  }
  const { routes, version } = JSON.parse(await artifact('config.json')) as {
    version: number;
    routes: { handle?: string; src?: string; dest?: string }[];
  };
  assert.equal(version, 3);
  const filesystem = routes.findIndex((route) => route.handle === 'filesystem');
  const route = routes.findIndex(
    (route) => route.src?.includes('/api/feedback') && new RegExp(route.src).test(entryPath),
  );
  assert.ok(filesystem >= 0 && route > filesystem);
  const folder = 'functions/' + routes[route].dest + '.func/';
  const { handler, runtime } = JSON.parse(await artifact(folder + '.vc-config.json'));
  assert.equal(runtime, 'nodejs24.x');
  // Run the shipped function without ever connecting the test to a remote database.
  delete process.env.TURSO_DATABASE_URL;
  delete process.env.TURSO_AUTH_TOKEN;
  const { default: app } = await import(new URL(folder + handler, output).href);
  const fetchPath = (path: string, init?: RequestInit) =>
    app.fetch(new Request(new URL(path, 'https://preview.example'), init));
  const missing = await fetchPath('/api/feedback/recipes/no-such-published-recipe');
  assert.equal(missing.status, 404);
  const denied = await fetchPath(entryPath + '?vote=useful', {
    method: 'PUT',
    headers: { origin: 'https://another.example' },
  });
  assert.equal(denied.status, 403);
  const unavailable = await fetchPath(entryPath);
  assert.equal(unavailable.status, 503);
  assert.match(unavailable.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await unavailable.json(), {});
  assert.equal((await fetchPath('/definitely-missing/')).status, 404);
});

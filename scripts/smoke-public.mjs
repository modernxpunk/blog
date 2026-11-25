const origin = process.argv[2] ?? 'https://modernpunk.dev';
const pages = [
  ['/', 'ModernPunk — Personal Desktop'],
  ['/blog/', 'Blog · ModernPunk'],
  ['/recipes/', 'Recipes · ModernPunk'],
  ['/blog/the-math-behind-doom/', 'The Math Behind DOOM'],
  ['/recipes/the-genie-effect/', 'The Genie Effect'],
  ['/recipes/one-painted-wing-32-poses/', 'One painted wing, 32 poses'],
  ['/play/doom/', 'Play DOOM · ModernPunk'],
];
const checks = {
  ...Object.fromEntries(pages.map(([path, title]) => [path, `<title>${title}</title>`])),
  '/rss.xml': /<rss\b[^>]*>\s*<channel>/i,
  '/robots.txt': /^User-agent:\s*\*[\s\S]*^Sitemap:\s*https?:\/\//im,
  '/sitemap-index.xml': /<sitemapindex\b[^>]*>\s*<sitemap>/i,
  '/__missing-route-smoke-check__/': null,
  '/api/feedback/recipes/the-genie-effect': hasCounts,
};

/** @param {string} body */
function hasCounts(body) {
  const counts = JSON.parse(body).counts;
  return ['useful', 'tried', 'unclear'].every(
    (key) => Number.isSafeInteger(counts?.[key]) && counts[key] >= 0,
  );
}
await Promise.all(
  Object.entries(checks).map(async ([path, marker]) => {
    const url = new URL(path, origin);
    try {
      const response = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      const expected = marker === null ? 404 : 200;
      if (response.status !== expected) {
        await response.body?.cancel();
        throw new Error(`expected HTTP ${expected}, received ${response.status}`);
      }
      if (marker === null) await response.body?.cancel();
      else {
        const body = await response.text();
        const valid =
          typeof marker === 'function'
            ? marker(body)
            : typeof marker === 'string'
              ? body.includes(marker)
              : marker.test(body);
        if (!valid) throw new Error('unexpected response content');
      }
      console.log(`${response.status} ${url}`);
    } catch (error) {
      console.error(`${url} ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }),
);

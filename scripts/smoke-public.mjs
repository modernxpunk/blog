const origin = process.argv[2] ?? 'https://modernpunk.dev';
const paths = [
  '/',
  '/blog/',
  '/blog/the-math-behind-doom/',
  '/play/doom/',
  '/rss.xml',
  '/robots.txt',
  '/sitemap-index.xml',
];

await Promise.all(
  paths.map(async (path) => {
    const url = new URL(path, origin);
    try {
      const response = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      await response.body?.cancel();
      const location = response.headers.get('location');
      if (response.status === 200) console.log(`200 ${url}`);
      else throw new Error(`HTTP ${response.status}${location ? ` → ${location}` : ''}`);
    } catch (error) {
      console.error(`${url} ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }),
);

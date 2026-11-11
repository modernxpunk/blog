# Architecture

This is a static Astro 7 site. Production serves `dist/`; it does not run Node,
handle user submissions, or store application data. MDX is trusted executable
repository content, so review contributed MDX before building it.

## Publishing flow

1. `src/content.config.ts` loads `src/content/blog/**/*.{md,mdx}` and validates
   title, description, publication date, optional update date, and optional image.
2. `src/pages/index.astro` lists collection entries newest first. The collection
   entry ID is the public article path.
3. `src/pages/blog/[...slug].astro` enumerates those IDs at build time and renders
   each entry inside `src/layouts/main.astro`.
4. `src/components/base-head.astro` owns canonical URLs, social metadata, fonts,
   icons, and feed discovery. `src/consts.ts` owns default site text.
5. `src/pages/rss.xml.js` uses the same collection. The sitemap integration uses
   the generated routes and `site` URL from `astro.config.mjs`.

`src/styles/global.css` owns Tailwind theme tokens and typography. Images in
`src/assets/` go through Astro's asset pipeline; `public/` files are copied as-is.
The font provider downloads and self-hosts the configured font during builds.
An uncached build therefore needs access to the provider even though deployed
pages serve their own assets.

## Boundaries

- Validate content in the collection schema, not differently in each page.
- Keep collection IDs consistent across index links, article paths, feeds, and
  sitemaps. Change these together if the URL policy changes.
- Keep shared metadata in BaseHead and site chrome in the layout. Introduce a
  separate module only when it owns a distinct rule or is reused.
- Native Node tests cover the quality-gate runner, local asset-downloader file safety,
  and companion session lifecycle. There is no application business logic to unit-test
  yet. Browser tests exercise the current integration and publishing flows. Add focused
  unit tests when a real parser, state transition, or calculation appears; do not add
  another runner by default.
- A database, authentication, uploads, remote content, or server rendering would
  change the trust boundaries. Record that decision and re-evaluate tests,
  dependency exceptions, deployment, and permissions before introducing it.

## Foundation decisions (2026-10-24)

- Retain the static architecture and existing formatter/linter/hooks. Three dev
  dependencies add the missing type checker, its supported TypeScript 6 runtime,
  and Playwright; no production service or runtime framework was added.
- Use Node 24 and the pinned pnpm/lockfile for development and CI. One browser
  engine with two viewports tests the real publishing flow without a second unit
  runner. Revisit that choice when application logic or browser requirements grow.
- Store project instructions only in `AGENTS.md`; point all clients at the same
  verification workflow under `.agents/skills`.
  Personal trust, model selection, MCP credentials, and sandbox policy stay local.

# Architecture

Astro prerenders the desktop, game, articles, and feeds. Local preview serves `dist/`. A Vercel build packages those files and a Node.js function in `.vercel/output/`. Review
contributed MDX before building because it can execute code.

## Publishing flow

1. `src/content.config.ts` validates the frontmatter for posts in `src/content/blog/` and short code recipes in `src/content/recipes/`.
   Write dates as quoted `YYYY-MM-DD` strings so invalid dates fail the build.
2. `src/pages/index.astro` builds the desktop homepage with About Me, Blog Posts and Recipes
   folders, and a DOOM window that loads the shared game from `/play/doom/` on first
   launch. The standalone route also works as a direct link. `/blog/` is the full article
   index. Each folder and its index list entries newest first. The site RSS includes both collections.
   `src/pages/blog/[...slug].astro` builds one page per blog ID. Recipes use the matching route under `src/pages/recipes/`. Links to
   pages use a trailing slash.
3. `src/layouts/main.astro` provides the shared page layout.
   `src/components/base-head.astro` renders canonical URLs, social previews, and a JSON-LD graph.
   Blog posts and code recipes share `BlogPosting` markup with the visible byline, dates,
   and archive breadcrumbs. Keep the lead paragraph useful as a standalone answer and
   write a unique description for each entry. For a social preview, set `heroImage` and
   `heroImageAlt`. Set `updatedDate` only when the published content changes materially.

The `site` setting in `astro.config.mjs` uses the build-time `SITE_URL`, then Vercel’s project production domain, with `https://modernpunk.dev` as the local default. It supplies the public origin for metadata,
RSS, and the sitemap. The build generates `robots.txt` with the sitemap URL. Public pages
are open to search crawlers, including OAI-SearchBot. The feedback API is excluded from crawling.

The DOOM feature is an MDX post with a dedicated editorial layout. Its labs and
game share the native TypeScript geometry and Canvas renderer in `src/doom/`.
The grid raycasting lab uses a separate renderer so readers can compare it with BSP.
The article and its source links render as static HTML.

## Assets

`src/styles/global.css` defines the theme. Astro processes images in
`src/assets/` and copies `public/` as-is. The first uncached build downloads
fonts, which the site then serves from its own files.

## Reader interactions

The article stays static. Each entry's canonical path identifies its bookmark,
discussion, and feedback. Bookmarks live in localStorage on the reader's device.
Native share, link copying, snippet downloads, and the RSS feed work independently
of either service below. The Genie recipe enables its animated preview with
`preview: genie` in frontmatter.

### Anonymous reactions

The Vercel build registers one on-demand endpoint, `/api/feedback/[...entry]`.
It checks the requested article against the Astro content collection. A server-only
libSQL client reads and writes the Turso database over HTTP. The function initializes
the existing votes schema on first use. Changing or retracting a vote and returning
the updated counts happens in one transaction. The browser receives an HTTP-only,
same-site cookie, marked Secure on HTTPS. Feedback responses bypass shared caches.

Local dev and preview use the same vote queries with a SQLite file in `.reader-data/`.
`READER_FEEDBACK_DB` overrides the local path. The standalone `pnpm feedback:serve`
command remains available for self-hosting with `dist/`, a persistent disk, and a
same-origin proxy that preserves Host. Set `FEEDBACK_SECURE_COOKIE=1` behind an HTTPS
proxy. Vercel uses only the configured remote database. Publishing and reading work
independently of database availability.

### Moving existing votes

For a fresh deployment the empty database is enough. To transfer votes from a live
SQLite installation, pause writes during cutover and take a consistent backup with
the SQLite CLI. Run the following from the project root, substituting an unused database name.
The backup includes committed votes from SQLite's write-ahead log.

```sh
sqlite3 .reader-data/feedback.sqlite ".backup '/tmp/modernpunk-votes.sqlite'"
turso db create YOUR_DATABASE_NAME --from-file /tmp/modernpunk-votes.sqlite
```

Set the Vercel deployment’s Turso URL and database token to this database and redeploy.
The primary key and cookie name are shared between both hosts. Existing reader cookies
continue to identify a vote when the public hostname stays the same. See [Turso’s database import options](https://docs.turso.tech/cli/db/create).

### Threaded discussion

Enable Discussions on a public GitHub repository, install the Giscus GitHub App
on it, and select the repository and category in the [Giscus configurator](https://giscus.app/).
An Announcements category lets the app create threads while readers can still reply.
Copy the four public values from the generated embed into the build environment
(see `.env.example`) and rebuild. No access token belongs in the site.
Discussion threads map to the canonical path, so keep it stable when editing a title.
The embed loads when a reader opens Comments. Reading is public and posting uses
GitHub sign-in. Without all four settings the site omits the discussion section.

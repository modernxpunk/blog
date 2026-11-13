# Architecture

Astro builds the blog into `dist/`. The host serves those files. Review
contributed MDX before building because it can execute code.

## Publishing flow

1. `src/content.config.ts` validates the frontmatter for posts in `src/content/blog/`.
   Write dates as quoted `YYYY-MM-DD` strings so invalid dates fail the build.
2. The home page and RSS list posts newest first. `src/pages/blog/[...slug].astro` builds
   one page per collection ID under `/blog/`. Home, RSS, and sitemap links use
   the same paths with a trailing slash.
3. `src/layouts/main.astro` provides the shared page layout.
   `src/components/base-head.astro` renders canonical URLs, social metadata, and
   `BlogPosting` structured data. Article dates in the metadata match the page.

The `site` setting in `astro.config.mjs` supplies the public origin for metadata,
RSS, and the sitemap. The build generates `robots.txt` with the sitemap URL.

The DOOM feature is an MDX post with a dedicated editorial layout. Its labs and
game share the native TypeScript geometry and Canvas renderer in `src/doom/`.
The grid raycasting lab uses a separate renderer so readers can compare it with BSP.
The article and its source links render as static HTML.

## Assets

`src/styles/global.css` defines the theme. Astro processes images in
`src/assets/` and copies `public/` as-is. The first uncached build downloads
fonts, which the site then serves from its own files.

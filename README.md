# Astro blog

A static blog with Markdown and MDX articles, RSS, sitemaps, and self-hosted fonts.

## Start locally

Install Node 24 (see `.node-version`) and pnpm 10.34.7 (pinned in `package.json`).
Use a Node version manager and the [official pnpm setup](https://pnpm.io/installation)
if those versions are not available. No application credentials are required.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm dev --background
```

The development URL is normally `http://localhost:4321`. Use `pnpm astro dev status`,
`pnpm astro dev logs`, and `pnpm astro dev stop` to manage the background server.
On Linux, `pnpm exec playwright install --with-deps chromium` also installs the
browser's system libraries and may require administrator access.

### Guardian animation playground

With `pnpm dev` running, open `/dev/animation-playground/` to compare two motions on the terrace griffin. Scrub the shared timeline, step through individual poses, or save and export a preset. Amplitude sets joint travel. Intensity controls how the carved feathers pitch under load. The far wing follows the near wing with a slight delay.

Edit the named motion cues in `src/dev/wing-clips.ts` and playback speed, idle delay, sampling rate, and variant durations in `src/desktop/wing-motion.ts`. Run `node scripts/render-guardian-wingbeat.mts <dev-server-url>` to bake the five transparent sequences, then `node scripts/compose-wallpaper.mjs` to update the still wallpapers. The development playground renders the articulated wings with Three.js. The homepage loads the selected sprite sheet on demand.

On the homepage, every fifth click cycles through the flap, power, and stretch reactions. The idle and waking movements play automatically.

## Commands

| Command                             | Purpose                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| `pnpm check`                        | Check Astro, TypeScript, and JavaScript; errors and warnings fail.             |
| `pnpm lint --deny-warnings`         | Lint source with Oxlint.                                                       |
| `pnpm format` / `pnpm format:check` | Format files / verify formatting with Oxfmt.                                   |
| `pnpm test`                         | Test the quality gate, then run `pnpm test:e2e`.                               |
| `pnpm test:e2e`                     | Build fresh output, then run desktop/mobile Chromium tests.                    |
| `pnpm validate`                     | Check formatting, lint, and types, then run `pnpm test`.                       |
| `pnpm quality:gate`                 | Final gate with automatic diff scope and READY/BLOCKED report.                 |
| `pnpm test:quality-gate`            | Test the quality-gate runner.                                                  |
| `pnpm security`                     | Network-dependent audit gate for unignored high/critical advisories.           |
| `pnpm build`                        | Build static files into `dist/`.                                               |
| `pnpm preview --background`         | Inspect a production build; manage with `pnpm astro preview status/logs/stop`. |

Browser tests cover article navigation, metadata, local assets, RSS, crawler
discovery, mobile overflow, and missing routes. They start their own preview on port 4323.
If a test fails, inspect its trace in `test-results/` with
`pnpm exec playwright show-trace <path-to-trace.zip>`.

Verify Astro checker support before upgrading to a new major TypeScript version.

## Deploy to Vercel

1. Import the repository into Vercel with the repository root as the Root Directory.
   The checked-in settings select Astro, Node 24, the pinned pnpm version, and the
   Vercel build. Leave the Output Directory override empty.
2. Connect a **libSQL database** using the [Turso Cloud integration](https://vercel.com/marketplace/tursocloud).
   It supplies `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. Use a separate database
   for Preview so test votes stay out of production. The first feedback request
   creates the table. The build itself needs no database credentials.
3. Deploy after setting the variables. Vercel's production domain supplies canonical,
   share and feed URLs. Set `SITE_URL` to an absolute origin if you prefer a specific
   custom domain. To enable GitHub comments, add the four public Giscus settings in
   [the discussion setup](docs/architecture.md#threaded-discussion) before building.

Run `pnpm test:vercel` locally to build and check the deployable artifact. After
deployment, `pnpm smoke:public https://your-project.vercel.app` checks the public
pages, discovery files, and feedback endpoint without casting a vote. To bring
existing SQLite votes into production, see [data migration](docs/architecture.md#moving-existing-votes).

## Reader features

Recipe bookmarks stay on the reader’s device. Feedback counts are shared through
Turso on Vercel and through SQLite on your machine. Comments use an optional Giscus discussion. See [reader setup](docs/architecture.md#reader-interactions)
for production routing, persistent storage, and the four public Giscus settings.

## Repository map

- `src/content.config.ts`, `src/content/blog/`: article schema and trusted content.
- `src/pages/`: index, static article routes, and RSS.
- `src/layouts/`, `src/components/`, `src/styles/`: shared rendering and styles.
- `tests/site.spec.ts`, `playwright.config.ts`: publishing/browser checks.
- `AGENTS.md`: shared project instructions.
- `.agents/skills/repo-quality-gate/`: verification workflow.
- [Architecture](docs/architecture.md): data flow and trust boundaries.

## Quality gates and production setup

Husky runs staged lint and conventional-commit checks. Read-only GitHub CI installs
from the lockfile, checks formatting/lint/types, audits dependencies, and runs
Chromium tests against a fresh build. Failure traces are retained for seven days.
Dependabot proposes npm and GitHub Action updates weekly. New dependencies have
install scripts disabled unless listed in `pnpm-workspace.yaml`.

The optional asset downloader and visual companion have local safety fixes.
When updating either tool, run its tests with `node --test <path>`.

- `.agents/skills/design-taste-frontend/tests/assets.node.mjs`
- `.agents/skills/brainstorming/tests/brainstorm.node.mjs`

Keep `.superpowers/` session files local because they contain access keys and private
mockups.

For a plain static host, build with `pnpm build` and serve `dist/`. Set `SITE_URL` in the build environment when changing domains. After publishing, run `pnpm smoke:public` to
verify the contents of the homepage, writing indexes, featured articles, game,
RSS, robots file, and sitemap. It also checks that a missing page returns HTTP 404. Pass a URL to check another host.
Enable Dependabot alerts and security updates and require the `Checks` job in
GitHub branch rules.

The visual starter originated in [Astro's blog template](https://github.com/withastro/astro/tree/main/examples/blog),
based on [Bear Blog](https://github.com/HermanMartinus/bearblog/).

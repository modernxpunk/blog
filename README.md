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

Build with `pnpm build` and serve `dist/`. Set `site` in `astro.config.mjs` to the
public URL when changing domains. After publishing, run `pnpm smoke:public` to
check that the public homepage, blog index, DOOM article, RSS, robots file, and sitemap serve
direct HTTP 200 responses. Pass a URL as an argument to check another host.
Enable Dependabot alerts and security updates and require the `Checks` job in
GitHub branch rules.

The visual starter originated in [Astro's blog template](https://github.com/withastro/astro/tree/main/examples/blog),
based on [Bear Blog](https://github.com/HermanMartinus/bearblog/).

# Astro blog and agent-ready project foundation

A small static blog with Markdown/MDX articles, RSS, sitemaps, shared metadata,
Tailwind typography, and self-hosted fonts. It keeps Codex and Claude Code on the
same instructions and gives humans and agents the same verification commands.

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
| `pnpm test` or `pnpm test:e2e`      | Build fresh output, then run desktop/mobile Chromium tests.                    |
| `pnpm validate`                     | Formatting, lint, types, build, and browser tests in order.                    |
| `pnpm quality:gate`                 | Final gate with automatic diff scope and READY/BLOCKED report.                 |
| `pnpm test:quality-gate`            | Native Node tests for the gate, asset downloads, and companion sessions.       |
| `pnpm security`                     | Network-dependent audit gate for unignored high/critical advisories.           |
| `pnpm build`                        | Build static files into `dist/`.                                               |
| `pnpm preview --background`         | Inspect a production build; manage with `pnpm astro preview status/logs/stop`. |

Tests cover article navigation/home links, metadata, local assets, RSS items,
sitemap destinations, mobile overflow, and missing routes. They use port 4323,
start their own preview, and fail if that port is occupied. Failure traces are
saved under `test-results/`. Native Node tests cover the gate runner, asset downloader,
and companion session lifecycle; the application has no pure business
logic that needs a separate unit suite. Chromium smoke checks do not certify
accessibility, every browser, visual design, or hosting configuration.

Astro's current checker requires TypeScript 6; do not upgrade to TypeScript 7
until checker support is verified. A first uncached build downloads configured
font assets; deployed pages serve those assets locally.

## Repository map

- `src/content.config.ts`, `src/content/blog/`: article schema and trusted content.
- `src/pages/`: index, static article routes, and RSS.
- `src/layouts/`, `src/components/`, `src/styles/`: shared rendering and styles.
- `tests/site.spec.ts`, `playwright.config.ts`: publishing/browser checks.
- `AGENTS.md`: shared project instructions for Codex and current Claude Code.
- `.agents/skills/repo-quality-gate/`: the final verification workflow, referenced from
  `AGENTS.md`. Codex also discovers it as a skill; Claude reads the referenced file.
- [Architecture](docs/architecture.md): data flow and trust boundaries.
- [Agent workflow](docs/agent-workflow.md): research, debugging/review, permissions,
  optional MCP setup, evaluation scenarios, dependency exceptions, and backlog.

No agent client, MCP server, paid model, or account is required to run the checks.
Manual instruction-loading checks are in the workflow because client versions
and settings vary. No Claude-specific files or symlinks are needed.

## Quality gates and production setup

Husky runs staged lint and conventional-commit checks. Read-only GitHub CI installs
from the lockfile, checks formatting/lint/types, audits dependencies, and runs
Chromium tests against a fresh build. Failure traces are retained for seven days.
Dependabot proposes npm and GitHub Action updates weekly. New dependencies have
install scripts disabled unless listed in `pnpm-workspace.yaml`.

Formatting and linting exclude the imported skill packages named in `.oxfmtrc.json`
and `.oxlintrc.json`; the project-owned quality gate remains checked. The imported
asset downloader and companion launcher have local safety fixes covered by
`tests/assets.node.mjs` and `tests/brainstorm.node.mjs`.
Preserve those fixes when updating the skills. Visual-companion sessions under
`.superpowers/` are ignored because they contain access keys and private mockups.

Two dependency advisories remain documented in the agent workflow; one exact
unpatched build-cache advisory is acknowledged, and the moderate CSS-parser
advisory remains below the high/critical gate. This is not a zero-vulnerability
claim. Reassess both before changing the content or deployment trust model.

Before reusing this foundation, set your site URL in `astro.config.mjs`, site text
in `src/consts.ts`, content, icons, and fallback image. Hosting must build with
`pnpm build` and serve `dist/`. A repository administrator must enable Dependabot
alerts/security updates and require the `Checks` job in branch rules. Those remote
settings and deployment are manual; this repository does not configure an account.

The visual starter originated in [Astro's blog template](https://github.com/withastro/astro/tree/main/examples/blog),
based on [Bear Blog](https://github.com/HermanMartinus/bearblog/).

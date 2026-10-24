# Agent foundation implementation plan

Goal: make this small static Astro blog a reusable, verifiable starting point for
Codex, Claude Code, and other agents without changing its public behavior.

Architecture: keep the current content collection, shared layout, static output,
pnpm, Oxlint/Oxfmt, Husky, and read-only CI. Share instructions and one focused
verification skill; add type checking and browser tests around real publishing flows.

## Constraints and acceptance

- Preserve the existing uncommitted home-link, CSS, and dependency patches.
- Do not commit, push, deploy, change external services, install global tools, or run paid agent jobs.
- Keep `AGENTS.md` as the only project instruction file, using native client discovery.
- Do not add runtime services, model defaults, automatic MCP servers, blanket permissions, or redundant hooks.
- Finish when the commands below pass on Node 24, shared workflow references resolve, and independent review has no unresolved correctness findings.
- Put additional ideas in the workflow document's backlog; do not expand this plan indefinitely.

## P0 — reproducible verification

- [x] Align the declared Node version with the existing Node 24 development/CI target.
- [x] Install only the development tools needed for Astro checking and Chromium E2E tests; pin TypeScript to the stable major supported by `astro check`.
- [x] Add `check`, `test`, `test:e2e`, `format:check`, and `validate` commands; preserve existing commands.
- [x] Add browser tests of index-to-article-to-home navigation, article metadata/assets, RSS destinations, and sitemap destinations at desktop and mobile widths. Do not invent business logic just to add unit tests.
- [x] Make `pnpm validate` run formatting, lint, type checking, a fresh build, and browser tests, failing on errors. Test missing routes and broken navigation with temporary mutations and restore them.
- [x] Extend CI with those checks, Chromium installation, and a dependency audit. Track any exact unavoidable advisory exception with its reason; never ignore all unfixable advisories.
- [x] Expand secret/local-output ignores and npm Dependabot updates; remove redundant build-permission configuration.

## P1 — portable agent workflow

- [x] Replace starter prose with accurate setup, commands, test boundaries, and manual hosting/security setup.
- [x] Keep root instructions short; link architecture and detailed workflow only when relevant.
- [x] Add one portable `repo-quality-gate` workflow under `.agents/skills`, referenced directly by `AGENTS.md` for all clients.
- [x] Record official research sources, debugging/review procedures, manual MCP/sandbox setup, and finite agent-evaluation scenarios in one workflow document.
- [x] Verify links/frontmatter and exercise the skill in an independent agent without invoking an external model CLI.

## P2 — deliberately deferred

No database/migration framework, unit runner without pure application logic, extra
browser engines, autonomous eval harness, custom agent hooks, or hosted AI review.
Add these only for a concrete project requirement or measured recurring failure.

## Review focus

Check that tests use the current build, cannot silently attach to somebody else's
server, clean up their own server, and make real assertions about routes/XML/assets.
Check that scripts and documented commands agree; no secret or host-specific path
enters shared configuration; shared workflow references and prior work survive.

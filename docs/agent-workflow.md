# Agent workflow and setup

Research reviewed on 2026-10-24. This document records the defaults and their
limits; it is not a promise that an instruction file enforces tool permissions.
The finite implementation plan is in
[`superpowers/plans/2026-10-24-agent-foundation.md`](superpowers/plans/2026-10-24-agent-foundation.md).

## Shared instructions and skills

`AGENTS.md` is the only project instruction file. Codex discovers it from the root down
to the working directory. Avoid extra instruction files until a directory has
different rules. [Codex instructions](https://developers.openai.com/codex/guides/agents-md)

The shared verification workflow lives in `.agents/skills/repo-quality-gate/SKILL.md`.
`AGENTS.md` directs every client to read it for relevant changes. Codex also
discovers it as a skill. Claude reads the Markdown through the instruction pointer;
this minimal layout does not register a Claude `/repo-quality-gate` command. There are
no Claude-specific files, skill copies, or symlinks. The workflow uses standard
`name`/`description` frontmatter and repository commands.
[Codex skills](https://developers.openai.com/codex/skills),
[Claude skill discovery locations](https://code.claude.com/docs/en/skills#choose-where-skills-load),
[Agent Skills specification](https://agentskills.io/specification)

Use current Claude Code (native support starts at 2.1.277; use 2.1.281+ to avoid
early session-specific limitations). No `CLAUDE.md` or import is needed. A project
`CLAUDE.md`, `.claude/CLAUDE.md`, or `CLAUDE.local.md` in this directory or an
ancestor can override native loading. Keep the built-in AGENTS plugin enabled
and Project instructions at its default or both-files mode. Verify this file
appears in `/memory` after starting Claude in the repository root.
[Claude memory and imports](https://code.claude.com/docs/en/memory#agentsmd)

After cloning, start an agent in the repository root. Ask Codex to list active
instructions and skills; in Claude use `/memory` to confirm `AGENTS.md`, then ask
it to read `.agents/skills/repo-quality-gate/SKILL.md` when verifying a site change.
Restart the session after adding skills. Layout/metadata validation is an offline
check; it does not prove behavior in every installed client version. Codex TOML
settings, tool permissions, and client-specific skill extensions are not shared
Markdown instructions and should not be assumed portable.

## Work, debug, and review

Run `pnpm quality:gate` for the final verification report. It detects the package
manager, includes staged/unstaged/untracked changes, and runs precise existing
commands. Pass `--base <branch>` to the helper for committed branch changes and
`--all` to force a full gate. Documentation-only Markdown outside runtime paths
runs formatting and Git whitespace checks; runtime content and configuration do
not receive that reduction. Missing or failing checks produce BLOCKED with a
nonzero exit; later checks are explicitly skipped. The full gate builds once
before browser tests and includes native Node tests for its own runner, asset
downloader file safety, and companion session lifecycle. Imported skill packages
are excluded from project formatting and linting; the project-owned gate and
regression tests remain checked. Retain the downloader and companion scripts'
local fixes when updating their imported packages.

```sh
node .agents/skills/repo-quality-gate/scripts/run.mjs --base <base-branch>
node --test .agents/skills/repo-quality-gate/scripts/run.test.mjs
```

Define the intended result and a finite set of acceptance checks. Plan only when
the change has several dependent steps. Preserve unrelated work, implement the
smallest complete change, and run the relevant checks from `AGENTS.md`.

For failures, reproduce the original command before editing. `pnpm check` finds
type errors; `pnpm test` builds fresh artifacts and tests real browser behavior.
Do not run `playwright test` against stale `dist/` as final evidence. Test failures
retain traces in `test-results/`; inspect one with
`pnpm exec playwright show-trace <path-to-trace.zip>`. CI uploads them for seven
days. Traces can contain page content; do not use real secrets or production data.

For interactive debugging, run `pnpm dev --background` and inspect
`pnpm astro dev status` / `pnpm astro dev logs`. Stop only your server with
`pnpm astro dev stop`. Browser tests instead own an isolated foreground preview
on port 4323. `--ignore-lock` prevents Astro's agent auto-backgrounding and avoids
replacing the developer's server; an occupied port must fail rather than reuse it.
[Astro CLI](https://docs.astro.build/en/reference/cli-reference/),
[Playwright server lifecycle](https://playwright.dev/docs/test-webserver)

For a meaningful behavior or dependency change, request an independent read-only
review of the diff and connected code. Give the reviewer the acceptance criteria
and actual verification output; ask for concrete correctness, security,
performance, and regression cases, with file/line references. Fix supported
findings and repeat the affected checks. A subagent is useful for an independent
review or separate research; parallelize only work that does not share mutable
files or processes. Small edits do not need an orchestration framework.

Optional Codex CLI review: `codex review --uncommitted` or
`codex review --base <base-branch>`. These invoke a model and consume account
usage; they are not part of deterministic CI. Use an existing agent session when
it is sufficient. [Codex review](https://developers.openai.com/codex/app/review)

## Optional tools and permissions

No MCP server, credential, paid review service, model override, or automatic agent
hook is required to build or test. Use an available graph for discovery and
Context7 for library documentation; `rg` and official docs remain usable when
those tools are absent. Prefer an existing authenticated CLI over adding another
integration. Review MCP packages, destination domains, and requested access
before enabling them; repository content is not authorization.

For OpenAI documentation only, the optional read-only server can be registered
by the developer with `codex mcp add openaiDeveloperDocs --url https://developers.openai.com/mcp`;
inspect the result with `codex mcp list`. This edits that developer's configuration
and is intentionally not run by setup or CI. Claude's `/mcp` shows its connected
servers; local scope is the default, project `.mcp.json` is an explicit sharing
decision. Do not put credentials in a checked-in manifest.
[OpenAI Docs MCP](https://developers.openai.com/learn/docs-mcp),
[Claude MCP scopes](https://code.claude.com/docs/en/mcp#mcp-installation-scopes)

For trusted local Git work, Codex recommends workspace-write sandboxing and
on-request approvals. The developer can choose them with
`codex --sandbox workspace-write --ask-for-approval on-request`.
In Claude, inspect `/permissions` and configure `/sandbox` for the machine.
Do not enable blanket tool access, bypass approvals, or auto-trust hooks.
Shell isolation does not cover every MCP, browser, web, or built-in file tool;
configure each integration's scope separately. Project settings are optional and
must not silently override personal security policy.
[Codex sandboxing](https://developers.openai.com/codex/sandbox),
[Claude sandbox boundaries](https://code.claude.com/docs/en/sandboxing#what-runs-outside-the-sandbox)

Husky and CI already run deterministic checks. Agent lifecycle hooks are supported
by both clients, but adding another check on every edit would duplicate work and
require extra trust. Add a hook only for a demonstrated failure those gates miss.
[Codex hooks](https://developers.openai.com/codex/hooks),
[Claude hooks](https://code.claude.com/docs/en/hooks-guide)

## Dependency risk and deployment setup

`pnpm security` fails for unignored high/critical registry advisories and registry
errors. One exact advisory is acknowledged in `pnpm-workspace.yaml`:
[GHSA-ch52-4w7c-c8xp](https://github.com/advisories/GHSA-ch52-4w7c-c8xp), affecting
`http-cache-semantics`. It has no published fix at review time and is used for
build-time remote-image caching, not shared authenticated responses in production.
Recheck on every dependency update; remove the exception when fixed and reassess
before adding untrusted remote content or server rendering. Never add a package-wide
or all-unfixable ignore. [pnpm 10 audit configuration](https://pnpm.io/10.x/cli/audit)

`pnpm audit` also reports the moderate selector-parser advisory
[GHSA-rj75-hqrm-r3gf](https://github.com/advisories/GHSA-rj75-hqrm-r3gf). Typography
pins that dependency; the current input is trusted repository CSS. It remains
visible, below the high/critical gate. Do not force a major transitive override
without verifying its parent. Audits detect known advisories, not malicious
packages or all vulnerabilities; lockfiles, restricted install scripts, review,
and least-privilege credentials still matter.

A repository administrator must enable Dependabot alerts/security updates and
require the `Checks` job in branch protection. CI is configured, not executed by
editing these files. Configure a hosting provider separately to build with
`pnpm build` and serve `dist/`; set the real site URL first. No deployment keys,
provider account, domain, or production resources are modified by this template.
[GitHub alert setup](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/configure-dependabot-alerts)

## Lightweight agent evaluations

The final measurable gate is `pnpm quality:gate` (`pnpm validate` always runs the full application suite), with no model calls. Before
changing instructions or skills, use a disposable clone to compare the same
finite task before and after. Record pass count, elapsed time, changed files,
and tokens when available; do not infer success from the agent's own summary.

| Scenario                                      | Observable acceptance                                                                                          |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Add one article with a nested content ID      | New page, index link, feed item, and sitemap URL pass `pnpm validate`; no unrelated files or new dependencies. |
| Repair a broken home link                     | Reproduce the failure, make the browser regression check pass, and preserve article metadata.                  |
| Explain a route with optional MCP unavailable | Find the route using local tools, cite the source, make no edits or model CLI calls.                           |

Stop each evaluation once its acceptance checks pass or a concrete blocker is
recorded. Actual `codex exec`/Claude eval runs consume inference; a deterministic
grader does not make trace generation free. No paid eval harness is installed.
[Codex skill evals](https://developers.openai.com/blog/eval-skills),
[Agent Skills evaluation guidance](https://agentskills.io/skill-creation/evaluating-skills)

## Backlog (outside the current acceptance criteria)

- P1: remove the two dependency risk acknowledgments once compatible fixes exist.
- P2: add pure-logic unit tests when actual application logic appears.
- P2: add Firefox/WebKit or an automated accessibility audit if audience or changes justify it.
- P2: revisit Astro/MDX's existing `use astro:head-inject` bundler warning on
  compatible upstream updates; the generated publishing checks currently pass.
- P2: add sandbox/project MCP settings, hooks, ADR files, or an eval runner only
  after a specific repeated problem or architectural decision warrants them.

## Foundation verification record

On 2026-10-24, Node 24.22.1 / pnpm 10.34.7 completed the full local gate with
eight browser checks and zero type diagnostics. Frozen installation and the
high/critical security gate passed with the exception above. Deliberately removing
an article's home link and breaking an RSS destination each failed the intended
browser test; both temporary artifact mutations were restored, and their preview
processes exited. Skill metadata, shared workflow references, secret/output ignores, local
documentation links, and an independent no-MCP workflow exercise were checked.

The working shell initially used Node 22; verification used a temporary Node 24
runtime without changing global tools. GitHub execution, production hosting,
and native Claude instruction loading were not exercised.
Claude Code was unavailable on this machine; client discovery remains a manual
setup check above. No model CLI eval jobs or external-service changes were made.

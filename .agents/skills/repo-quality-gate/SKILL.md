---
name: repo-quality-gate
description: Use when verifying code, tests, dependencies, build configuration, or database changes before declaring completion, preparing a PR, or checking release readiness. Also use for requests such as verify my changes or is this ready to merge. Not for explaining code, architecture summaries, or design proposals; documentation-only diffs get reduced checks.
---

# Repository quality gate

Run this repository's deterministic checks and report their actual results.
Read `AGENTS.md`, `package.json`, the diff, and CI configuration to understand the
scope. This repository has one root package; do not invent an affected-package
algorithm or database checks for a monorepo/database that does not exist.
Use Node 24 or newer and the package manager pinned by this repository.

From the repository root:

```sh
node .agents/skills/repo-quality-gate/scripts/run.mjs
```

For a branch review, include committed changes with `--base <base-branch>`.
Use `--all` to request the full gate even for documentation-only changes.
The default compares staged/unstaged changes with HEAD and includes untracked
files. A clean tree runs the full gate; it is not proof that nothing needs checking.

The runner detects the package manager from `packageManager` or an unambiguous
lockfile, then runs the existing format, lint, type, gate-unit, build, and browser
commands. Build runs once, immediately before browser tests. Dependency changes
also run the security gate with its documented advisory policy. Documentation
outside runtime content reduces the gate to formatting and Git diff hygiene.
Markdown under `src/` or `public/`, MDX, scripts, dependencies, and configuration
always get full checks. No checks install dependencies or browsers automatically.

The report lists affected packages, manager, base, PASS/FAIL/SKIP for each check,
and `READY` (exit 0) or `BLOCKED` (nonzero). After a failure, later expensive checks
are skipped with a reason. Missing commands and unknown options block the gate.
Do not call skipped checks passed. Do not weaken checks, rewrite imported skills,
or expand a fix beyond the task just to obtain READY. Report pre-existing failures.

For source changes, require READY before claiming verification. For an explicit
docs-only request, explain the reduced scope. Browser smoke checks do not certify
visual quality, accessibility, every browser, or deployment readiness; perform
additional review when the change requires it. No database/migration checks or
paid model jobs are part of this repository's gate.

Run runner regression tests with `node --test .agents/skills/repo-quality-gate/scripts/run.test.mjs`.
Trigger/non-trigger evaluation prompts are in `evals/evals.json`; they are manual
skill-selection cases, not a claim that a model was automatically evaluated.

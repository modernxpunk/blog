import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function git(args, cwd = process.cwd()) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || result.error?.message || 'Git failed');
  return result.stdout;
}

function main() {
  if (Number(process.versions.node.split('.')[0]) < 24)
    throw new Error('Use Node 24 or newer, as required by AGENTS.md');
  let base;
  let all = false;
  const args = process.argv.slice(2);
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--all') all = true;
    else if (args[index] === '--base' && args[index + 1]) base = args[++index];
    else
      throw new Error(
        'Usage: node .agents/skills/repo-quality-gate/scripts/run.mjs [--base REF] [--all]',
      );
  }

  const root = git(['rev-parse', '--show-toplevel']).trim();
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const lockfiles = [
    ['pnpm-lock.yaml', 'pnpm'],
    ['package-lock.json', 'npm'],
    ['yarn.lock', 'yarn'],
    ['bun.lock', 'bun'],
    ['bun.lockb', 'bun'],
  ];
  const locked = [
    ...new Set(
      lockfiles.filter(([file]) => existsSync(join(root, file))).map(([, manager]) => manager),
    ),
  ];
  const manager = manifest.packageManager?.split('@')[0] || (locked.length === 1 && locked[0]);
  if (
    !['pnpm', 'npm', 'yarn', 'bun'].includes(manager) ||
    locked.some((name) => name !== manager)
  ) {
    throw new Error('Cannot determine one package manager from packageManager and lockfiles');
  }

  const revision = base
    ? git(
        [
          'merge-base',
          'HEAD',
          git(['rev-parse', '--verify', '--end-of-options', `${base}^{commit}`], root).trim(),
        ],
        root,
      ).trim()
    : 'HEAD';
  const files = [
    ...new Set(
      [
        ...git(['diff', '--name-only', '--no-renames', '-z', revision, '--'], root).split('\0'),
        ...git(['diff', '--cached', '--name-only', '--no-renames', '-z', '--'], root).split('\0'),
        ...git(['diff', '--name-only', '--no-renames', '-z', '--'], root).split('\0'),
        ...git(['ls-files', '--others', '--exclude-standard', '-z'], root).split('\0'),
      ].filter(Boolean),
    ),
  ];
  const docsOnly =
    !all &&
    files.length > 0 &&
    files.every(
      (file) => file.endsWith('.md') && !file.startsWith('src/') && !file.startsWith('public/'),
    );
  const dependencies = files.some((file) =>
    /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|yarn\.lock|bun\.lockb?|\.npmrc)$/.test(
      file,
    ),
  );

  console.log(
    `Verification scope:\n  affected packages: [${manifest.name || '.'}]\n  package manager: ${manager}\n  base: ${revision}\n  changed files: ${files.length}\n  scope: ${docsOnly ? 'documentation only' : 'full root package'}`,
  );
  const checks = [
    ['format', 'format:check'],
    ['lint', 'lint'],
    ['typecheck', manifest.scripts?.typecheck ? 'typecheck' : 'check'],
    ['unit tests', 'test:quality-gate'],
    ['build', 'build'],
    ['e2e', 'test:browser'],
    ['security', 'security'],
  ];
  const results = [];
  let blocked = false;
  for (const [label, script] of checks) {
    if ((docsOnly && label !== 'format') || (label === 'security' && !dependencies)) {
      results.push([label, 'SKIP', docsOnly ? 'documentation only' : 'dependencies unchanged']);
      continue;
    }
    if (blocked) {
      results.push([label, 'SKIP', 'earlier check failed']);
      continue;
    }
    if (!manifest.scripts?.[script]) {
      results.push([label, 'FAIL', `Missing script: ${script}`]);
      blocked = true;
      continue;
    }
    const options =
      label === 'lint' && /\boxlint\b/.test(manifest.scripts[script]) ? ['--deny-warnings'] : [];
    const command = [
      'run',
      script,
      ...(manager === 'npm' && options.length ? ['--'] : []),
      ...options,
    ];
    console.log(`\n$ ${manager} ${command.join(' ')}`);
    const result = spawnSync(manager, command, {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, CI: 'true' },
    });
    const passed = result.status === 0;
    results.push([
      label,
      passed ? 'PASS' : 'FAIL',
      result.error?.message || (passed ? '' : `exit ${result.status ?? result.signal}`),
    ]);
    blocked ||= !passed;
  }
  let diffPassed = true;
  for (const scope of [[revision], ['--cached'], []]) {
    const diff = spawnSync('git', ['diff', '--check', ...scope, '--'], {
      cwd: root,
      stdio: 'inherit',
    });
    diffPassed &&= diff.status === 0;
  }
  results.push(['diff', diffPassed ? 'PASS' : 'FAIL', '']);
  blocked ||= !diffPassed;
  console.log('\nChecks:');
  for (const [label, status, reason] of results)
    console.log(`  ${label.padEnd(12)} ${status}${reason ? `  ${reason}` : ''}`);
  console.log(`\nResult: ${blocked ? 'BLOCKED' : 'READY'}`);
  process.exitCode = blocked ? 1 : 0;
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.log('\nResult: BLOCKED');
  process.exitCode = 1;
}

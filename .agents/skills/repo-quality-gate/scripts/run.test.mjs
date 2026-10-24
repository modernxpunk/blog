import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const runner = fileURLToPath(new URL('./run.mjs', import.meta.url));

function fixture(t, failure = '') {
  const root = mkdtempSync(join(tmpdir(), 'quality-gate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key];
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', env });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git('init', '-q');
  git('config', 'user.name', 'Gate fixture');
  git('config', 'user.email', 'gate@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', join(root, 'no-hooks'));
  const names = [
    'format:check',
    'lint',
    'check',
    'test:quality-gate',
    'build',
    'test:browser',
    'security',
  ];
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({
      name: 'fixture',
      packageManager: 'npm@10.0.0',
      scripts: Object.fromEntries(names.map((name) => [name, `node probe.cjs ${name}`])),
    }),
  );
  writeFileSync(
    join(root, 'probe.cjs'),
    `
    require('node:fs').appendFileSync('calls.log', process.argv[2] + '\\n');
    if (process.argv[2] === ${JSON.stringify(failure)}) process.exit(1);
  `,
  );
  writeFileSync(join(root, '.gitignore'), 'calls.log\n');
  writeFileSync(join(root, 'README.md'), 'Original documentation\n');
  writeFileSync(join(root, 'app.js'), 'export const value = 1;\n');
  git('add', '.');
  git('commit', '-qm', 'fixture');
  const run = (...args) =>
    spawnSync(process.execPath, [runner, ...args], {
      cwd: root,
      encoding: 'utf8',
      timeout: 30_000,
      env,
    });
  const calls = () => readFileSync(join(root, 'calls.log'), 'utf8').trim().split('\n');
  return { root, git, run, calls };
}

test('successful code change runs precise checks once with detected npm', (t) => {
  const f = fixture(t);
  writeFileSync(join(f.root, 'app.js'), 'export const value = 2;\n');
  const result = f.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /package manager: npm/);
  assert.match(result.stdout, /Result: READY/);
  assert.deepEqual(f.calls(), [
    'format:check',
    'lint',
    'check',
    'test:quality-gate',
    'build',
    'test:browser',
  ]);
});

for (const [script, label] of [
  ['lint', 'lint'],
  ['check', 'typecheck'],
  ['test:quality-gate', 'unit tests'],
  ['test:browser', 'e2e'],
]) {
  test(`${script} subprocess failure blocks completion`, (t) => {
    const f = fixture(t, script);
    writeFileSync(join(f.root, 'app.js'), 'export const value = 2;\n');
    const result = f.run();
    assert.equal(result.status, 1);
    assert.match(result.stdout, new RegExp(`${label} +FAIL`));
    assert.match(result.stdout, /Result: BLOCKED/);
    assert.equal(f.calls().at(-1), script);
  });
}

test('docs-only changes reduce the gate to formatting and diff hygiene', (t) => {
  const f = fixture(t, 'lint');
  writeFileSync(join(f.root, 'README.md'), 'Updated documentation\n');
  const result = f.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /scope: documentation only/);
  assert.match(result.stdout, /e2e +SKIP/);
  assert.deepEqual(f.calls(), ['format:check']);
});

for (const file of ['post.mdx', 'src/post.md', 'public/page.md']) {
  test(`untracked ${file} is runtime content, not documentation`, (t) => {
    const f = fixture(t);
    mkdirSync(join(f.root, 'src'), { recursive: true });
    mkdirSync(join(f.root, 'public'), { recursive: true });
    writeFileSync(join(f.root, file), 'Runtime content\n');
    const result = f.run();
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(f.calls().includes('build'));
  });
}

test('--all prevents a docs-only reduction', (t) => {
  const f = fixture(t);
  writeFileSync(join(f.root, 'README.md'), 'Updated documentation\n');
  const result = f.run('--all');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(f.calls().includes('build'));
});

test('a lockfile identifies the manager when packageManager is absent', (t) => {
  const f = fixture(t);
  const path = join(f.root, 'package.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  delete manifest.packageManager;
  writeFileSync(path, JSON.stringify(manifest));
  writeFileSync(join(f.root, 'package-lock.json'), '{"lockfileVersion":3}\n');
  const result = f.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /package manager: npm/);
});

test('dependency changes also run the security gate', (t) => {
  const f = fixture(t, 'security');
  const path = join(f.root, 'package.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  manifest.dependencies = { example: '1.0.0' };
  writeFileSync(path, JSON.stringify(manifest));
  const result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stdout, /security +FAIL/);
  assert.match(result.stdout, /Result: BLOCKED/);
});

test('an explicit base includes committed changes', (t) => {
  const f = fixture(t);
  const base = f.git('rev-parse', 'HEAD');
  writeFileSync(join(f.root, 'app.js'), 'export const value = 2;\n');
  f.git('add', '.');
  f.git('commit', '-qm', 'change');
  const result = f.run('--base', base);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /changed files: 1/);
  assert.ok(f.calls().includes('build'));
});

test('renaming code to Markdown still runs full checks', (t) => {
  const f = fixture(t);
  renameSync(join(f.root, 'app.js'), join(f.root, 'app.md'));
  f.git('add', '-A');
  const result = f.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(f.calls().includes('build'));
});

test('an unstaged restoration cannot hide staged runtime changes', (t) => {
  const f = fixture(t, 'lint');
  writeFileSync(join(f.root, 'app.js'), 'export const value = 2;\n');
  f.git('add', 'app.js');
  writeFileSync(join(f.root, 'app.js'), 'export const value = 1;\n');
  writeFileSync(join(f.root, 'README.md'), 'Updated documentation\n');
  const result = f.run();
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /lint +FAIL/);
});

test('staged whitespace errors cannot hide behind an unstaged restoration', (t) => {
  const f = fixture(t);
  writeFileSync(join(f.root, 'app.js'), 'export const value = 2; \n');
  f.git('add', 'app.js');
  writeFileSync(join(f.root, 'app.js'), 'export const value = 1;\n');
  const result = f.run();
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /diff +FAIL/);
});

test('a missing required script cannot report READY', (t) => {
  const f = fixture(t);
  const path = join(f.root, 'package.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  delete manifest.scripts.check;
  writeFileSync(path, JSON.stringify(manifest));
  const result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Missing script: check/);
  assert.match(result.stdout, /Result: BLOCKED/);
});

test('unknown arguments fail closed', (t) => {
  const f = fixture(t);
  const result = f.run('--skip-tests');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Result: BLOCKED/);
});

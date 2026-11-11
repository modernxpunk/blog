import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scripts = fileURLToPath(new URL('../.agents/skills/brainstorming/scripts/', import.meta.url));
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('BRAINSTORM_')),
);
env.PATH = dirname(process.execPath) + ':' + env.PATH;

/** @param {import('node:test').TestContext} t */
function fixture(t) {
  const startedAt = Math.floor(Date.now() / 1000);
  const root = mkdtempSync('/tmp/brainstorm-test-');
  const runtime = join(root, 'scripts');
  const project = join(root, 'project');
  cpSync(scripts, runtime, { recursive: true });
  mkdirSync(project);
  /** @type {Set<string>} */
  const sessions = new Set();
  /** @type {Set<number>} */
  const launchers = new Set();
  /** @param {string} session */
  const stop = (session) =>
    spawnSync('bash', [join(runtime, 'stop-server.sh'), session], {
      env,
      encoding: 'utf8',
      timeout: 5_000,
    });
  t.after(() => {
    // Failed launches may leave metadata without returning their startup JSON.
    for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (file.endsWith('/state/server.pid')) sessions.add(join(root, dirname(dirname(file))));
    }
    for (const name of readdirSync('/tmp')) {
      const match = /^brainstorm-(\d+)-(\d+)$/.exec(name);
      if (match && launchers.has(Number(match[1])) && Number(match[2]) >= startedAt) {
        sessions.add(join('/tmp', name));
      }
    }
    for (const session of sessions) {
      const result = stop(session);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      rmSync(session, { recursive: true, force: true });
    }
    rmSync(root, { recursive: true, force: true });
  });
  /** @param {string[]} args */
  function start(args) {
    const result = spawnSync('bash', [join(runtime, 'start-server.sh'), '--background', ...args], {
      cwd: root,
      env,
      encoding: 'utf8',
      timeout: 10_000,
    });
    launchers.add(result.pid);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    /** @type {{ state_dir: string, screen_dir: string, url: string }} */
    const info = JSON.parse(result.stdout);
    const session = resolve(root, dirname(info.state_dir));
    sessions.add(session);
    return { info, session };
  }
  return { root, project, start, stop };
}

for (const flag of ['--project-dir', '--host', '--url-host', '--idle-timeout-minutes']) {
  test(`${flag} without an operand fails instead of hanging`, () => {
    for (const operands of [[], [''], ['--foreground']]) {
      const result = spawnSync('bash', [join(scripts, 'start-server.sh'), flag, ...operands], {
        env,
        encoding: 'utf8',
        timeout: 500,
      });
      assert.equal(result.error, undefined);
      assert.equal(result.status, 1);
      assert.match(result.stdout, /requires a value/);
    }
  });
}

test('stopping a project session under /tmp preserves its mockup', (t) => {
  const f = fixture(t);
  const { session } = f.start(['--project-dir', f.project]);
  const mockup = join(session, 'content', 'screen.html');
  writeFileSync(mockup, '<h1>Keep this mockup</h1>');
  // Exercise the /tmp spelling even on macOS, where realpath uses /private/tmp.
  const result = f.stop(session.replace(/^\/private\/tmp\//, '/tmp/'));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(JSON.parse(result.stdout).status, 'stopped');
  assert.equal(readFileSync(mockup, 'utf8'), '<h1>Keep this mockup</h1>');
  assert.ok(existsSync(join(session, 'state', 'server-stopped')));
});

test('stopping a temporary session deletes its session directory', (t) => {
  const f = fixture(t);
  const { session } = f.start([]);
  const result = f.stop(session);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(JSON.parse(result.stdout).status, 'stopped');
  assert.equal(existsSync(session), false);
});

test('a relative project directory serves the files beside its process metadata', async (t) => {
  const f = fixture(t);
  const { info, session } = f.start(['--project-dir', './project']);
  const project = realpathSync(f.project);
  assert.equal(dirname(dirname(session)), join(project, '.superpowers'));
  assert.equal(info.state_dir, join(session, 'state'));
  assert.equal(info.screen_dir, join(session, 'content'));
  assert.ok(existsSync(join(info.state_dir, 'server.pid')));
  assert.ok(existsSync(join(info.state_dir, 'server-info')));
  writeFileSync(join(info.screen_dir, 'screen.html'), '<h1>Relative project works</h1>');
  const url = new URL(info.url);
  const key = url.searchParams.get('key');
  const response = await fetch(new URL('/', url), {
    headers: { Cookie: `brainstorm-key-${url.port}=${key}` },
    signal: AbortSignal.timeout(2_000),
  });
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Relative project works/);
  assert.ok(existsSync(join(project, '.superpowers', 'brainstorm', '.last-port')));
  assert.ok(existsSync(join(project, '.superpowers', 'brainstorm', '.last-token')));
});

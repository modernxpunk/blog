import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const downloader = fileURLToPath(
  new URL('../.agents/skills/design-taste-frontend/scripts/assets.mjs', import.meta.url),
);
const originalCredits = JSON.stringify([
  { file: 'assets/clip.webm', ref: 'archive:clip', credit: 'Original artist' },
]);

/** @param {import('node:test').TestContext} t */
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'asset-download-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const assets = join(root, 'assets');
  mkdirSync(assets);
  writeFileSync(join(assets, 'clip.webm'), 'original video');
  writeFileSync(join(assets, 'credits.json'), originalCredits);
  const preload = join(root, 'network.mjs');
  writeFileSync(
    preload,
    `
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const mode = process.env.ASSET_TEST_MODE;
if (['credit-write', 'image-write', 'poster-write'].includes(mode)) {
  const write = fs.writeFileSync;
  fs.writeFileSync = (file, ...args) => {
    if ((mode === 'credit-write' && String(file).includes('credits.json')) ||
        (mode === 'image-write' && String(file).endsWith('photo.jpg')) ||
        (mode === 'poster-write' && String(file).endsWith('-poster.jpg'))) {
      write(file, 'partial write');
      throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
    }
    return write(file, ...args);
  };
  syncBuiltinESMExports();
}
globalThis.fetch = async (url, options = {}) => {
  if (url === 'https://collectionapi.metmuseum.org/public/collection/v1/objects/1') {
    return Response.json({ objectID: 1, isPublicDomain: true, title: 'Photo', primaryImage: 'https://example.test/photo.jpg' });
  }
  if (url === 'https://example.test/photo.jpg') return new Response('new photo', { headers: { 'content-type': 'image/jpeg' } });
  if (url === 'https://images-api.nasa.gov/search?nasa_id=clip&media_type=video') {
    return Response.json({ collection: { items: [{ data: [{ nasa_id: 'clip', title: 'Clip' }], href: 'https://example.test/clip.json' }] } });
  }
  if (url === 'https://example.test/clip.json') return Response.json(['https://example.test/clip~small.mp4', 'https://example.test/clip~large.jpg']);
  if (url === 'https://example.test/clip~small.mp4') return new Response('new video', { headers: { 'content-type': 'video/mp4' } });
  if (url === 'https://example.test/clip~large.jpg') return new Response('new poster', { headers: { 'content-type': 'image/jpeg' } });
  if (url === 'https://archive.org/metadata/clip') {
    return Response.json({
      metadata: { identifier: 'clip', title: 'Clip', creator: 'Artist', licenseurl: 'https://creativecommons.org/licenses/by/4.0/' },
      files: [{ name: 'clip.webm', source: 'original', width: '640', height: '360', size: '9', length: '1' }],
    });
  }
  if (url !== 'https://archive.org/download/clip/clip.webm') throw new Error('Unexpected URL: ' + url);
  const headers = { 'content-type': 'video/webm' };
  if (options.headers.Range) return new Response('probe', { headers });
  if (mode === 'interrupt') {
    let sent = false;
    return new Response(new ReadableStream({
      async pull(controller) {
        await new Promise(resolve => setTimeout(resolve, 20));
        if (sent) controller.error(new Error('connection lost'));
        else { sent = true; controller.enqueue(new TextEncoder().encode('partial video')); }
      },
    }), { headers });
  }
  return new Response(mode === 'empty' ? '' : mode === 'oversize' ? new Uint8Array(1048577) : 'new video', { headers });
};
`,
  );
  const run = (mode = '', ref = 'archive:clip') =>
    spawnSync(
      process.execPath,
      ['--import', preload, downloader, '--get', ref, '--to', 'assets', '--max-mb', '1'],
      {
        cwd: root,
        env: { ...process.env, ASSET_TEST_MODE: mode },
        encoding: 'utf8',
        timeout: 5_000,
      },
    );
  return { assets, run };
}

for (const mode of ['interrupt', 'empty', 'oversize']) {
  test(`${mode} download preserves the existing video and credits`, (t) => {
    const f = fixture(t);
    const result = f.run(mode);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(readFileSync(join(f.assets, 'clip.webm'), 'utf8'), 'original video');
    assert.equal(readFileSync(join(f.assets, 'credits.json'), 'utf8'), originalCredits);
    assert.deepEqual(readdirSync(f.assets).sort(), ['clip.webm', 'credits.json']);
  });
}

for (const invalid of ['[{"ref":"old"}', '{}']) {
  test(`invalid credits ${invalid} stop the download without replacing files`, (t) => {
    const f = fixture(t);
    writeFileSync(join(f.assets, 'credits.json'), invalid);
    const result = f.run();
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(readFileSync(join(f.assets, 'credits.json'), 'utf8'), invalid);
    assert.equal(readFileSync(join(f.assets, 'clip.webm'), 'utf8'), 'original video');
  });
}

test('a failed credit write preserves the previous ledger', (t) => {
  const f = fixture(t);
  const result = f.run('credit-write');
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(readFileSync(join(f.assets, 'credits.json'), 'utf8'), originalCredits);
  assert.deepEqual(readdirSync(f.assets).sort(), ['clip.webm', 'credits.json']);
});

test('a successful download replaces the video and keeps other credits', (t) => {
  const f = fixture(t);
  const other = { file: 'assets/other.jpg', ref: 'commons:2', credit: 'Other artist' };
  writeFileSync(
    join(f.assets, 'credits.json'),
    JSON.stringify([...JSON.parse(originalCredits), other]),
  );
  const result = f.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(readFileSync(join(f.assets, 'clip.webm'), 'utf8'), 'new video');
  /** @type {{file: string, ref: string, credit: string, bytes?: number}[]} */
  const credits = JSON.parse(readFileSync(join(f.assets, 'credits.json'), 'utf8'));
  assert.equal(credits.length, 2);
  assert.deepEqual(
    credits.find((entry) => entry.ref === 'commons:2'),
    other,
  );
  assert.equal(credits.find((entry) => entry.ref === 'archive:clip')?.bytes, 9);
  assert.deepEqual(readdirSync(f.assets).sort(), ['clip.webm', 'credits.json']);
});

test('a missing credit ledger is created on the first download', (t) => {
  const f = fixture(t);
  unlinkSync(join(f.assets, 'credits.json'));
  const result = f.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const credits = JSON.parse(readFileSync(join(f.assets, 'credits.json'), 'utf8'));
  assert.equal(credits.length, 1);
  assert.equal(credits[0].ref, 'archive:clip');
});

test('a credit ledger read error stops the download', (t) => {
  const f = fixture(t);
  unlinkSync(join(f.assets, 'credits.json'));
  mkdirSync(join(f.assets, 'credits.json'));
  const result = f.run();
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(readFileSync(join(f.assets, 'clip.webm'), 'utf8'), 'original video');
  assert.deepEqual(readdirSync(f.assets).sort(), ['clip.webm', 'credits.json']);
});

test('video posters preserve unrelated images and reuse their own filename', (t) => {
  const f = fixture(t);
  writeFileSync(join(f.assets, 'clip-poster.jpg'), 'custom artwork');
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = f.run('', 'nasa:clip');
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(readFileSync(join(f.assets, 'clip-poster.jpg'), 'utf8'), 'custom artwork');
    /** @type {{ref: string, poster?: string}[]} */
    const credits = JSON.parse(readFileSync(join(f.assets, 'credits.json'), 'utf8'));
    assert.equal(
      credits.find((entry) => entry.ref === 'nasa:clip')?.poster,
      'assets/clip-poster-2.jpg',
    );
    assert.equal(readFileSync(join(f.assets, 'clip-poster-2.jpg'), 'utf8'), 'new poster');
  }
  assert.deepEqual(readdirSync(f.assets).sort(), [
    'clip-poster-2.jpg',
    'clip-poster.jpg',
    'clip.mp4',
    'clip.webm',
    'credits.json',
  ]);
});

for (const mode of ['image-write', '']) {
  test(`${mode || 'successful'} image write preserves files until replacement succeeds`, (t) => {
    const f = fixture(t);
    const ledger = JSON.stringify([
      ...JSON.parse(originalCredits),
      { file: 'assets/photo.jpg', ref: 'met:1', credit: 'Original artist' },
    ]);
    writeFileSync(join(f.assets, 'photo.jpg'), 'original photo');
    writeFileSync(join(f.assets, 'credits.json'), ledger);
    const result = f.run(mode, 'met:1');
    assert.equal(result.status, mode ? 1 : 0, result.stdout + result.stderr);
    assert.equal(
      readFileSync(join(f.assets, 'photo.jpg'), 'utf8'),
      mode ? 'original photo' : 'new photo',
    );
    if (mode) assert.equal(readFileSync(join(f.assets, 'credits.json'), 'utf8'), ledger);
    else {
      /** @type {{ref: string, bytes?: number}[]} */
      const credits = JSON.parse(readFileSync(join(f.assets, 'credits.json'), 'utf8'));
      assert.equal(credits.length, 2);
      assert.deepEqual(
        credits.find((entry) => entry.ref === 'archive:clip'),
        JSON.parse(originalCredits)[0],
      );
      assert.equal(credits.find((entry) => entry.ref === 'met:1')?.bytes, 9);
    }
    assert.deepEqual(readdirSync(f.assets).sort(), ['clip.webm', 'credits.json', 'photo.jpg']);
  });
}

test('a failed poster write preserves the poster and its ownership for the next download', (t) => {
  const f = fixture(t);
  writeFileSync(join(f.assets, 'clip-poster.jpg'), 'original poster');
  writeFileSync(
    join(f.assets, 'credits.json'),
    JSON.stringify([
      ...JSON.parse(originalCredits),
      { file: 'assets/clip.mp4', poster: 'assets/clip-poster.jpg', ref: 'nasa:clip' },
    ]),
  );
  const result = f.run('poster-write', 'nasa:clip');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(readFileSync(join(f.assets, 'clip-poster.jpg'), 'utf8'), 'original poster');
  /** @type {{ref: string, poster?: string}[]} */
  const credits = JSON.parse(readFileSync(join(f.assets, 'credits.json'), 'utf8'));
  assert.equal(
    credits.find((entry) => entry.ref === 'nasa:clip')?.poster,
    'assets/clip-poster.jpg',
  );
  const retry = f.run('', 'nasa:clip');
  assert.equal(retry.status, 0, retry.stdout + retry.stderr);
  assert.equal(readFileSync(join(f.assets, 'clip-poster.jpg'), 'utf8'), 'new poster');
  assert.deepEqual(readdirSync(f.assets).sort(), [
    'clip-poster.jpg',
    'clip.mp4',
    'clip.webm',
    'credits.json',
  ]);
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

test('shared website QA requires an explicit trusted checkout and never falls back to a live service', () => {
  for (const root of ['', '../untrusted']) {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../websites.mjs', import.meta.url)), '--json'], {
      encoding: 'utf8',
      env: { VIBESTACK_EMULATORS_DIR: root },
    });
    assert.equal(result.status, 1);
    const refusal = JSON.parse(result.stdout);
    assert.equal(refusal.ok, false);
    assert.match(refusal.error, /VIBESTACK_EMULATORS_DIR/);
  }
});

test('practice prompts require a compatible checkout before browser QA can start', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'billworld-website-tasks-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'qa'));
  writeFileSync(join(root, 'qa/consumer.mjs'), 'export const version = 1;');
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../websites.mjs', import.meta.url)), 'gmail', '--tasks', '--browse', '--json'], {
    encoding: 'utf8',
    env: { VIBESTACK_EMULATORS_DIR: root },
  });
  assert.equal(result.status, 1);
  const refusal = JSON.parse(result.stdout);
  assert.equal(refusal.ok, false);
  assert.match(refusal.error, /Update the vibestack-emulators checkout to use --tasks/);
});

test('the local website server starts without optional captures but rejects a corrupted reference PDF', async (t) => {
  const source = fileURLToPath(new URL('../', import.meta.url));
  const root = mkdtempSync(join(tmpdir(), 'billworld-websites-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const entry = join(root, 'server.mjs');
  copyFileSync(join(source, 'server.mjs'), entry);
  for (const name of readdirSync(source)) {
    if (name.endsWith('.mjs') && name !== 'server.mjs') symlinkSync(join(source, name), join(root, name));
  }
  const assets = join(root, 'public/reference-assets');
  mkdirSync(assets, { recursive: true });
  for (const file of readdirSync(join(source, 'public'), { withFileTypes: true })) {
    if (file.isFile()) copyFileSync(join(source, 'public', file.name), join(root, 'public', file.name));
  }
  mkdirSync(join(root, 'public/reference-pages'));
  mkdirSync(join(root, 'research'));
  const manifest = 'research/wvu-documents.json';
  copyFileSync(join(source, manifest), join(root, manifest));
  const [document] = JSON.parse(readFileSync(join(root, manifest), 'utf8')).documents;
  const { start } = await import(pathToFileURL(entry).href);
  const server = await start({ port: 0, adminPort: 0, googlePort: 0, dbPath: ':memory:', gmailWebhookUrl: null });
  try {
    const response = await fetch(server.baseUrl + '/reference-assets/' + document.file);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Reference document not captured' });
  } finally {
    await server.close();
  }
  writeFileSync(join(assets, document.file), 'invalid fixture');
  await assert.rejects(import(pathToFileURL(entry).href + '?corrupt'), /Reference document hash mismatch/);
});

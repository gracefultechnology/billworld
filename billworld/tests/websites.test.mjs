import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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

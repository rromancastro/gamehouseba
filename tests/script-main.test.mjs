import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { scriptIsMain } from '../scripts/script-main.mjs';

test('CLI entry detection supports node, PM2 ESM and inherited PM2 child environments', () => {
  const entry = path.resolve('scripts/application-legacy-drain.mjs'), other = path.resolve('scripts/application-copy.mjs'), url = pathToFileURL(entry).href;
  assert.equal(scriptIsMain(url, { argv: ['node', entry, 'run'], env: {} }), true);
  assert.equal(scriptIsMain(url, { argv: ['node', '/pm2/ProcessContainerFork.js', 'run'], env: { pm_exec_path: entry } }), true);
  assert.equal(scriptIsMain(url, { argv: ['node', entry, 'run'], env: { pm_exec_path: other } }), true);
  assert.equal(scriptIsMain(url, { argv: ['node', other, 'run'], env: { pm_exec_path: other } }), false);
});

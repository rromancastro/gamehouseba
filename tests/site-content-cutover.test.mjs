import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { frozenRules, rulesTests } from '../scripts/site-content-rules.mjs';
import { greenEnvironment } from '../scripts/site-content-green.mjs';
import { renderConfigs, phaseFiles, applyConfiguration } from '../scripts/site-content-nginx.mjs';
import { exportSnapshot } from '../scripts/backup-firestore.mjs';
import { loadSiteContentSnapshot } from '../scripts/import-site-content.mjs';
import { sameBlue, safeToRetire } from '../scripts/site-content-drain.mjs';

const original = `server {
    server_name gamehouseba.com www.gamehouseba.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_buffering off;
        proxy_read_timeout 86400;
    }
    listen 443 ssl;
    include /etc/letsencrypt/options-ssl-nginx.conf;
}
server {
    if ($host = gamehouseba.com) { return 301 https://$host$request_uri; }
    listen 80;
    server_name gamehouseba.com www.gamehouseba.com;
    return 404;
}
`;
test('retirement waits for the old nginx workers, all blue connections and a full idle minute', () => {
  const ready = { oldWorkersPresent: false, blueConnections: false, idleSince: 1000, now: 61000 };
  assert.equal(safeToRetire(ready), true);
  assert.equal(safeToRetire({ ...ready, oldWorkersPresent: true }), false);
  assert.equal(safeToRetire({ ...ready, blueConnections: true }), false);
  assert.equal(safeToRetire({ ...ready, idleSince: undefined }), false);
  assert.equal(safeToRetire({ ...ready, now: 60999 }), false);
  assert.equal(safeToRetire({ ...ready, now: 0 }), false);
});
test('retirement refuses to target a restarted process, another id or a SQL process', () => {
  const expected = { id: 0, pid: 123, uptime: 456 };
  const actual = { name: 'game-house', pm_id: 0, pid: 123, pm2_env: { status: 'online', pm_uptime: 456, SITE_CONTENT_MYSQL_ENABLED: 'false' } };
  assert.equal(sameBlue(expected, actual), true);
  assert.equal(sameBlue(expected, { ...actual, pid: 124 }), false);
  assert.equal(sameBlue(expected, { ...actual, pm_id: 4 }), false);
  assert.equal(sameBlue(expected, { ...actual, name: 'game-house-green' }), false);
  assert.equal(sameBlue(expected, { ...actual, pm2_env: { ...actual.pm2_env, SITE_CONTENT_MYSQL_ENABLED: 'true' } }), false);
  assert.equal(sameBlue(expected, { ...actual, pm2_env: { ...actual.pm2_env, pm_uptime: 457 } }), false);
});
test('nginx changes only the proxy port and method gate, preserving streaming headers and TLS', () => {
  const configs = renderConfigs(original);
  assert.equal(configs.green, original.replace('127.0.0.1:3000', '127.0.0.1:3001'));
  assert.equal(configs.pausedBlue.match(/if \(\$gamehouse_site_content_write_pause\)/g).length, 2);
  assert.equal(configs.pausedGreen.replace('127.0.0.1:3001', '127.0.0.1:3000'), configs.pausedBlue);
  assert.ok(configs.gate.includes('"PUT:/api/admin/prices" 1;'));
  assert.ok(configs.gate.includes('"PUT:/api/admin/popup" 1;'));
  assert.ok(configs.gate.includes('default 0;'));
  assert.equal(phaseFiles(configs, 'active-sql').gate, null);
  assert.equal(phaseFiles(configs, 'rolled-back').site, original);
  for (const changed of [original.replace(':3000', ':3010'), original.replace('proxy_pass', 'proxy_redirect'), configs.pausedBlue, original + '\nproxy_pass http://other;']) {
    assert.throws(() => renderConfigs(changed), /UNEXPECTED_NGINX_CONFIG/);
  }
});
test('invalid nginx configuration restores files without reloading; reload failure also reloads the previous config', async () => {
  for (const failure of ['test', 'reload']) {
    const calls = []; let tests = 0, reloads = 0;
    await assert.rejects(applyConfiguration({ before: 'old', after: 'new', put: value => calls.push(value),
      test: () => { calls.push('test'); if (++tests === 1 && failure === 'test') throw Error('invalid'); },
      reload: () => { calls.push('reload'); if (++reloads === 1 && failure === 'reload') throw Error('reload'); },
    }));
    assert.deepEqual(calls, failure === 'test' ? ['new', 'test', 'old', 'test'] : ['new', 'test', 'reload', 'old', 'test', 'reload']);
  }
});
test('a failed nginx recovery is surfaced explicitly', async () => {
  await assert.rejects(applyConfiguration({ before: 'old', after: 'new', put: () => { throw Error('disk'); }, test() {}, reload() {} }), /NGINX_RECOVERY_REQUIRES_ATTENTION/);
});
test('green inherits operational environment without PM2 metadata and stays paused in Firestore preflight', () => {
  const blue = { pm2_env: { status: 'online', pm_cwd: process.cwd(), NEXT_BUILD_DIRECTORY: '.next-release-f4df43b-20261111T161247', SITE_CONTENT_MYSQL_ENABLED: 'false', restart_time: 46, env: { MYSQL_HOST: '127.0.0.1', MYSQL_PASSWORD: 'test-only', SITE_CONTENT_MYSQL_ENABLED: 'false' } } };
  const green = greenEnvironment(blue, process.cwd(), false);
  assert.equal(green.MYSQL_PASSWORD, 'test-only');
  assert.equal(green.restart_time, undefined);
  assert.equal(green.SITE_CONTENT_WRITES_PAUSED, 'true');
  assert.equal(green.MYSQL_DATABASE, 'gamehouse_dashboard');
  assert.equal(greenEnvironment(blue, process.cwd(), true).SITE_CONTENT_MYSQL_ENABLED, 'true');
  assert.equal(greenEnvironment(blue, process.cwd(), true).SITE_CONTENT_WRITES_PAUSED, 'false');
  assert.throws(() => greenEnvironment(blue, path.resolve('other'), false), /BLUE_PROCESS_MISMATCH/);
  blue.pm2_env.SITE_CONTENT_MYSQL_ENABLED = 'true';
  assert.throws(() => greenEnvironment(blue, process.cwd(), false), /BLUE_ENVIRONMENT_MISMATCH/);
});
test('the importer rejects a valid backup whose scope omits another site collection', async t => {
  const parent = await mkdtemp(path.join(tmpdir(), 'gh-site-scope-'));
  t.after(() => rm(parent, { recursive: true, force: true }));
  const directory = path.join(parent, 'snapshot');
  await exportSnapshot({ directory, projectId: 'test-project', readTime: '2026-11-11T13:00:00Z', rootCollections: ['precios'], request: async ({ kind }) => kind === 'collections' ? '{"collectionIds":["precios"]}' : '{}' });
  await assert.rejects(loadSiteContentSnapshot(directory), { code: 'INCOMPLETE_SITE_SCOPE' });
});
test('freezing rules disables only price and discount SDK writes and refuses an unexpected baseline', async () => {
  // A synthetic source with the exact two known match blocks and unrelated rules.
  const source = [{ name: 'firestore.rules', content: `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /precios/{precioId} {
      allow read: if true;
      allow update, create, delete: if isAdmin();
    }
    match /reservas-admin-status/{docId} { allow read, write: if request.auth != null; }
    match /codigos_descuentos/{codigoId} {
      allow read: if true;
      allow write: if isAdmin();
    }
  }
}` }];
  const frozen = frozenRules(source);
  assert.equal(frozen[0].content, source[0].content.replace('allow update, create, delete: if isAdmin();', 'allow update, create, delete: if false;').replace('allow write: if isAdmin();', 'allow write: if false;'));
  assert.throws(() => frozenRules(frozen), /RULES_BASELINE_CHANGED/);
  assert.throws(() => frozenRules([...source, source[0]]), /UNEXPECTED_RULES_SOURCE/);
  assert.equal(rulesTests(true).length, 80);
  const stablePermissions = cases => cases.filter(c => !c.request.path.includes('/precios/') && !c.request.path.includes('/codigos_descuentos/'));
  assert.deepEqual(stablePermissions(rulesTests(true)), stablePermissions(rulesTests(false)));
});

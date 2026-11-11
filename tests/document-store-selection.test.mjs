import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

async function factory(backend, site = 'true') {
  const calls = { native: 0, app: 0, sql: 0 }, context = createContext({ process: { env: { DOCUMENT_STORE_BACKEND: backend, SITE_CONTENT_MYSQL_ENABLED: site, FIREBASE_PROJECT_ID: 'test-only', FIREBASE_CLIENT_EMAIL: 'test@example.invalid', FIREBASE_PRIVATE_KEY: 'test-only' } } });
  const mocks = {
    'firebase-admin/app': { cert: value => value, getApps: () => [], initializeApp: () => { calls.app++; return {}; } },
    'firebase-admin/auth': { getAuth: () => ({}) },
    'firebase-admin/firestore': { getFirestore: () => { calls.native++; return { kind: 'firestore' }; } },
    './dashboard/database.mjs': { getDashboardDatabasePool: () => ({ testOnly: true }) },
    './sqlDocumentStore.mjs': { SqlDocumentStore: class { constructor() { calls.sql++; this.kind = 'mysql'; } } },
    './applicationDataBridge.mjs': { ApplicationDataBridge: class { constructor() { this.kind = 'bridge'; } } },
  };
  const loaded = new SourceTextModule(await readFile(new URL('../app/lib/firebaseAdmin.js', import.meta.url), 'utf8'), { context });
  await loaded.link(async name => { assert.ok(mocks[name]); const values = mocks[name], dependency = new SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context }); await dependency.link(() => {}); await dependency.evaluate(); return dependency; });
  await loaded.evaluate(); return { get: loaded.namespace.getAdminDb, calls };
}
test('direct SQL creates no Firestore database client or Firebase app and reuses the SQL store', async () => {
  const target = await factory('mysql'); assert.equal(target.get().kind, 'mysql'); assert.equal(target.get(), target.get());
  assert.deepEqual(target.calls, { native: 0, app: 0, sql: 1 });
});
test('default Firestore and bridge remain explicit; invalid or unsafe selections fail before opening either store', async () => {
  const original = await factory(undefined); assert.equal(original.get().kind, 'firestore'); assert.equal(original.calls.native, 1);
  const bridge = await factory('bridge'); assert.equal(bridge.get().kind, 'bridge'); assert.equal(bridge.calls.native, 1);
  for (const [backend, site] of [['unexpected', 'true'], ['mysql', 'false'], ['bridge', 'false']]) { const target = await factory(backend, site); assert.throws(target.get); assert.equal(target.calls.native + target.calls.sql, 0); }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import { isBlockedLocalRequest } from '../scripts/local-sql-network-guard.mjs';

test('local profile blocks Firestore and external writes while allowing provider reads and Firebase Authentication', () => {
  for (const url of ['https://firestore.googleapis.com/v1/projects/test/databases', 'https://firestore.us-east4.googleapis.com/v1/projects/test']) assert.equal(isBlockedLocalRequest(url), true);
  for (const host of ['api.bookeo.com', 'api.mercadopago.com', 'graph.facebook.com']) {
    assert.equal(isBlockedLocalRequest('https://' + host + '/test', { method: 'POST' }), true);
    assert.equal(isBlockedLocalRequest('https://' + host + '/test', { method: 'DELETE' }), true);
    assert.equal(isBlockedLocalRequest('https://' + host + '/test'), false);
  }
  assert.equal(isBlockedLocalRequest(new Request('https://api.bookeo.com/test', { method: 'POST' })), true);
  assert.equal(isBlockedLocalRequest('https://identitytoolkit.googleapis.com/v1/accounts:lookup', { method: 'POST' }), false);
  assert.equal(isBlockedLocalRequest('http://127.0.0.1:3000/api/prices'), false);
});
async function status(environment) {
  let reads = 0;
  const context = createContext({ process: { env: environment }, Response });
  const loaded = new SourceTextModule(await readFile(new URL('../app/api/local-sql-status/route.js', import.meta.url), 'utf8'), { context });
  const mocks = { '@/app/lib/firebaseAdmin': { getAdminDb: () => ({ kind: 'mysql', collection: () => ({ limit: () => ({ get: async () => { reads++; } }) }) }) }, '@/app/lib/dashboard/database.mjs': { getDashboardDatabasePool: () => ({ query: async () => [[{ authority_ready: 1 }]] }) } };
  await loaded.link(async name => { const values = mocks[name]; assert.ok(values); const dependency = new SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context }); await dependency.link(() => {}); await dependency.evaluate(); return dependency; });
  await loaded.evaluate(); const response = await loaded.namespace.GET(); return { response, reads };
}
test('local SQL status cannot read data or reveal configuration in a hosting environment', async () => {
  for (const env of [{}, { LOCAL_SQL_MODE: 'true', MYSQL_HOST: '127.0.0.1', MYSQL_DATABASE: 'gamehouse_dashboard' }]) {
    const result = await status(env); assert.equal(result.response.status, 404); assert.equal(result.reads, 0);
  }
  const result = await status({ LOCAL_SQL_MODE: 'true', MYSQL_HOST: '127.0.0.1', MYSQL_DATABASE: 'gamehouse_local_sql', FIRESTORE_EMULATOR_HOST: '127.0.0.1:1' });
  assert.equal(result.response.status, 200); assert.equal(result.reads, 1); const data = await result.response.json(); assert.equal(data.backend, 'mysql'); assert.equal(data.firestoreProductionBlocked, true);
});

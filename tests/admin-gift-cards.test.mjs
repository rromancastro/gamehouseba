import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

async function api(email, { revoked = false, storageFailure = false } = {}) {
  let deletes = 0;
  const context = createContext({ Response, TextEncoder, console: { error() {} } });
  const loaded = new SourceTextModule(await readFile(new URL('../app/api/admin/gift-cards/route.js', import.meta.url), 'utf8'), { context });
  const mocks = { getAdminAuth: () => ({ verifyIdToken: async (_token, checkRevoked) => { assert.equal(checkRevoked, true); if (revoked) throw Object.assign(Error('test'), { code: 'auth/id-token-revoked' }); return { email }; } }),
    getAdminDb: () => ({ collection: name => { assert.equal(name, 'gift-cards'); return { orderBy: () => ({ get: async () => ({ docs: [] }) }), doc: id => ({ delete: async () => { assert.equal(id, 'test-id'); deletes++; if (storageFailure) throw Error('private data'); } }) }; } }) };
  await loaded.link(async name => { assert.equal(name, '@/app/lib/firebaseAdmin'); const dependency = new SyntheticModule(Object.keys(mocks), function () { for (const [key, value] of Object.entries(mocks)) this.setExport(key, value); }, { context }); await dependency.link(() => {}); await dependency.evaluate(); return dependency; });
  await loaded.evaluate();
  return { get: () => loaded.namespace.GET(new Request('http://local/api/admin/gift-cards', { headers: { Authorization: 'Bearer test' } })),
    remove: (id = 'test-id') => loaded.namespace.DELETE(new Request('http://local/api/admin/gift-cards', { method: 'DELETE', headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })), deletes: () => deletes };
}
test('gift card API preserves the union of previous reads and exact client delete permissions', async () => {
  for (const [email, read, remove] of [['gamehouse@gmail.com', 200, 200], ['person@staff.example', 200, 200], ['person@STAFF.example', 200, 403], ['flucero.gamehouse@gmail.com', 200, 403], ['person@admin.example', 200, 403], ['ordinary@example.com', 403, 403]]) {
    const target = await api(email); assert.equal((await target.get()).status, read); assert.equal((await target.remove()).status, remove); assert.equal(target.deletes(), remove === 200 ? 1 : 0);
  }
});
test('revoked sessions and invalid IDs cannot delete; failures keep private details out of the response', async () => {
  const revoked = await api('gamehouse@gmail.com', { revoked: true }); assert.equal((await revoked.remove()).status, 401); assert.equal(revoked.deletes(), 0);
  const target = await api('gamehouse@gmail.com'); for (const id of ['', '..', 'nested/id', 3]) assert.equal((await target.remove(id)).status, 400); assert.equal(target.deletes(), 0);
  const failed = await api('gamehouse@gmail.com', { storageFailure: true }), response = await failed.remove(); assert.equal(response.status, 503); assert.doesNotMatch(await response.text(), /private data/);
});

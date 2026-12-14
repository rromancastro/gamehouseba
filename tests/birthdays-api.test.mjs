import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext, SourceTextModule, SyntheticModule} from 'node:vm';
import {hasAdminPermission} from '../app/lib/adminPermissions.mjs';
import {birthdayDefaults, validateBirthdayConfig} from '../app/lib/birthdayModel.mjs';

async function route({email = 'gamehouse@admin.com', paused = false, conflict = false} = {}) {
  const calls = [];
  const context = createContext({Response, Request, process, console});
  const mocks = {
    'next/cache': {revalidateTag: (...args) => calls.push(['invalidate', ...args])},
    '@/app/lib/firebaseAdmin': {getAdminAuth: () => ({verifyIdToken: async token => { if (token !== 'valid') throw Error(); return {uid: 'verified-user', email}; }})},
    '@/app/lib/adminPermissions.mjs': {hasAdminPermission},
    '@/app/lib/siteContentModel.mjs': {isSiteContentWritePaused: () => paused},
    '@/app/lib/birthdayModel.mjs': {validateBirthdayConfig},
    '@/app/lib/birthdayServer': {
      BIRTHDAY_TAG: 'birthday-page', readBirthdays: async () => { calls.push(['read']); return {config: birthdayDefaults(), version: 0}; },
      birthdayHistory: async () => [],
      saveBirthdays: async (config, version, actor) => { if (conflict) throw Object.assign(Error('Reload required'), {code: 'BIRTHDAY_CONFLICT'}); calls.push(['write', config, version, actor]); return {config, version: version + 1}; },
    },
  };
  const target = new SourceTextModule(await readFile(new URL('../app/api/admin/birthdays/route.js', import.meta.url), 'utf8'), {context});
  await target.link(async name => {
    assert.ok(mocks[name]); const values = mocks[name];
    const dependency = new SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, {context});
    await dependency.link(() => {}); await dependency.evaluate(); return dependency;
  });
  await target.evaluate(); return {api: target.namespace, calls};
}
const request = (token, body) => new Request('http://localhost/api/admin/birthdays', {method: body ? 'PUT' : 'GET', headers: token ? {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'} : {}, ...(body ? {body: JSON.stringify(body)} : {})});
test('API rejects absent, revoked and unauthorized sessions before reading or writing', async () => {
  for (const [token, email, status] of [[null, undefined, 401], ['revoked', undefined, 401], ['valid', 'luksariel.lr@gmail.com', 403], ['valid', 'stranger@example.com', 403]]) {
    const {api, calls} = await route({email});
    assert.equal((await api.GET(request(token))).status, status);
    assert.equal((await api.PUT(request(token, {config: birthdayDefaults(), version: 0}))).status, status);
    assert.deepEqual(calls, []);
  }
});
test('API validates all updates and respects the site maintenance pause', async () => {
  for (const body of [{config: {}, version: 0}, {config: birthdayDefaults(), version: -1}, {config: birthdayDefaults(), version: '0'}]) {
    const {api, calls} = await route(); assert.equal((await api.PUT(request('valid', body))).status, 400); assert.deepEqual(calls, []);
  }
  const {api, calls} = await route({paused: true});
  assert.equal((await api.PUT(request('valid', {config: birthdayDefaults(), version: 0}))).status, 503); assert.deepEqual(calls, []);
});
test('successful writes use the verified actor and invalidate prices only after persistence; conflicts return 409', async () => {
  const {api, calls} = await route();
  const response = await api.PUT(request('valid', {config: birthdayDefaults(), version: 3, actor: {email: 'forged@example.com'}}));
  assert.equal(response.status, 200); assert.equal((await response.json()).version, 4);
  assert.equal(calls[0][0], 'write'); assert.equal(calls[0][3].email, 'gamehouse@admin.com'); assert.equal(calls[0][3].uid, 'verified-user');
  assert.equal(calls[1][0], 'invalidate'); assert.equal(calls[1][1], 'birthday-page');
  const target = await route({conflict: true});
  assert.equal((await target.api.PUT(request('valid', {config: birthdayDefaults(), version: 0}))).status, 409);
  assert.deepEqual(target.calls, []);
});

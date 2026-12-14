import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext, SourceTextModule, SyntheticModule} from 'node:vm';
import {birthdayDefaults} from '../app/lib/birthdayModel.mjs';

async function renderer(read) {
  const context = createContext({setTimeout: callback => setTimeout(callback, 5), clearTimeout});
  const mocks = {
    'server-only': {}, 'next/cache': {unstable_cache: fn => fn},
    './firebaseAdmin': {getAdminDb: () => { throw Error('Unexpected Firestore access'); }},
    './dashboard/database.mjs': {getDashboardDatabasePool: () => ({})},
    './siteContentServer': {getSiteContentContext: async () => ({backend: 'mysql', revision: '1'})},
    './siteContentModel.mjs': {getSiteContentBackend: () => 'mysql'},
    './birthdayModel.mjs': {birthdayDefaults},
    './birthdayRepository.mjs': {BIRTHDAY_SETTINGS_ID: 'birthday-page', birthdayState: () => {}, readSqlBirthdays: read, listSqlBirthdayHistory: () => {}, saveSqlBirthdays: () => {}, saveFirestoreBirthdays: () => {}},
  };
  const target = new SourceTextModule(await readFile(new URL('../app/lib/birthdayServer.js', import.meta.url), 'utf8'), {context});
  await target.link(async name => {
    assert.ok(mocks[name], name); const values = mocks[name];
    const dependency = new SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, {context});
    await dependency.link(() => {}); await dependency.evaluate(); return dependency;
  });
  await target.evaluate(); return target.namespace.birthdaysForRender;
}
test('stored prices are rendered, while SQL failures and timeouts never publish provisional prices', async () => {
  const stored = birthdayDefaults(); stored.prices.play = 23000;
  const healthy = await renderer(async () => ({config: stored, version: 1}));
  assert.equal((await healthy()).prices.play, 23000);
  const unavailable = await renderer(async () => { throw Error('SQL unavailable'); });
  assert.equal((await unavailable()).prices, null);
  const timeout = await renderer(() => new Promise(() => {}));
  assert.equal((await timeout()).prices, null);
});

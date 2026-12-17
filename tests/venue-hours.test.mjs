import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext, SourceTextModule, SyntheticModule} from 'node:vm';
import * as model from '../app/lib/venueHoursModel.mjs';
import {adminPermissions, PEOPLE} from '../app/lib/adminPermissions.mjs';
import {getVenueHours, getVenueOpeningHours, getHoursFaqAnswer} from '../app/lib/venueDetails.js';
import {readSqlVenueHours, writeSqlVenueHours} from '../app/lib/siteContentRepository.mjs';

const config = () => structuredClone(model.DEFAULT_VENUE_HOURS);
const plain = value => JSON.parse(JSON.stringify(value));
async function load(file, mocks) {
  const context = createContext({Response, Request, console});
  const target = new SourceTextModule(await readFile(new URL(file, import.meta.url), 'utf8'), {context});
  await target.link(async name => {
    assert.ok(mocks[name], `Unexpected import: ${name}`);
    const values = mocks[name];
    const dependency = new SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, {context});
    await dependency.link(() => {});
    await dependency.evaluate();
    return dependency;
  });
  await target.evaluate();
  return target.namespace;
}

test('all authenticated panel users can manage hours while other users are denied', () => {
  for (const person of PEOPLE) {
    assert.equal(model.canManageVenueHours({uid: 'uid', email: person.email}), true);
    assert.equal(adminPermissions(person.email).includes('horarios'), true);
  }
  for (const email of ['other@admin.com', 'one@dev.com', 'one@staff.com', 'gamehouse@gmail.com']) {
    assert.equal(model.canManageVenueHours({uid: 'uid', email}), true);
    assert.equal(adminPermissions(email).includes('horarios'), true);
  }
  for (const email of ['outside@example.com', '', undefined]) {
    assert.equal(model.canManageVenueHours({uid: 'uid', email}), false);
    assert.equal(adminPermissions(email).includes('horarios'), false);
  }
  for (const uid of [undefined, '', 123]) assert.equal(model.canManageVenueHours({uid, email: 'gamehouse@admin.com'}), false);
});

test('both venues and all four day groups require valid ordered times', () => {
  assert.deepEqual(model.validateVenueHours(config()), config());
  for (const value of [null, {}, {...config(), extra: []}, {recoleta: config().recoleta}]) assert.throws(() => model.validateVenueHours(value));
  for (const row of [['25:00', '26:00'], ['9:00', '22:00'], ['', '22:00'], ['22:00', '20:00'], ['22:00', '22:00'], ['12:00'], [1200, '22:00']]) {
    const invalid = config(); invalid.palermo[2] = row;
    assert.throws(() => model.validateVenueHours(invalid));
  }
  const missingDay = config(); missingDay.recoleta.pop();
  assert.throws(() => model.validateVenueHours(missingDay));
});

test('updated hours supply both languages, venue displays and Google specifications', async () => {
  const hours = config(); hours.recoleta[0] = ['12:10', '21:20']; hours.palermo[3] = ['13:30', '20:40'];
  assert.equal(getVenueHours('recoleta', 'es', hours)[0], 'Lunes a jueves: 12:10–21:20');
  assert.equal(getVenueHours('palermo', 'en', hours)[3], 'Sunday: 13:30–20:40');
  const schema = getVenueOpeningHours('recoleta', hours)[0];
  assert.equal(schema.opens, '12:10'); assert.equal(schema.closes, '21:20');
  assert.deepEqual(schema.dayOfWeek, ['Monday', 'Tuesday', 'Wednesday', 'Thursday']);
  for (const locale of ['es', 'en']) {
    const groups = JSON.parse(await readFile(new URL(`../app/lib/siteFaq.${locale}.json`, import.meta.url)));
    const answer = groups.flatMap(group => group.items).find(item => item.id === 'hours').answer;
    const text = getHoursFaqAnswer(answer, locale, hours);
    assert.ok(text.includes('12:10–21:20')); assert.ok(text.includes('13:30–20:40'));
    assert.ok(!text.includes('16:15')); assert.equal(text.split(locale === 'es' ? 'Los turnos libres' : 'See available times').length, 2);
  }
});

test('admin API rejects missing or unauthorized tokens and invalid schedules before writing; successful save invalidates public cache', async () => {
  const writes = [], invalidations = [];
  let paused = false;
  const api = await load('../app/api/admin/venue-hours/route.js', {
    'next/cache': {revalidateTag: (...args) => invalidations.push(plain(args))},
    '@/app/lib/firebaseAdmin': {getAdminAuth: () => ({verifyIdToken: async (token, revoked) => {
      assert.equal(revoked, true);
      if (token === 'invalid') throw Error();
      return {uid: 'uid', email: token};
    }})},
    '@/app/lib/venueHoursModel.mjs': model,
    '@/app/lib/siteContentModel.mjs': {isSiteContentWritePaused: () => paused},
    '@/app/lib/venueHoursServer': {readSiteVenueHours: async () => config(), saveSiteVenueHours: async hours => writes.push(plain(hours))},
    '@/app/lib/publicVenueHours': {VENUE_HOURS_TAG: 'venue-hours'},
  });
  const request = (email, body = config(), method = 'PUT') => new Request('http://local/api/admin/venue-hours', {
    method, headers: email ? {Authorization: `Bearer ${email}`, 'Content-Type': 'application/json'} : {},
    ...(method === 'PUT' ? {body: JSON.stringify(body)} : {}),
  });
  for (const method of ['GET', 'PUT']) {
    assert.equal((await api[method](request(null, config(), method))).status, 401);
    assert.equal((await api[method](request('invalid', config(), method))).status, 401);
    assert.equal((await api[method](request('outside@example.com', config(), method))).status, 403);
  }
  assert.equal((await api.PUT(request('gamehouse@admin.com', {}))).status, 400);
  paused = true;
  assert.equal((await api.PUT(request('gamehouse@admin.com'))).status, 503);
  paused = false;
  assert.equal(writes.length, 0);
  const hours = config(); hours.palermo[1] = ['12:00', '21:00'];
  const response = await api.PUT(request('gamehouse@admin.com', hours));
  assert.equal(response.status, 200); assert.deepEqual(await response.json(), {hours});
  assert.deepEqual(writes, [hours]); assert.deepEqual(invalidations, [['venue-hours', {expire: 0}]]);
  for (const person of PEOPLE) {
    assert.equal((await api.GET(request(person.email, null, 'GET'))).status, 200);
    assert.equal((await api.PUT(request(person.email, hours))).status, 200);
  }
});

test('SQL hours persist in existing settings table and increment shared revision transactionally', async () => {
  const calls = [];
  const stored = {hours: config()};
  const connection = {
    beginTransaction: async () => calls.push('begin'), commit: async () => calls.push('commit'),
    rollback: async () => calls.push('rollback'), release: () => calls.push('release'),
    execute: async (sql, params) => {
      calls.push([sql, params]);
      if (sql.includes('FOR UPDATE')) return [[{imported_at_utc: '2026-01-01'}]];
      return [{}];
    },
  };
  await writeSqlVenueHours({getConnection: async () => connection}, stored);
  assert.ok(calls.some(call => Array.isArray(call) && call[0].includes('revision=revision+1')));
  assert.ok(calls.some(call => Array.isArray(call) && call[1]?.[0] === 'venue-hours' && JSON.parse(call[1][1]).hours));
  assert.deepEqual(calls.slice(-2), ['commit', 'release']);
  assert.deepEqual(await readSqlVenueHours({execute: async () => [[{config: JSON.stringify(stored)}]]}), stored);
});

test('selected storage supplies defaults only for missing settings and never hides storage failures', async () => {
  let stored = null, fail = false;
  const server = await load('../app/lib/venueHoursServer.js', {
    'server-only': {}, '@/app/lib/firebaseAdmin': {getAdminDb: () => { throw Error('Firestore should not be used'); }},
    'firebase-admin/firestore': {FieldValue: {}},
    './dashboard/database.mjs': {getDashboardDatabasePool: () => ({})},
    './siteContentModel.mjs': {getSiteContentBackend: () => 'mysql'},
    './siteContentRepository.mjs': {
      readSqlVenueHours: async () => {if (fail) throw Error('SQL unavailable'); return stored;},
      writeSqlVenueHours: async (_pool, value) => {stored = plain(value);},
    },
    './venueHoursModel.mjs': model,
  });
  assert.deepEqual(plain(await server.readSiteVenueHours()), config());
  const updated = config(); updated.recoleta[2] = ['09:00', '20:00'];
  await server.saveSiteVenueHours(updated);
  assert.deepEqual(plain(await server.readSiteVenueHours()), updated);
  fail = true; await assert.rejects(server.readSiteVenueHours(), /SQL unavailable/);
});

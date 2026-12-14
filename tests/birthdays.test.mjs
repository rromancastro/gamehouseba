import {test} from 'node:test';
import assert from 'node:assert/strict';
import {birthdayDefaults, validateBirthdayConfig, birthdayChanges, birthdayWhatsApp, trackBirthdayWhatsApp} from '../app/lib/birthdayModel.mjs';
import {saveSqlBirthdays, saveFirestoreBirthdays} from '../app/lib/birthdayRepository.mjs';
import {adminPermissions, EMPLOYEES, PARTNERS} from '../app/lib/adminPermissions.mjs';

test('only the four agreed administrators gain birthday access', () => {
  for (const person of [...EMPLOYEES, ...PARTNERS]) {
    assert.equal(adminPermissions(person.email).includes('cumpleanios'), ['macarena', 'daniela', 'ivan', 'flor'].includes(person.id));
    assert.ok(adminPermissions(person.email).includes('expenses'));
  }
  for (const email of ['someone@example.com', 'tech@dev.local', '']) assert.equal(adminPermissions(email).includes('cumpleanios'), false);
  assert.equal(adminPermissions('custom@example.com', 'custom@example.com').includes('cumpleanios'), true);
});
test('configuration rejects invalid prices, reviews, dates and unsafe links', () => {
  assert.deepEqual(validateBirthdayConfig(birthdayDefaults()), birthdayDefaults());
  for (const amount of [0, -1, '19000', NaN, Infinity, 4.2, 10000001]) {
    const config = birthdayDefaults(); config.prices.play = amount; assert.throws(() => validateBirthdayConfig(config));
  }
  for (const mutate of [
    c => { c.featured = 'unknown'; }, c => { c.reviews = []; },
    c => { c.reviews = Array.from({length: 13}, (_, i) => ({...c.reviews[0], id: 'r' + i})); },
    c => { c.reviews[0].url = 'javascript:alert(1)'; }, c => { c.reviews[0].url = 'https://google.com.evil.example/'; },
    c => { c.reviews[0].stars = 6; }, c => { c.reviews[0].date = '2026-02-30'; }, c => { c.reviews[1].id = c.reviews[0].id; },
  ]) { const config = birthdayDefaults(); mutate(config); assert.throws(() => validateBirthdayConfig(config)); }
});
test('manual Google summary defaults support existing configurations and are audited', () => {
  const existing = birthdayDefaults(); delete existing.googleSummary;
  const normalized = validateBirthdayConfig(existing);
  assert.deepEqual(normalized.googleSummary, {rating: 4.8, count: 3516});
  assert.deepEqual(normalized.prices, existing.prices); assert.deepEqual(normalized.reviews, existing.reviews);
  assert.equal(existing.googleSummary, undefined);
  const after = structuredClone(normalized); after.googleSummary = {rating: 4.9, count: 4000};
  assert.deepEqual(birthdayChanges(normalized, after), [
    {field: 'googleSummary.rating', before: 4.8, after: 4.9},
    {field: 'googleSummary.count', before: 3516, after: 4000},
  ]);
  for (const summary of [null, {rating: 6, count: 3516}, {rating: 4.88, count: 3516}, {rating: 4.8, count: -1}, {rating: 4.8, count: 3.5}, {rating: '4.8', count: 3516}, {rating: 4.8, count: '3516'}]) {
    assert.throws(() => validateBirthdayConfig({...normalized, googleSummary: summary}));
  }
});
test('WhatsApp message includes the selected pack, date and count; analytics omits visitor details', () => {
  const url = new URL(birthdayWhatsApp({pack: 'smart', date: '2026-12-20', children: '15'}));
  assert.equal(url.pathname, '/5491153258977');
  const message = url.searchParams.get('text');
  assert.match(message, /Cumple Smart/); assert.match(message, /20\/12/); assert.match(message, /Somos 15 chicos/);
  const target = {}; trackBirthdayWhatsApp('smart', 'birthday_form', target);
  assert.deepEqual(target.dataLayer, [{event: 'birthday_whatsapp_click', birthday_pack: 'smart', source: 'birthday_form'}]);
});
test('audit identifies exact prices, highlight and review changes', () => {
  const before = birthdayDefaults(), after = birthdayDefaults();
  after.prices.full = 40000; after.featured = 'smart'; after.reviews[0].text = 'Updated review';
  assert.deepEqual(birthdayChanges(before, after).map(item => item.field), ['prices.full', 'featured', 'reviews']);
  assert.deepEqual(birthdayChanges(before, before), []);
});
test('SQL saves config and audit atomically, rejects conflicts and skips no-op writes', async () => {
  const calls = []; const before = {config: birthdayDefaults(), version: 2};
  const connection = {
    beginTransaction: async () => calls.push('begin'), commit: async () => calls.push('commit'), rollback: async () => calls.push('rollback'), release: () => calls.push('release'),
    execute: async (sql, values) => {
      calls.push({sql, values});
      if (sql.startsWith('SELECT imported')) return [[{imported_at_utc: '2026-12-01'}]];
      if (sql.startsWith('SELECT config')) return [[{config: JSON.stringify(before)}]];
      return [{}];
    },
  };
  const pool = {getConnection: async () => connection}, config = birthdayDefaults(); config.prices.full = 45000;
  const actor = {uid: 'admin', email: 'admin@example.com'};
  assert.equal((await saveSqlBirthdays(pool, config, 2, actor)).version, 3);
  const writes = calls.filter(call => call.sql?.startsWith('INSERT'));
  assert.equal(writes.length, 2); const audit = JSON.parse(writes[1].values[1]);
  assert.deepEqual(audit.actor, actor); assert.deepEqual(audit.changes, [{field: 'prices.full', before: 56000, after: 45000}]);
  assert.ok(calls.includes('commit')); calls.length = 0;
  await assert.rejects(saveSqlBirthdays(pool, config, 1, actor), {code: 'BIRTHDAY_CONFLICT'});
  assert.ok(calls.includes('rollback')); assert.equal(calls.some(call => call.sql?.startsWith('INSERT')), false);
  calls.length = 0; await saveSqlBirthdays(pool, before.config, 2, actor);
  assert.equal(calls.some(call => call.sql?.startsWith('INSERT')), false);
});
test('Firestore saves audited config and rejects conflicting edits before writing', async () => {
  const writes = [], state = {config: birthdayDefaults(), version: 0};
  const db = {collection: () => ({doc: id => ({id})}), runTransaction: fn => fn({
    get: async () => ({exists: true, data: () => state}),
    set: (ref, data) => writes.push({kind: 'set', ref, data}), create: (ref, data) => writes.push({kind: 'create', ref, data}),
  })};
  const next = birthdayDefaults(); next.featured = 'smart';
  assert.equal((await saveFirestoreBirthdays(db, next, 0, {uid: 'u', email: 'test@example.com'})).version, 1);
  assert.deepEqual(writes.map(write => write.kind), ['set', 'create']);
  assert.equal(writes[1].data.changes[0].field, 'featured'); writes.length = 0;
  await assert.rejects(saveFirestoreBirthdays(db, next, 8, {}), {code: 'BIRTHDAY_CONFLICT'}); assert.equal(writes.length, 0);
});

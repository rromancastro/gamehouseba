import { test } from 'node:test';
import assert from 'node:assert/strict';
import { losslessJson, fieldsJson, fieldsEqual, compareVersion, version, mergeFields, parseJournalDocument, validMirrorPath } from '../scripts/booking-mirror-model.mjs';
import { requireTestDatabase, importBookingMirror, applyBookingJournal } from '../scripts/booking-mirror-sql.mjs';
import { BOOKING_JOURNAL_FORMAT } from '../app/lib/bookingChangeJournal.mjs';

const string = value => ({ stringValue: value }), map = fields => ({ mapValue: { fields } });
function document() {
  const id = '00000000-0000-4000-8000-000000000001';
  return { name: `projects/demo-test/databases/(default)/documents/booking-change-journal/${id}`, createTime: '2026-11-11T12:00:00.123456789Z', updateTime: '2026-11-11T12:00:00.123456789Z', fields: {
    format: string(BOOKING_JOURNAL_FORMAT), operationId: string(id), origin: string('test'), pending: { booleanValue: true }, recordedAt: { timestampValue: '2026-11-11T12:00:00.123Z' }, mutationCount: { integerValue: '1' },
    mutations: map({ m0000: map({ kind: string('set'), path: string('reservas-admin-status/123'), merge: { booleanValue: true }, data: map({ estado: string('confirmado') }) }) }),
  } };
}
test('typed JSON round trips signed zero, int64, special doubles, bytes, references and nanoseconds', () => {
  const fields = { zero: { doubleValue: -0 }, integer: { integerValue: '9223372036854775807' }, nan: { doubleValue: 'NaN' }, bytes: { bytesValue: 'AAH/' }, reference: { referenceValue: 'projects/other/databases/(default)/documents/a/b' }, timestamp: { timestampValue: '2026-01-01T00:00:00.123456789Z' }, geo: { geoPointValue: { latitude: -0, longitude: 1 } } };
  const restored = JSON.parse(fieldsJson(fields));
  assert.ok(Object.is(restored.zero.doubleValue, -0)); assert.ok(Object.is(restored.geo.geoPointValue.latitude, -0));
  assert.equal(restored.integer.integerValue, '9223372036854775807'); assert.ok(fieldsEqual(restored, fields));
  assert.ok(!fieldsEqual({ n: { integerValue: '1' } }, { n: { doubleValue: 1 } }));
  assert.throws(() => fieldsJson({ invalid: { unknownValue: true } }));
  assert.throws(() => losslessJson([undefined]));
});
test('merge matches map recursion, explicit empty maps, scalar replacement, arrays and literal dotted names', () => {
  const before = { nested: map({ a: string('keep'), b: string('old') }), empty: map({ a: string('remove') }), scalar: string('old'), array: { arrayValue: { values: [string('old')] } }, 'a.b': string('old') };
  const patch = { nested: map({ b: string('new') }), empty: { mapValue: {} }, scalar: map({ x: string('new') }), array: { arrayValue: { values: [] } }, 'a.b': string('literal') };
  const after = mergeFields(before, patch);
  assert.deepEqual(after.nested, map({ a: string('keep'), b: string('new') }));
  assert.deepEqual(after.empty, { mapValue: {} }); assert.deepEqual(after.array, patch.array);
  assert.deepEqual(after.scalar, patch.scalar); assert.equal(after['a.b'].stringValue, 'literal'); assert.equal(after.a, undefined);
  assert.equal(before.nested.mapValue.fields.b.stringValue, 'old');
  const dangerous = JSON.parse('{"__proto__":{"stringValue":"literal"}}');
  assert.ok(Object.hasOwn(mergeFields({}, dangerous), '__proto__')); assert.equal({}.polluted, undefined);
});
test('source versions retain submillisecond order and reject invalid dates', () => {
  assert.equal(compareVersion('2026-11-11T12:00:00.123456788Z', '2026-11-11T12:00:00.123456789Z'), -1);
  assert.equal(compareVersion('2026-11-11T12:00:00.123Z', '2026-11-11T12:00:00.123000000Z'), 0);
  assert.equal(version('1969-12-31T23:59:59.999999999Z').seconds, '-1');
  for (const stamp of ['2026-02-31T00:00:00Z', 'invalid', '2026-11-11T12:00:00.1234567891Z']) assert.throws(() => version(stamp));
});
test('journal identity uses immutable createTime and payload, ignoring acknowledgement updates', () => {
  const original = document(), before = parseJournalDocument(original, 'demo-test');
  const acknowledged = JSON.parse(losslessJson(original)); acknowledged.fields.pending.booleanValue = false; acknowledged.updateTime = '2026-11-12T12:00:00Z';
  const after = parseJournalDocument(acknowledged, 'demo-test'); assert.ok(before.hash.equals(after.hash));
  assert.equal(before.sourceVersion, original.createTime); assert.notEqual(before.sourceVersion, original.fields.recordedAt.timestampValue);
  acknowledged.fields.mutations.mapValue.fields.m0000.mapValue.fields.data.mapValue.fields.estado = string('cancelado');
  assert.ok(!before.hash.equals(parseJournalDocument(acknowledged, 'demo-test').hash));
});
test('invalid source project, missing ordinal, unsupported paths and malformed mutation counts fail closed', () => {
  assert.throws(() => parseJournalDocument(document(), 'other'));
  for (const mutate of [
    d => { d.fields.mutationCount.integerValue = '1.0'; },
    d => { d.fields.mutationCount.integerValue = '451'; },
    d => { d.fields.mutations.mapValue.fields.m0001 = d.fields.mutations.mapValue.fields.m0000; delete d.fields.mutations.mapValue.fields.m0000; },
    d => { d.fields.mutations.mapValue.fields.m0000.mapValue.fields.path = string('gift-cards/123'); },
    d => { d.fields.mutations.mapValue.fields.m0000.mapValue.fields.extra = string('injected'); },
  ]) { const row = document(); mutate(row); assert.throws(() => parseJournalDocument(row, 'demo-test')); }
  assert.equal(validMirrorPath('whatsapp-chats/missing/messages/historic'), true);
  assert.equal(validMirrorPath('reservas-admin-status/Case '), true);
  assert.equal(validMirrorPath('reservas-admin-status/../other/x'), false);
});
test('production database is rejected before transactions, DDL or data writes', async () => {
  const db = { query: async sql => { assert.equal(sql, 'SELECT DATABASE() AS database_name'); return [[{ database_name: 'gamehouse_dashboard' }]]; }, beginTransaction: () => { throw Error('must not begin'); } };
  await assert.rejects(requireTestDatabase(db), /BOOKING_TEST_DATABASE_REQUIRED/);
  await assert.rejects(importBookingMirror(db, {}), /BOOKING_TEST_DATABASE_REQUIRED/);
  await assert.rejects(applyBookingJournal(db, []), /BOOKING_TEST_DATABASE_REQUIRED/);
});

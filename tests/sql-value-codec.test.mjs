import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FieldValue, Timestamp, GeoPoint } from 'firebase-admin/firestore';
import { encodeFields, encodeValue, decodeFields, scalarKey, stableJson } from '../app/lib/sqlValueCodec.mjs';
import { SqlDocumentStore } from '../app/lib/sqlDocumentStore.mjs';
import { compileQuery } from '../app/lib/sqlDocumentQuery.mjs';

test('SQL value codec retains native types, signed zero, bytes and exact large integers', () => {
  const now = new Timestamp(100, 123456789);
  const fields = encodeFields({ text: 'ñ 😀', integer: 9223372036854775807n, zero: -0, nan: NaN, date: new Timestamp(100, 123456789), stamp: FieldValue.serverTimestamp(), bytes: Buffer.from([0, 255]), point: new GeoPoint(-0, 1) }, { now });
  const data = decodeFields(JSON.parse(stableJson(fields)), () => {});
  assert.equal(data.integer, 9223372036854775807n); assert.ok(Object.is(data.zero, -0)); assert.ok(Number.isNaN(data.nan));
  assert.equal(data.date.nanoseconds, 123456000); assert.equal(data.stamp.nanoseconds, 123000000);
  assert.deepEqual(data.bytes, Buffer.from([0, 255])); assert.ok(Object.is(data.point.latitude, -0));
});
test('numeric index order is exact across doubles, int64, infinities and subnormal numbers', () => {
  const ordered = [NaN, -Infinity, -9223372036854775808n, -100, -1, -Number.MIN_VALUE, 0, Number.MIN_VALUE, 0.1, 0.10000000000000002, 1, 100, 9223372036854775807n, 9223372036854775808, Infinity];
  const sorted = ordered.slice().reverse().sort((a, b) => Buffer.compare(scalarKey(encodeValue(a)), scalarKey(encodeValue(b))));
  assert.deepEqual(sorted, ordered);
  assert.ok(scalarKey({ integerValue: '1' }).equals(scalarKey({ doubleValue: 1 })));
  assert.ok(scalarKey(encodeValue(-0)).equals(scalarKey(encodeValue(0))));
});
test('merge and delete transforms preserve map semantics without altering input', () => {
  const before = encodeFields({ map: { a: 1, b: 2 }, empty: { a: 1 }, remove: true });
  const result = encodeFields({ map: { b: 3 }, empty: {}, remove: FieldValue.delete() }, {}, before, true);
  assert.deepEqual(decodeFields(result, () => {}), { map: { a: 1, b: 3 }, empty: {} });
  assert.deepEqual(decodeFields(before, () => {}), { map: { a: 1, b: 2 }, empty: { a: 1 }, remove: true });
  assert.throws(() => encodeFields({ x: FieldValue.delete() }, {}));
  assert.throws(() => encodeFields({ x: [FieldValue.serverTimestamp()] }, { now: Timestamp.now() }));
  assert.throws(() => encodeFields({ x: [{ nested: FieldValue.serverTimestamp() }] }, { now: Timestamp.now() }));
  assert.throws(() => encodeFields({ x: [[1]] }, {}));
});
test('Bookeo arrays nested through maps round trip while transforms inside arrays stay rejected', () => {
  const input = { result: { data: [{ participants: { numbers: [{ number: 2 }] }, phoneNumbers: [], other: [{ values: [1, 2] }] }] } };
  assert.deepEqual(decodeFields(encodeFields(input, {}), () => {}), input);
  assert.throws(() => encodeFields({ result: [{ values: [{ at: FieldValue.serverTimestamp() }] }] }, { now: Timestamp.now() }), { code: 'TRANSFORM_IN_ARRAY' });
  assert.throws(() => encodeFields(new Map(), {}), { code: 'INVALID_DOCUMENT_DATA' });
});
test('query compilation uses indexed fields, typed parameters and descending cursor tie breaks', () => {
  const store = new SqlDocumentStore({}, { projectId: 'test' });
  const cursor = { exists: true, ref: store.doc('whatsapp-automated-replies/c'), id: 'c', _fields: { receivedAt: encodeValue(200) } };
  const query = store.collection('whatsapp-automated-replies').where('phone', '==', 'private').orderBy('receivedAt', 'desc').startAfter(cursor).limit(31);
  const compiled = compileQuery(query, store._context());
  assert.match(compiled.sql, /JOIN app_data_fields/); assert.match(compiled.sql, /document_id DESC/); assert.match(compiled.sql, /LIMIT 31$/);
  assert.ok(!compiled.sql.includes('private')); assert.ok(compiled.args.some(arg => Buffer.isBuffer(arg) && arg.includes(Buffer.from('private'))));
  assert.throws(() => compileQuery(store.collection('x').limit(-1), {}));
  assert.throws(() => compileQuery(store.collection('x').where('unindexed', '==', 'x'), {}));
});

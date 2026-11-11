import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FieldValue, Timestamp, GeoPoint } from 'firebase-admin/firestore';
import { BOOKING_JOURNAL_COLLECTION, isBookingJournalEnabled, runBookingTransaction, setBookingDocument, deleteBookingDocument, commitBookingMutations } from '../app/lib/bookingChangeJournal.mjs';

function mode(t, value = 'true') {
  const previous = process.env.BOOKING_CHANGE_JOURNAL_ENABLED;
  if (value === undefined) delete process.env.BOOKING_CHANGE_JOURNAL_ENABLED; else process.env.BOOKING_CHANGE_JOURNAL_ENABLED = value;
  t.after(() => { if (previous === undefined) delete process.env.BOOKING_CHANGE_JOURNAL_ENABLED; else process.env.BOOKING_CHANGE_JOURNAL_ENABLED = previous; });
}
function database({ retry = false, failJournal = false, failCommit = false } = {}) {
  const records = new Map(), attempts = [], batchSizes = [];
  const apply = operations => {
    const next = new Map(records);
    for (const { kind, ref, data, options } of operations) {
      if (kind === 'create' && next.has(ref.path)) throw Error('ALREADY_EXISTS');
      if (kind === 'delete') next.delete(ref.path);
      else next.set(ref.path, options?.merge ? { ...next.get(ref.path), ...data } : data);
    }
    records.clear(); for (const [key, value] of next) records.set(key, value);
  };
  const ref = path => ({ path, set: async (data, options) => apply([{ kind: 'set', ref: { path }, data, options }]), delete: async () => apply([{ kind: 'delete', ref: { path } }]) });
  const writer = operations => ({
    writing: false,
    async get(reference) { if (this.writing) throw Error('READ_AFTER_WRITE'); return { exists: records.has(reference.path), data: () => records.get(reference.path) }; },
    set(reference, data, options) { this.writing = true; operations.push({ kind: 'set', ref: reference, data, options }); return this; },
    create(reference, data) { if (failJournal && reference.path.startsWith(BOOKING_JOURNAL_COLLECTION + '/')) throw Error('JOURNAL_UNAVAILABLE'); this.writing = true; operations.push({ kind: 'create', ref: reference, data }); return this; },
    delete(reference) { this.writing = true; operations.push({ kind: 'delete', ref: reference }); return this; },
  });
  const db = { doc: ref, collection: name => ({ doc: id => ref(`${name}/${id}`) }),
    async runTransaction(execute) {
      for (let attempt = 0; attempt < (retry ? 2 : 1); attempt++) {
        const operations = []; attempts.push(operations); const result = await execute(writer(operations));
        if (retry && attempt === 0) continue;
        if (failCommit) throw Error('COMMIT_UNAVAILABLE'); apply(operations); return result;
      }
    },
    batch() { const operations = []; return { ...writer(operations), commit: async () => { batchSizes.push(operations.length); apply(operations); } }; },
  };
  return { db, records, attempts, batchSizes, journals: () => [...records].filter(([key]) => key.startsWith(BOOKING_JOURNAL_COLLECTION + '/')).map(([key, data]) => ({ key, data })) };
}
test('capture is explicit and off by default; disabled helpers keep native writes and batches without journal access', async t => {
  mode(t);
  for (const value of [undefined, '', 'false', 'TRUE', '1']) {
    if (value === undefined) delete process.env.BOOKING_CHANGE_JOURNAL_ENABLED; else process.env.BOOKING_CHANGE_JOURNAL_ENABLED = value;
    assert.equal(isBookingJournalEnabled(), false);
    const { db, records, attempts, batchSizes, journals } = database(), ref = db.doc('reservas-admin-status/123');
    await setBookingDocument(db, ref, { estado: 'confirmado' }, { merge: true });
    assert.equal(records.get(ref.path).estado, 'confirmado'); assert.equal(attempts.length, 0);
    await commitBookingMutations(db, [{ kind: 'delete', ref }]); assert.deepEqual(batchSizes, [1]);
    assert.equal(journals().length, 0);
  }
});
test('one entry accompanies all committed changes in a transaction, preserving create, merge and delete order', async t => {
  mode(t); const fixture = database(), { db, records } = fixture;
  records.set('reservas-admin-status/old', { estado: 'pendiente' });
  const result = await runBookingTransaction(db, async tx => {
    await tx.get(db.doc('reservas-admin-status/old'));
    tx.set(db.doc('reservas-admin-status/old'), { estado: 'confirmado' }, { merge: true })
      .create(db.doc('whatsapp-automated-replies/new'), { status: 'sending' })
      .delete(db.doc('whatsapp-booking-photos/removed'));
    return 'claimed';
  });
  assert.equal(result, 'claimed'); const [{ data: journal }] = fixture.journals();
  assert.equal(journal.pending, true); assert.equal(journal.mutationCount, 3);
  assert.deepEqual(Object.values(journal.mutations).map(m => m.kind), ['set', 'create', 'delete']);
  assert.equal(journal.mutations.m0000.merge, true); assert.equal(journal.mutations.m0001.data.status, 'sending');
});
test('journal failure and commit failure roll back business writes as well', async t => {
  mode(t);
  for (const options of [{ failJournal: true }, { failCommit: true }]) {
    const { db, records, journals } = database(options); records.set('reservas-admin-status/123', { estado: 'pendiente' });
    await assert.rejects(setBookingDocument(db, db.doc('reservas-admin-status/123'), { estado: 'cancelado' }, { merge: true }));
    assert.equal(records.get('reservas-admin-status/123').estado, 'pendiente'); assert.equal(journals().length, 0);
  }
});
test('SDK retries retain one operation id and discard mutations from the failed attempt', async t => {
  mode(t); const fixture = database({ retry: true }); let invocation = 0;
  await runBookingTransaction(fixture.db, tx => { invocation++; tx.set(fixture.db.doc('reservas-admin-status/123'), { attempt: invocation }); });
  assert.equal(fixture.journals().length, 1); assert.equal(fixture.journals()[0].data.mutationCount, 1);
  const entries = fixture.attempts.map(ops => ops.at(-1)); assert.equal(entries[0].ref.path, entries[1].ref.path);
  assert.equal(fixture.journals()[0].data.mutations.m0000.data.attempt, 2);
});
test('a read-only or rejected claim leaves no journal document', async t => {
  mode(t); const { db, journals } = database();
  assert.equal(await runBookingTransaction(db, async tx => { await tx.get(db.doc('reservas-admin-status/123')); return false; }), false);
  assert.equal(journals().length, 0);
});
test('payload capture isolates mutable maps, arrays, dates and bytes, while preserving SDK scalar values', async t => {
  mode(t); const fixture = database(), data = { nested: { value: 'before' }, array: ['before'], date: new Date(123), bytes: Buffer.from([1]), timestamp: new Timestamp(123, 456), point: new GeoPoint(1, 2), updatedAt: FieldValue.serverTimestamp() };
  await runBookingTransaction(fixture.db, tx => {
    tx.set(fixture.db.doc('reservas-admin-status/123'), data);
    data.nested.value = 'after'; data.array[0] = 'after'; data.date.setTime(456); data.bytes[0] = 9;
  });
  const captured = fixture.journals()[0].data.mutations.m0000.data;
  assert.equal(captured.nested.value, 'before'); assert.deepEqual(captured.array, ['before']);
  assert.equal(captured.date.getTime(), 123); assert.equal(captured.bytes[0], 1);
  assert.equal(captured.timestamp.nanoseconds, 456); assert.equal(captured.point.latitude, 1);
  assert.ok(captured.updatedAt.isEqual(FieldValue.serverTimestamp()));
});
test('unsupported scopes, field masks and transforms fail before committing any writes', async t => {
  mode(t);
  for (const invoke of [
    db => setBookingDocument(db, db.doc('gift-cards/123'), { status: 'paid' }),
    db => setBookingDocument(db, db.doc('reservas-admin-status/123'), { estado: 'x' }, { mergeFields: ['estado'] }),
    db => setBookingDocument(db, db.doc('reservas-admin-status/123'), { value: FieldValue.increment(1) }, { merge: true }),
    db => setBookingDocument(db, db.doc('reservas-admin-status/123'), { value: FieldValue.delete() }, { merge: true }),
    db => runBookingTransaction(db, tx => tx.update(db.doc('reservas-admin-status/123'), { estado: 'x' })),
  ]) { const fixture = database(); await assert.rejects(invoke(fixture.db)); assert.equal(fixture.records.size, 0); }
});
test('native read-after-write validation is preserved by the transaction wrapper', async t => {
  mode(t); const { db, records } = database();
  await assert.rejects(runBookingTransaction(db, async tx => { const ref = db.doc('reservas-admin-status/123'); tx.set(ref, { estado: 'x' }); await tx.get(ref); }), /READ_AFTER_WRITE/);
  assert.equal(records.size, 0);
});
test('deletion creates a tombstone and bulk operations split into complete journaled chunks', async t => {
  mode(t); const fixture = database(); fixture.records.set('reservas-admin-status/old', { estado: 'x' });
  await deleteBookingDocument(fixture.db, fixture.db.doc('reservas-admin-status/old'));
  assert.equal(fixture.records.has('reservas-admin-status/old'), false);
  assert.equal(fixture.journals()[0].data.mutations.m0000.kind, 'delete');
  await commitBookingMutations(fixture.db, Array.from({ length: 451 }, (_, i) => ({ kind: 'set', ref: fixture.db.doc(`whatsapp-automated-replies/${i}`), data: { reviewed: true }, options: { merge: true } })));
  assert.deepEqual(fixture.journals().map(j => j.data.mutationCount), [1, 450, 1]);
  assert.equal(fixture.records.get('whatsapp-automated-replies/450').reviewed, true);
});

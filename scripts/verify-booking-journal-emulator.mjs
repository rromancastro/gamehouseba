// This verification never loads .env, service accounts or production projects.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { Firestore, FieldValue, Timestamp, GeoPoint } from 'firebase-admin/firestore';
import { BOOKING_JOURNAL_COLLECTION, runBookingTransaction, setBookingDocument, deleteBookingDocument, commitBookingMutations } from '../app/lib/bookingChangeJournal.mjs';
import { BOOKING_MIRROR_ROOTS, losslessJson } from './booking-mirror-model.mjs';

const projectId = 'demo-gamehouse-journal', endpoint = 'http://127.0.0.1:8087';
const root = `${endpoint}/v1/projects/${projectId}/databases/(default)/documents`;
let db;
try {
  if (process.argv.length !== 2) throw Error('NO_ARGUMENTS_ALLOWED');
  const diagnostics = await fetch(`${endpoint}/emulator/v1/projects/${projectId}:ruleCoverage`, { signal: AbortSignal.timeout(10000) });
  assert.equal(diagnostics.status, 200); await diagnostics.body?.cancel();
  const discovery = await fetch(root + ':listCollectionIds', { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(10000) });
  assert.equal(discovery.status, 200); assert.equal((await discovery.json()).collectionIds?.length || 0, 0, 'requires an empty isolated emulator');
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8087';
  process.env.BOOKING_CHANGE_JOURNAL_ENABLED = 'true';
  // Insecure emulator transport uses its fixed owner marker. Explicit dummy
  // credentials also prevent ADC/environment/metadata credential discovery.
  db = new Firestore({ projectId, useBigInt: true, credentials: {
    client_email: 'emulator@localhost', private_key: 'emulator-only-unused-placeholder',
  } });
  const status = db.doc('reservas-admin-status/123');
  await status.set({ estado: 'pendiente', legacy: {
    integer: 9223372036854775807n, timestamp: new Timestamp(1700, 123456000), bytes: Buffer.from([0, 1, 255]),
    point: new GeoPoint(-34.6, -58.4), reference: db.doc('bookeo-booking-snapshots/original'),
  } });
  const rawGet = async route => {
    const response = await fetch(root + route, { headers: { Authorization: 'Bearer owner' }, signal: AbortSignal.timeout(10000) });
    assert.equal(response.status, 200); return response.json();
  };
  const rawList = async collection => {
    const documents = [], tokens = new Set(); let pageToken;
    do {
      const page = await rawGet('/' + collection + '?pageSize=500' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''));
      documents.push(...(page.documents || [])); pageToken = page.nextPageToken;
      if (pageToken) { assert.ok(!tokens.has(pageToken)); tokens.add(pageToken); }
      assert.ok(documents.length < 2000);
    } while (pageToken);
    return documents;
  };
  const initial = await rawGet('/reservas-admin-status/123');
  const bootstrap = { projectId, databaseId: '(default)', readTime: initial.updateTime, roots: [...BOOKING_MIRROR_ROOTS], documents: [{ path: 'reservas-admin-status/123', fields: initial.fields, createTime: initial.createTime, updateTime: initial.updateTime }] };
  await setBookingDocument(db, status, { estado: 'confirmado', updatedAt: FieldValue.serverTimestamp() }, { merge: true }, 'emulator-status');
  const first = (await db.collection(BOOKING_JOURNAL_COLLECTION).get()).docs[0], source = await status.get();
  assert.equal(source.data().estado, 'confirmado');
  assert.ok(first.data().mutations.m0000.data.updatedAt.isEqual(source.data().updatedAt));
  assert.ok(first.data().recordedAt.isEqual(source.data().updatedAt));
  assert.ok(first.createTime.isEqual(source.updateTime), 'journal creation metadata identifies the same atomic commit');
  const rest = await fetch(root + '/reservas-admin-status/123', { headers: { Authorization: 'Bearer owner' }, signal: AbortSignal.timeout(10000) });
  assert.equal(rest.status, 200); assert.equal((await rest.json()).fields.legacy.mapValue.fields.integer.integerValue, '9223372036854775807');

  // Force a journal create-precondition failure after staging a business write.
  const collisionDb = { runTransaction: (...args) => db.runTransaction(...args), collection: name => name === BOOKING_JOURNAL_COLLECTION ? { doc: () => first.ref } : db.collection(name) };
  await assert.rejects(setBookingDocument(collisionDb, status, { estado: 'cancelado' }, { merge: true }));
  assert.equal((await status.get()).data().estado, 'confirmado');
  assert.equal((await db.collection(BOOKING_JOURNAL_COLLECTION).get()).size, 1);
  const noOp = await runBookingTransaction(db, async tx => { await tx.get(status); return false; }); assert.equal(noOp, false);

  const counter = db.doc('whatsapp-booking-confirmations/concurrent');
  await setBookingDocument(db, counter, { value: 0 });
  await Promise.all(Array.from({ length: 12 }, () => runBookingTransaction(db, async tx => {
    const previous = await tx.get(counter); tx.set(counter, { value: previous.data().value + 1n }, { merge: true });
  }, { origin: 'emulator-concurrency', maxAttempts: 20 })));
  assert.equal((await counter.get()).data().value, 12n);
  const concurrent = (await db.collection(BOOKING_JOURNAL_COLLECTION).where('origin', '==', 'emulator-concurrency').get()).docs;
  assert.equal(concurrent.length, 12);
  concurrent.sort((a, b) => a.createTime.seconds - b.createTime.seconds || a.createTime.nanoseconds - b.createTime.nanoseconds);
  assert.deepEqual(concurrent.map(doc => doc.data().mutations.m0000.data.value), Array.from({ length: 12 }, (_, i) => BigInt(i + 1)));

  await runBookingTransaction(db, tx => {
    tx.set(db.doc('bookeo-booking-snapshots/123'), { phoneOverride: '5491100000000' }, { merge: true });
    tx.set(counter, { correctedPhone: '5491100000000' }, { merge: true });
    tx.create(db.doc('whatsapp-automated-replies/claim'), { status: 'sending' });
  }, { origin: 'emulator-cross-document' });
  await deleteBookingDocument(db, status);
  assert.equal((await status.get()).exists, false);
  await commitBookingMutations(db, Array.from({ length: 451 }, (_, i) => ({
    kind: 'set', ref: db.doc(`whatsapp-automated-replies/batch-${i}`),
    data: { reviewed: true, updatedAt: FieldValue.serverTimestamp() }, options: { merge: true },
  })), 'emulator-bulk');
  const bulk = (await db.collection(BOOKING_JOURNAL_COLLECTION).where('origin', '==', 'emulator-bulk').get()).docs;
  assert.deepEqual(bulk.map(doc => Number(doc.data().mutationCount)).sort((a, b) => a - b), [1, 450]);
  const all = await db.collection(BOOKING_JOURNAL_COLLECTION).get(); assert.equal(all.size, 18);
  for (const doc of all.docs) {
    const data = doc.data(); assert.equal(data.operationId, doc.id); assert.equal(data.pending, true);
    assert.equal(Object.keys(data.mutations).length, Number(data.mutationCount));
  }
  // Processing acknowledgements must never replace the original source version.
  await first.ref.update({ pending: false }); const acknowledged = await first.ref.get();
  assert.ok(acknowledged.createTime.isEqual(first.createTime));
  assert.equal((await db.collection(BOOKING_JOURNAL_COLLECTION).where('pending', '==', true).get()).size, 17);
  const operations = await rawList(BOOKING_JOURNAL_COLLECTION), expectedDocuments = [];
  assert.equal(operations.length, 18);
  for (const collection of BOOKING_MIRROR_ROOTS) {
    for (const doc of await rawList(collection)) expectedDocuments.push({ path: doc.name.split('/documents/')[1], fields: doc.fields || {} });
  }
  await writeFile('.env.audit/booking-journal-replay-fixture.json', losslessJson({ bootstrap, operations, expectedDocuments }), { mode: 0o600 });
  const result = { checkedAt: new Date().toISOString(), endpoint, projectId, productionWrites: 0, providerCalls: 0,
    entries: all.size, concurrentWrites: 12, bulkWrites: 451, serverTimestampVerified: true,
    int64Preserved: true, journalFailureRollbackVerified: true, sdkRetryOrderVerified: true, sourceVersionPreservedAfterAck: true };
  await writeFile('.env.audit/booking-journal-emulator-verification.json', JSON.stringify(result, null, 2), { mode: 0o600 });
  console.log(JSON.stringify(result));
} catch (error) {
  await writeFile('.env.audit/booking-journal-emulator-failure.json', JSON.stringify({ code: error.code, message: error.message, stack: error.stack }, null, 2), { mode: 0o600 });
  console.error('Verificacion local del registro detenida (' + (error.code || (/^[A-Z_]+$/.test(error.message) ? error.message : 'EMULATOR_CHECK_FAILED')) + ').');
  process.exitCode = 1;
} finally { await db?.terminate(); }

import nextEnv from '@next/env';
import mysql from 'mysql2/promise';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import { randomUUID } from 'node:crypto';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import * as crypto from 'node:crypto';
import { getDashboardDatabaseConfig } from '../app/lib/dashboard/database.mjs';
import { SqlDocumentStore } from '../app/lib/sqlDocumentStore.mjs';
import { loadApplicationSnapshot, prepareApplicationTables, importApplicationSnapshot, verifyApplicationSnapshot } from './application-data-snapshot.mjs';

let pool, serverVersion;
try {
  if (process.argv.length !== 3) throw Error('SNAPSHOT_REQUIRED');
  const local = process.argv[2] === '--local';
  const localSetup = local && JSON.parse(await readFile('.env.audit/local-sql-setup.json', 'utf8'));
  const snapshot = await loadApplicationSnapshot(local ? localSetup.sourceSnapshot : process.argv[2]);
  if (local) { const { localSqlEnvironment } = await import('./local-sql-env.mjs'); Object.assign(process.env, await localSqlEnvironment()); }
  else { nextEnv.loadEnvConfig(process.cwd(), undefined, { info() {}, error() {} }); process.env.MYSQL_DATABASE = 'gamehouse_booking_state_test'; }
  pool = mysql.createPool({ ...getDashboardDatabaseConfig(), connectionLimit: 3 });
  const db = await pool.getConnection();
  try {
    const [[server]] = await db.query('SELECT VERSION() AS version'); serverVersion = server.version;
    await prepareApplicationTables(db, { local }); const [[state]] = await db.query('SELECT * FROM app_data_state WHERE id=1');
    if (!state.imported_at_utc) await importApplicationSnapshot(db, snapshot, { local });
    else if (state.snapshot_read_time !== snapshot.readTime || state.project_id !== snapshot.projectId) throw Error('EXISTING_APPLICATION_COPY');
    await verifyApplicationSnapshot(db, snapshot, { unchangedOnly: local });
  } finally { db.release(); }
  const store = new SqlDocumentStore(pool, { projectId: snapshot.projectId, allowStandby: true, pollInterval: 50 });
  const prefix = `migration-test-${randomUUID()}/scope`, collection = store.collection(prefix + '/records');
  const namespace = { collection: name => store.collection(prefix + '/' + name), doc: path => store.doc(prefix + '/' + path), runTransaction: store.runTransaction.bind(store), batch: store.batch.bind(store), bulkWriter: store.bulkWriter.bind(store), migrationJournalManaged: true };
  let unsubscribe;
  const result = { tests: [] };
  try {
    const batch = store.batch();
    batch.set(collection.doc('a'), { receivedAt: 100, startTime: '2026-11-11T10:00:00Z' });
    batch.set(collection.doc('b'), { receivedAt: 200, startTime: '2026-11-11T11:00:00Z' });
    batch.set(collection.doc('c'), { receivedAt: 200, startTime: '2026-11-11T12:00:00Z' });
    batch.set(collection.doc('missing'), { startTime: new Timestamp(1, 0) }); await batch.commit();
    const first = await collection.orderBy('receivedAt', 'desc').limit(2).get(); assert.deepEqual(first.docs.map(d => d.id), ['c', 'b']);
    assert.deepEqual((await collection.orderBy('receivedAt', 'desc').startAfter(first.docs.at(-1)).get()).docs.map(d => d.id), ['a']);
    assert.equal((await collection.where('startTime', '>=', '2026-11-11').get()).size, 3); result.tests.push('indexed-query-cursor-and-type-filter');
    const nested = { result: { data: [{ participants: { numbers: [{ number: 2 }] }, phoneNumbers: [], other: [{ values: [1, 2] }] }] } };
    const cache = collection.doc('nested-cache'); await cache.set(nested); assert.deepEqual((await cache.get()).data(), nested); result.tests.push('nested-bookeo-cache-roundtrip');
    const [[beforeClock]] = await pool.query('SELECT UNIX_TIMESTAMP() AS seconds');
    const counter = collection.doc('counter'); await counter.set({ count: 0 });
    const timestamp = (await counter.get()).updateTime.toMillis(), [[afterClock]] = await pool.query('SELECT UNIX_TIMESTAMP() AS seconds');
    assert.ok(timestamp >= Number(beforeClock.seconds) * 1000 - 1000 && timestamp < Number(afterClock.seconds) * 1000 + 2000, 'SQL timestamps must match the database server clock, independently of the client clock and session timezone');
    result.tests.push('utc-timestamps-match-database-server-clock');
    await Promise.all(Array.from({ length: 10 }, () => store.runTransaction(async tx => { const old = await tx.get(counter); tx.update(counter, { count: old.data().count + 1 }); })));
    assert.equal((await counter.get()).data().count, 10); result.tests.push('ten-concurrent-transactions');
    await assert.rejects(store.runTransaction(async tx => { tx.update(counter, { count: 999 }); tx.create(collection.doc('a'), { wrong: true }); }), e => e.code === 6);
    assert.equal((await counter.get()).data().count, 10); result.tests.push('transaction-rollback');
    const stale = await counter.get(); await counter.update({ count: 11 });
    await assert.rejects(counter.delete({ lastUpdateTime: stale.updateTime }), e => e.code === 9);
    assert.equal((await counter.get()).exists, true); result.tests.push('cleanup-precondition');
    const event = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('STREAM_TIMEOUT')), 5000);
      unsubscribe = counter.onSnapshot(value => { if (value.data()?.count === 12) { clearTimeout(timer); resolve(); } }, reject);
    });
    await counter.update({ count: 12, updatedAt: FieldValue.serverTimestamp() }); await event; unsubscribe(); result.tests.push('cross-connection-stream-revision');

    let buyer = 0, recipient = 0;
    const payment = { id: 'test-only', external_reference: randomUUID(), status: 'approved', date_approved: new Date().toISOString(), transaction_amount: 100,
      metadata: { customer_last_name: 'Test', customer_address: 'Test', customer_email: 'buyer@example.invalid', recipient_email: 'recipient@example.invalid', activation_date: new Date().toISOString(), gift_card_players: 3, gift_card_amount: 100, customer_name: 'Test', recipient_name: 'Test', customer_phone: '5491100000000' } };
    const mocks = { mercadopago: { MercadoPagoConfig: class {}, Payment: class { async get() { return payment; } } },
      'firebase-admin/firestore': { Timestamp }, '@/app/lib/firebaseAdmin': { getAdminDb: () => namespace },
      '@/app/lib/giftCardEmails': { sendBuyerGiftCardEmail: async () => { buyer++; }, sendRecipientGiftCardEmail: async () => { recipient++; } } };
    const context = createContext({ process: { env: { MP_ACCESS_TOKEN: 'test-only' } }, console: { error() {}, warn() {} } });
    const target = new SourceTextModule(await readFile(new URL('../app/lib/giftCardPayments.js', import.meta.url), 'utf8'), { context });
    await target.link(async name => { const values = mocks[name]; assert.ok(values, 'Unexpected dependency'); const dependency = new SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context }); await dependency.link(() => {}); await dependency.evaluate(); return dependency; });
    await target.evaluate();
    const confirmations = await Promise.all(Array.from({ length: 4 }, () => target.namespace.confirmGiftCardPayment(payment.id)));
    assert.equal(confirmations.filter(value => value.created).length, 1); assert.equal(buyer, 1); assert.equal(recipient, 1);
    await target.namespace.confirmGiftCardPayment(payment.id); assert.equal(buyer, 1); assert.equal(recipient, 1);
    result.tests.push('payment-webhook-and-email-idempotency-with-mocked-providers');
    const providerCalls = [];
    const photoContext = createContext({ Buffer, Blob, FormData, AbortSignal, console: { error() {}, warn() {}, log() {} },
      process: { env: { WHATSAPP_ACCESS_TOKEN: 'test-only', WHATSAPP_PHONE_NUMBER_ID: 'test-only' } },
      fetch: async (url, options) => { providerCalls.push({ url, options }); return { ok: true, status: 200, json: async () => url.endsWith('/media') ? { id: 'mock-media' } : { messages: [{ id: 'mock-message' }] } }; },
    });
    const photos = new SourceTextModule(await readFile(new URL('../app/lib/whatsappBookingConfirmation.js', import.meta.url), 'utf8'), { context: photoContext });
    await photos.link(async name => {
      if (['./whatsappBookingMatch', './bookingPhotoMessage'].includes(name)) {
        const dependency = new SourceTextModule(await readFile(new URL('../app/lib/' + name.slice(2) + '.js', import.meta.url), 'utf8'), { context: photoContext }); await dependency.link(() => { throw Error('Unexpected nested dependency'); }); return dependency;
      }
      let values;
      if (name === 'node:crypto') values = crypto;
      else if (name.endsWith('bookingChangeJournal.mjs')) values = await import('../app/lib/bookingChangeJournal.mjs');
      else if (name.endsWith('firebaseAdmin')) values = { getAdminDb: () => namespace };
      else if (name.endsWith('bookeoClient')) values = { requestBookeo: async () => ({ bookingNumber: 'sql-test-photo', startTime: '2026-09-19T12:00:00Z', customer: { phone: '5491155555555', fullName: 'Test only' } }) };
      else values = { getBookeoBookingSnapshot: async () => null, saveBookeoBookingSnapshot: async () => {} };
      const dependency = new SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context: photoContext }); await dependency.link(() => {}); await dependency.evaluate(); return dependency;
    });
    await photos.evaluate();
    const photo = new Blob([new Uint8Array([255, 216, 255, 224])], { type: 'image/jpeg' });
    const sends = await Promise.allSettled([photos.namespace.sendBookingPhoto('sql-test-photo', photo), photos.namespace.sendBookingPhoto('sql-test-photo', photo)]);
    assert.equal(sends.filter(value => value.status === 'fulfilled').length, 1); assert.equal(providerCalls.length, 3);
    assert.equal(JSON.parse(providerCalls[1].options.body).template.name, 'foto_post_visita');
    result.tests.push('concurrent-whatsapp-photo-claims-with-mocked-meta-and-bookeo');
    const bookingKey = crypto.createHash('sha256').update('sql-test-photo').digest('hex');
    const photoRef = namespace.collection('whatsapp-booking-photos').doc(bookingKey);
    await photos.namespace.recordWhatsAppStatus({ id: 'mock-message', status: 'delivered' });
    assert.equal((await photoRef.get()).data().deliveryStatus, 'delivered');
    await photos.namespace.recordWhatsAppStatus({ id: 'mock-message', status: 'sent' });
    assert.equal((await photoRef.get()).data().deliveryStatus, 'delivered'); assert.equal(providerCalls.length, 3);
    result.tests.push('whatsapp-delivery-status-persists-without-regression-or-resending');
    const snapshotRef = namespace.collection('bookeo-booking-snapshots').doc('sql-test-photo');
    const confirmationRef = namespace.collection('whatsapp-booking-confirmations').doc(bookingKey);
    await snapshotRef.set({ preserved: true, customerPhone: '5491155555555' });
    const correction = await photos.namespace.updateBookingPhone('sql-test-photo', '+54 9 11 8765 4321');
    const [savedSnapshot, savedConfirmation] = await store.getAll(snapshotRef, confirmationRef);
    assert.equal(correction.phone, '5491187654321'); assert.equal(savedSnapshot.data().customerPhone, correction.phone);
    assert.equal(savedConfirmation.data().correctedPhone, correction.phone); assert.equal(savedSnapshot.data().preserved, true);
    assert.ok(savedSnapshot.updateTime.isEqual(savedConfirmation.updateTime));
    await confirmationRef.update({ status: 'sending' });
    await assert.rejects(photos.namespace.updateBookingPhone('sql-test-photo', '+54 9 11 1234 5678'), cause => cause.status === 409);
    assert.equal((await snapshotRef.get()).data().customerPhone, correction.phone); assert.equal(providerCalls.length, 3);
    result.tests.push('phone-correction-commits-both-records-and-preserves-sending-lock');
  } finally {
    unsubscribe?.();
    const [rows] = await pool.query('SELECT document_path FROM app_data_documents');
    const owned = rows.map(row => row.document_path.toString('utf8')).filter(path => path.startsWith(prefix + '/'));
    for (let offset = 0; offset < owned.length; offset += 450) { const batch = store.batch(); for (const path of owned.slice(offset, offset + 450)) batch.delete(store.doc(path)); await batch.commit(); }
  }
  const verified = await verifyApplicationSnapshot(pool, snapshot, { unchangedOnly: local });
  const report = { checkedAt: new Date().toISOString(), host: local ? '127.0.0.1' : undefined, database: local ? 'gamehouse_local_sql' : 'gamehouse_booking_state_test', serverVersion, snapshotReadTime: snapshot.readTime, ...(local ? { unchangedBackupDocumentsVerified: verified } : { historicalDocumentsVerified: verified }), ...result, providerCalls: 0, productionWrites: 0, activated: false };
  await writeFile(local ? '.env.audit/local-sql-verification.json' : '.env.audit/application-sql-verification.json', JSON.stringify(report, null, 2), { mode: 0o600 }); console.log(JSON.stringify(report));
} catch (failure) { console.error('Validacion SQL detenida (' + (failure.code || (/^[A-Z_]+$/.test(failure.message) ? failure.message : 'SQL_CHECK_FAILED')) + ').'); process.exitCode = 1; }
finally { await pool?.end(); }

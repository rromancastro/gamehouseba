import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import nextEnv from '@next/env';
import mysql from 'mysql2/promise';
import { Firestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getDashboardDatabaseConfig } from '../app/lib/dashboard/database.mjs';
import { SqlDocumentStore } from '../app/lib/sqlDocumentStore.mjs';
import { ApplicationDataBridge } from '../app/lib/applicationDataBridge.mjs';
import { DATA_CONTROL_PATH, DATA_JOURNAL_COLLECTION, nativeFields } from '../app/lib/applicationDataModel.mjs';
import { readApplicationJournal, replayApplicationJournal, acknowledgeApplicationJournal } from './application-data-replay.mjs';
import { stableJson } from '../app/lib/sqlValueCodec.mjs';
import { verifyApplicationReplica } from './application-data-verify.mjs';
import { handoffApplicationData } from './application-data-handoff.mjs';

const projectId = 'demo-gamehouse-journal', tests = [];
const tables = ['state', 'documents', 'fields', 'collections', 'changes'];
let pool, native, wrapper;
try {
  assert.equal(process.argv.length, 2);
  const coverage = await fetch('http://127.0.0.1:8087/emulator/v1/projects/' + projectId + ':ruleCoverage', { signal: AbortSignal.timeout(5000) });
  assert.equal(coverage.status, 200); await coverage.body?.cancel();
  nextEnv.loadEnvConfig(process.cwd()); process.env.MYSQL_DATABASE = 'gamehouse_booking_state_test';
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8087';
  pool = mysql.createPool({ ...getDashboardDatabaseConfig(), connectionLimit: 3 });
  const [[database]] = await pool.query('SELECT DATABASE() AS db'); assert.equal(database.db, 'gamehouse_booking_state_test');
  const rewrite = sql => sql.replace(/\bapp_data_(state|documents|fields|collections|changes)\b/g, 'app_data_bridge_test_$1');
  const wrap = db => ({ query: (sql, ...args) => db.query(rewrite(sql), ...args), execute: (sql, ...args) => db.execute(rewrite(sql), ...args), beginTransaction: () => db.beginTransaction(), commit: () => db.commit(), rollback: () => db.rollback(), release: () => db.release() });
  wrapper = { ...wrap(pool), getConnection: async () => wrap(await pool.getConnection()) };
  for (const table of tables) { await pool.query('CREATE TABLE IF NOT EXISTS app_data_bridge_test_' + table + ' LIKE app_data_' + table); }
  const [[count]] = await wrapper.query('SELECT COUNT(*) AS count FROM app_data_state'); assert.equal(Number(count.count), 0, 'requires empty test-owned tables');
  await wrapper.execute('INSERT INTO app_data_state (id,schema_version,project_id,database_id,imported_at_utc,snapshot_read_time,revision,clock_seconds,clock_nanos) VALUES (1,1,?,?,UTC_TIMESTAMP(6),?,1,0,0)', [projectId, '(default)', '2020-01-01T00:00:00Z']);
  native = new Firestore({ projectId, useBigInt: true, credentials: { client_email: 'emulator@localhost', private_key: 'emulator-only-unused-placeholder' } });
  assert.equal((await native.collection(DATA_JOURNAL_COLLECTION).get()).size, 0, 'requires fresh emulator');
  await native.doc(DATA_CONTROL_PATH).set({ authority: 'firestore' });
  const sql = new SqlDocumentStore(wrapper, { projectId }), bridge = new ApplicationDataBridge(native, sql, { pollInterval: 50 });
  const ref = bridge.doc('gift-cards/payment-1');
  await ref.set({ count: 0, retained: { integer: 9223372036854775807n, stamp: new Timestamp(1700, 123456000), bytes: Buffer.from([0, 255]), reference: native.doc('gift-cards/ref') }, empty: {}, changed: FieldValue.serverTimestamp() });
  await ref.set({ retained: { extra: true }, empty: {}, removed: 'yes', nestedCache: { data: [{ participants: { numbers: [{ number: 2 }] }, phones: [] }] } }, { merge: true });
  await ref.update({ 'retained.extra': FieldValue.delete(), changed: FieldValue.serverTimestamp(), removed: FieldValue.delete() });
  await Promise.all(Array.from({ length: 6 }, () => bridge.runTransaction(async tx => { const doc = await tx.get(ref); tx.update(ref, { count: doc.get('count') + 1n }); }, { maxAttempts: 20 })));
  assert.equal((await ref.get()).get('count'), 6n); tests.push('concurrent-source-transactions-and-lossless-full-images');
  const batch = bridge.batch(); batch.set(bridge.doc('whatsapp-chats/person/messages/m1'), { text: 'test-only', at: FieldValue.serverTimestamp() }); batch.set(bridge.doc('reservas-admin-status/one'), { estado: 'confirmado', startTime: '2026-11-11T02:00:00-03:00' }); await batch.commit();
  const deleted = bridge.doc('gift-cards/deleted'); await deleted.create({ test: true }); await deleted.delete();
  const previousCount = (await native.collection(DATA_JOURNAL_COLLECTION).get()).size;
  await assert.rejects(bridge.runTransaction(tx => { tx.set(ref, { count: 999 }); tx.create(ref, { collision: true }); }));
  assert.equal((await native.collection(DATA_JOURNAL_COLLECTION).get()).size, previousCount); assert.equal((await ref.get()).get('count'), 6n);
  tests.push('source-and-journal-rollback-together');
  const captured = await readApplicationJournal(native), replay = await replayApplicationJournal(sql, captured.entries);
  assert.equal(replay.applied, captured.entries.length);
  const standby = new SqlDocumentStore(wrapper, { projectId, allowStandby: true });
  for (const path of [ref.path, 'whatsapp-chats/person/messages/m1', 'reservas-admin-status/one']) {
    const source = await native.doc(path).get(), target = await standby.doc(path).get();
    assert.equal(stableJson(target._fields), stableJson(nativeFields(source))); assert.ok(source.createTime.isEqual(target.createTime)); assert.ok(source.updateTime.isEqual(target.updateTime));
  }
  assert.equal((await standby.doc(deleted.path).get()).exists, false);
  assert.equal((await replayApplicationJournal(sql, captured.entries)).duplicate, captured.entries.length);
  const verified = await verifyApplicationReplica(native, wrapper, { readTime: captured.readTime }); assert.equal(verified.verified, true);
  tests.push('real-emulator-to-mysql-replay-types-subcollections-deletes-and-deduplication');
  // Force a ledger failure after real document/index writes and confirm rollback.
  await ref.update({ count: 7 });
  const next = (await readApplicationJournal(native)).entries.filter(entry => !captured.entries.some(old => old.id === entry.id)); assert.equal(next.length, 1);
  const badPool = { getConnection: async () => { const db = await wrapper.getConnection(); return { ...db, execute: (query, ...args) => { if (query.startsWith('INSERT INTO app_data_changes')) throw Object.assign(Error('fixture ledger error'), { code: 'TEST_LEDGER_FAILURE' }); return db.execute(query, ...args); } }; } };
  await assert.rejects(replayApplicationJournal(new SqlDocumentStore(badPool, { projectId }), next), { code: 'TEST_LEDGER_FAILURE' });
  assert.equal((await standby.doc(ref.path).get()).get('count'), 6); await replayApplicationJournal(sql, next);
  tests.push('sql-document-index-and-ledger-rollback-together');
  await acknowledgeApplicationJournal(native, [...captured.entries, ...next]);
  assert.equal((await readApplicationJournal(native)).entries.length, 0);
  let checks = 0;
  await assert.rejects(handoffApplicationData(native, sql, { verifyReplica: async (...args) => { if (++checks === 2) throw Object.assign(Error('fixture verification error'), { code: 'TEST_VERIFY_FAILURE' }); return verifyApplicationReplica(...args); } }), { code: 'TEST_VERIFY_FAILURE' });
  assert.equal((await native.doc(DATA_CONTROL_PATH).get()).get('authority'), 'firestore');
  const [[standbyState]] = await wrapper.query('SELECT authority_ready FROM app_data_state WHERE id=1'); assert.equal(standbyState.authority_ready, 0);
  tests.push('failed-final-verification-restores-source-before-sql-is-enabled');
  // A compatible writer waits during the actual handoff protocol.
  let settled = false, waiting; checks = 0;
  const handoff = await handoffApplicationData(native, sql, { verifyReplica: async (...args) => {
    if (++checks === 2) { waiting = ref.update({ count: 8 }).then(() => { settled = true; }); await new Promise(resolve => setTimeout(resolve, 100)); assert.equal(settled, false); }
    return verifyApplicationReplica(...args);
  } });
  assert.equal(handoff.active, 'mysql'); assert.equal(handoff.verified, true); await waiting;
  assert.equal((await ref.get()).get('count'), 8); assert.equal((await native.doc(ref.path).get()).get('count'), 7n);
  await bridge.runTransaction(async tx => { const current = await tx.get(ref); tx.update(ref, { count: current.get('count') + 1 }); });
  assert.equal((await ref.get()).get('count'), 9); assert.equal((await native.collection(DATA_JOURNAL_COLLECTION).where('pending', '==', true).get()).size, 0);
  tests.push('fenced-writer-waits-then-routes-to-sql-without-source-write');
  const report = { checkedAt: new Date().toISOString(), database: database.db, emulatorProject: projectId, entries: captured.entries.length + next.length, tests, providerCalls: 0, productionWrites: 0 };
  await writeFile('.env.audit/application-bridge-verification.json', JSON.stringify(report, null, 2), { mode: 0o600 }); console.log(JSON.stringify(report));
} catch (cause) {
  await writeFile('.env.audit/application-bridge-failure.json', JSON.stringify({ code: cause.code, message: cause.message, stack: cause.stack }, null, 2), { mode: 0o600 });
  console.error('Validacion del puente detenida (' + (cause.code || 'CHECK_FAILED') + ').'); process.exitCode = 1;
} finally {
  await native?.terminate();
  if (pool && wrapper) { for (const table of [...tables].reverse()) await pool.query('DELETE FROM app_data_bridge_test_' + table); }
  await pool?.end();
}

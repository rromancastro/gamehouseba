// Explicit SQL staging verification. No Firestore client, provider calls or source acknowledgements.
import nextEnv from '@next/env';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { openDashboardDatabase } from '../app/lib/dashboard/database.mjs';
import { BOOKING_JOURNAL_FORMAT } from '../app/lib/bookingChangeJournal.mjs';
import { BOOKING_MIRROR_ROOTS, loadBookingMirrorSnapshot, losslessJson, version, compareVersion } from './booking-mirror-model.mjs';
import { BOOKING_MIRROR_TEST_DATABASE, requireTestDatabase, prepareBookingMirror, importBookingMirror, applyBookingJournal, verifyBookingMirror } from './booking-mirror-sql.mjs';

function after(value, delta) {
  const stamp = version(value), nanos = BigInt(stamp.seconds) * 1000000000n + BigInt(stamp.nanos) + delta;
  return new Date(Number(nanos / 1000000000n) * 1000).toISOString().slice(0, 19) + '.' + String(nanos % 1000000000n).padStart(9, '0') + 'Z';
}
function operation(projectId, id, stamp, mutations) {
  return { name: `projects/${projectId}/databases/(default)/documents/booking-change-journal/${id}`, createTime: stamp,
    fields: { format: { stringValue: BOOKING_JOURNAL_FORMAT }, operationId: { stringValue: id }, origin: { stringValue: 'sql-test' }, pending: { booleanValue: true },
      recordedAt: { timestampValue: stamp }, mutationCount: { integerValue: String(mutations.length) }, mutations: { mapValue: { fields: Object.fromEntries(mutations.map((m, index) => [`m${String(index).padStart(4, '0')}`, { mapValue: { fields: {
        kind: { stringValue: m.kind }, path: { stringValue: m.path }, ...(m.kind === 'set' ? { merge: { booleanValue: !!m.merge } } : {}), ...(m.data ? { data: { mapValue: { fields: m.data } } } : {}),
      } } }])) } } },
  };
}
async function runNativeFixture(db, fixture) {
  if (fixture.bootstrap.projectId !== 'demo-gamehouse-journal') throw Error('ISOLATED_FIXTURE_REQUIRED');
  const stamp = fixture.bootstrap.readTime;
  const special = [
    { path: 'reservas-admin-status/codec-check', fields: { integer: { integerValue: '9223372036854775807' }, negative: { doubleValue: -0 }, nan: { doubleValue: 'NaN' }, geo: { geoPointValue: { latitude: -0, longitude: 1 } }, bytes: { bytesValue: 'AAH/' }, timestamp: { timestampValue: '2026-01-01T00:00:00.123456789Z' } } },
    { path: 'whatsapp-chats/missing/messages/historic', fields: { text: { stringValue: 'Histórico ñ 😀' } } },
    { path: 'reservas-admin-status/Case ', fields: { marker: { stringValue: 'with space' } } },
    { path: 'reservas-admin-status/case', fields: { marker: { stringValue: 'lowercase' } } },
  ].map(doc => ({ ...doc, createTime: stamp, updateTime: stamp }));
  const bootstrap = { ...fixture.bootstrap, documents: [...fixture.bootstrap.documents, ...special] };
  await importBookingMirror(db, bootstrap);
  await verifyBookingMirror(db, bootstrap, { metadata: true });
  const first = await applyBookingJournal(db, fixture.operations);
  assert.equal(first.applied, 18);
  const expected = { documents: [...fixture.expectedDocuments, ...special] };
  assert.equal(await verifyBookingMirror(db, expected), 458);
  const repeated = await applyBookingJournal(db, fixture.operations.slice().reverse());
  assert.equal(repeated.applied, 0); assert.equal(repeated.duplicates, 18);
  const [[stored]] = await db.query("SELECT fields_json FROM booking_migration_documents WHERE document_path=CAST('reservas-admin-status/codec-check' AS BINARY)");
  const typed = JSON.parse(stored.fields_json);
  assert.ok(Object.is(typed.negative.doubleValue, -0)); assert.ok(Object.is(typed.geo.geoPointValue.latitude, -0));
  assert.equal(typed.integer.integerValue, '9223372036854775807');
  const chronological = fixture.operations.slice().sort((a, b) => compareVersion(a.createTime, b.createTime));
  const changed = JSON.parse(losslessJson(chronological[0]));
  changed.fields.mutations.mapValue.fields.m0000.mapValue.fields.data.mapValue.fields.estado = { stringValue: 'tampered' };
  await assert.rejects(applyBookingJournal(db, [changed]), /MIRROR_OPERATION_CHANGED/);
  const newest = chronological.at(-1).createTime;
  const fresh = operation(bootstrap.projectId, '00000000-0000-4000-8000-000000000001', after(newest, 1000000000n), [
    { kind: 'set', path: 'reservas-admin-status/rollback', data: { estado: { stringValue: 'cancelado' } } },
    { kind: 'set', path: 'whatsapp-booking-confirmations/concurrent', merge: true, data: { value: { integerValue: '999' } } },
  ]);
  // Fail after document writes, at the durable operation ledger insert.
  const failing = { query: db.query.bind(db), beginTransaction: db.beginTransaction.bind(db), commit: db.commit.bind(db), rollback: db.rollback.bind(db), execute: (sql, args) => {
    if (sql.startsWith('INSERT INTO booking_migration_operations')) throw Error('FORCED_LEDGER_FAILURE'); return db.execute(sql, args);
  } };
  await assert.rejects(applyBookingJournal(failing, [fresh]), /FORCED_LEDGER_FAILURE/);
  await verifyBookingMirror(db, expected);
  const stale = operation(bootstrap.projectId, '00000000-0000-4000-8000-000000000002', after(stamp, 1n), [{ kind: 'delete', path: 'whatsapp-booking-confirmations/concurrent' }]);
  await assert.rejects(applyBookingJournal(db, [stale]), /MIRROR_OPERATION_OUT_OF_ORDER/);
  const included = operation(bootstrap.projectId, '00000000-0000-4000-8000-000000000003', stamp, [{ kind: 'delete', path: 'whatsapp-booking-confirmations/concurrent' }]);
  assert.equal((await applyBookingJournal(db, [included])).includedInSnapshot, 1);
  await verifyBookingMirror(db, expected);
  await assert.rejects(requireTestDatabase({ query: async () => [[{ database_name: 'gamehouse_dashboard' }]] }), /BOOKING_TEST_DATABASE_REQUIRED/);

  // Only this explicitly isolated demo fixture may be reset. Never reset a
  // copied production snapshot or a database/table supplied by an argument.
  await requireTestDatabase(db);
  const [[state]] = await db.query('SELECT project_id FROM booking_migration_state WHERE id=1');
  assert.equal(state.project_id, 'demo-gamehouse-journal');
  const allowed = new Set([...expected.documents, ...bootstrap.documents].map(doc => doc.path));
  const [rows] = await db.query('SELECT document_path FROM booking_migration_documents');
  assert.ok(rows.every(row => allowed.has(row.document_path.toString('utf8'))));
  await db.beginTransaction();
  try {
    await db.query('DELETE FROM booking_migration_operations'); await db.query('DELETE FROM booking_migration_documents');
    await db.query('UPDATE booking_migration_state SET project_id=NULL,database_id=NULL,roots_json=NULL,snapshot_read_time=NULL,latest_seconds=NULL,latest_nanos=NULL,revision=0 WHERE id=1');
    await db.commit();
  } catch (error) { await db.rollback(); throw error; }
  return { nativeOperations: 18, nativeBusinessDocuments: 454, additionalTypeAndPathDocuments: 4, duplicatesVerified: true, rollbackAfterWritesVerified: true, conflictRejected: true, outOfOrderRejected: true, signedZeroAndInt64Verified: true };
}
let db;
try {
  if (process.argv.length !== 3) throw Error('SNAPSHOT_DIRECTORY_REQUIRED');
  const snapshot = await loadBookingMirrorSnapshot(process.argv[2]);
  const fixture = JSON.parse(await readFile('.env.audit/booking-journal-replay-fixture.json', 'utf8'));
  nextEnv.loadEnvConfig(process.cwd(), undefined, { info() {}, error() {} });
  process.env.MYSQL_DATABASE = BOOKING_MIRROR_TEST_DATABASE;
  db = await openDashboardDatabase(); await requireTestDatabase(db); await prepareBookingMirror(db);
  const [[state]] = await db.query('SELECT * FROM booking_migration_state WHERE id=1');
  let replay;
  if (state.snapshot_read_time) {
    if (state.project_id !== snapshot.projectId || state.snapshot_read_time !== snapshot.readTime) throw Error('EXISTING_MIRROR_REQUIRES_REVIEW');
  } else replay = await runNativeFixture(db, fixture);
  const [[ready]] = await db.query('SELECT snapshot_read_time FROM booking_migration_state WHERE id=1');
  const imported = ready.snapshot_read_time ? { imported: false } : await importBookingMirror(db, snapshot);
  const verified = await verifyBookingMirror(db, snapshot, { metadata: true });
  const result = { checkedAt: new Date().toISOString(), database: BOOKING_MIRROR_TEST_DATABASE, projectId: snapshot.projectId, readTime: snapshot.readTime,
    roots: BOOKING_MIRROR_ROOTS, verifiedDocuments: verified, imported, replay, productionDatabaseWrites: 0, sourceAcknowledgements: 0, providerCalls: 0, activated: false };
  await writeFile('.env.audit/booking-mirror-sql-verification.json', JSON.stringify(result, null, 2), { mode: 0o600 });
  console.log(JSON.stringify(result));
} catch (error) {
  console.error('Prueba de replica detenida (' + (error.code || (/^[A-Z_]+$/.test(error.message) ? error.message : 'MIRROR_TEST_FAILED')) + '). No se sobrescribe un destino ya importado.');
  process.exitCode = 1;
} finally { await db?.end(); }

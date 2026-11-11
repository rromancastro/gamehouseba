import { readFile } from 'node:fs/promises';
import { BOOKING_MIRROR_ROOTS, sha256, fieldsJson, fieldsEqual, version, compareVersion, mergeFields, losslessJson, parseJournalDocument, validMirrorPath } from './booking-mirror-model.mjs';

export const BOOKING_MIRROR_TEST_DATABASE = 'gamehouse_booking_state_test';
const fail = code => { throw new Error(code); };
const text = value => Buffer.isBuffer(value) ? value.toString('utf8') : value;
export async function requireTestDatabase(db) {
  const [[row]] = await db.query('SELECT DATABASE() AS database_name');
  if (row.database_name !== BOOKING_MIRROR_TEST_DATABASE) fail('BOOKING_TEST_DATABASE_REQUIRED');
}
export async function prepareBookingMirror(db) {
  await requireTestDatabase(db);
  const sql = await readFile(new URL('../database/testing/booking-mirror.sql', import.meta.url), 'utf8');
  for (const statement of sql.replace(/^--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean)) await db.query(statement);
}
export async function verifyBookingMirror(db, snapshot, { metadata = false } = {}) {
  await requireTestDatabase(db);
  const [rows] = await db.query('SELECT document_path,fields_json,snapshot_create_time,snapshot_update_time FROM booking_migration_documents');
  if (rows.length !== snapshot.documents.length) fail('MIRROR_DOCUMENT_COUNT_MISMATCH');
  const expected = new Map(snapshot.documents.map(doc => [doc.path, doc]));
  for (const row of rows) {
    const doc = expected.get(text(row.document_path));
    if (!doc || !fieldsEqual(JSON.parse(row.fields_json), doc.fields)) fail('MIRROR_FIELDS_MISMATCH');
    if (metadata && (row.snapshot_create_time !== doc.createTime || row.snapshot_update_time !== doc.updateTime)) fail('MIRROR_SNAPSHOT_METADATA_MISMATCH');
  }
  return rows.length;
}
async function insertDocuments(db, rows) {
  // Bound both packet size and parameter count. LONGTEXT preserves raw JSON
  // signed zeros that MySQL's binary JSON representation would normalize.
  let batch = [], bytes = 0;
  async function flush() {
    if (!batch.length) return;
    await db.execute('INSERT INTO booking_migration_documents (document_key,document_path,fields_json,snapshot_create_time,snapshot_update_time,last_change_seconds,last_change_nanos) VALUES ' + batch.map(() => '(?,?,?,?,?,?,?)').join(','), batch.flat());
    batch = []; bytes = 0;
  }
  for (const row of rows) {
    const serialized = fieldsJson(row.fields), size = Buffer.byteLength(serialized) + Buffer.byteLength(row.path) + 200;
    if (batch.length >= 50 || bytes + size > 524288) await flush();
    batch.push([sha256(row.path), Buffer.from(row.path), serialized, row.createTime ?? null, row.updateTime ?? null, row.lastSeconds ?? null, row.lastNanos ?? null]); bytes += size;
  }
  await flush();
}
export async function importBookingMirror(db, snapshot) {
  await requireTestDatabase(db); version(snapshot.readTime);
  if (losslessJson(snapshot.roots) !== losslessJson(BOOKING_MIRROR_ROOTS) || new Set(snapshot.documents.map(d => d.path)).size !== snapshot.documents.length) fail('INVALID_BOOKING_SNAPSHOT');
  for (const doc of snapshot.documents) { if (!validMirrorPath(doc.path)) fail('INVALID_SOURCE_PATH'); fieldsJson(doc.fields); }
  await db.beginTransaction();
  try {
    const [[state]] = await db.query('SELECT * FROM booking_migration_state WHERE id=1 FOR UPDATE');
    if (state?.schema_version !== 1 || state.snapshot_read_time) fail('MIRROR_DESTINATION_NOT_EMPTY');
    const [[counts]] = await db.query('SELECT (SELECT COUNT(*) FROM booking_migration_documents) documents,(SELECT COUNT(*) FROM booking_migration_operations) operations');
    if (Number(counts.documents) || Number(counts.operations)) fail('MIRROR_DESTINATION_NOT_EMPTY');
    await insertDocuments(db, snapshot.documents);
    await verifyBookingMirror(db, snapshot, { metadata: true });
    await db.execute('UPDATE booking_migration_state SET project_id=?,database_id=?,roots_json=?,snapshot_read_time=?,revision=1 WHERE id=1', [snapshot.projectId, snapshot.databaseId, losslessJson(snapshot.roots), snapshot.readTime]);
    await db.commit(); return { imported: snapshot.documents.length, readTime: snapshot.readTime };
  } catch (error) { await db.rollback(); throw error; }
}
export async function applyBookingJournal(db, rawDocuments) {
  await requireTestDatabase(db); await db.beginTransaction();
  try {
    const [[state]] = await db.query('SELECT * FROM booking_migration_state WHERE id=1 FOR UPDATE');
    if (state?.schema_version !== 1 || !state.snapshot_read_time) fail('MIRROR_NOT_IMPORTED');
    const operations = rawDocuments.map(doc => parseJournalDocument(doc, state.project_id, state.database_id));
    operations.sort((a, b) => compareVersion(a.sourceVersion, b.sourceVersion) || a.id.localeCompare(b.id));
    const known = new Map();
    for (let offset = 0; offset < operations.length; offset += 100) {
      const ids = operations.slice(offset, offset + 100).map(op => Buffer.from(op.id)); if (!ids.length) continue;
      const [rows] = await db.execute('SELECT operation_id,payload_hash FROM booking_migration_operations WHERE operation_id IN (' + ids.map(() => '?').join(',') + ')', ids);
      for (const row of rows) known.set(text(row.operation_id), row.payload_hash);
    }
    const fresh = [], result = { applied: 0, duplicates: 0, includedInSnapshot: 0 };
    let latest = state.latest_seconds === null ? null : { seconds: state.latest_seconds, nanos: state.latest_nanos };
    for (const op of operations) {
      const saved = known.get(op.id);
      if (saved) { if (!Buffer.from(saved).equals(op.hash)) fail('MIRROR_OPERATION_CHANGED'); result.duplicates++; continue; }
      if (compareVersion(op.sourceVersion, state.snapshot_read_time) <= 0) { result.includedInSnapshot++; continue; }
      if (latest && compareVersion(op.sourceVersion, latest) < 0) fail('MIRROR_OPERATION_OUT_OF_ORDER');
      latest = version(op.sourceVersion); fresh.push(op); known.set(op.id, op.hash);
    }
    const paths = new Set(fresh.flatMap(op => op.mutations.map(m => m.path))), current = new Map(), keys = new Map();
    for (const relative of paths) {
      const hash = sha256(relative).toString('hex'); if (keys.has(hash) && keys.get(hash) !== relative) fail('MIRROR_PATH_HASH_COLLISION'); keys.set(hash, relative);
    }
    const hashes = [...keys.keys()].map(hex => Buffer.from(hex, 'hex'));
    for (let offset = 0; offset < hashes.length; offset += 100) {
      const part = hashes.slice(offset, offset + 100);
      const [rows] = await db.execute('SELECT * FROM booking_migration_documents WHERE document_key IN (' + part.map(() => '?').join(',') + ') FOR UPDATE', part);
      for (const row of rows) {
        const relative = text(row.document_path); if (keys.get(row.document_key.toString('hex')) !== relative) fail('MIRROR_PATH_HASH_COLLISION');
        current.set(relative, { path: relative, fields: JSON.parse(row.fields_json), createTime: row.snapshot_create_time, updateTime: row.snapshot_update_time });
      }
    }
    for (const op of fresh) {
      const stamp = version(op.sourceVersion);
      for (const mutation of op.mutations) {
        if (mutation.kind === 'delete') { current.delete(mutation.path); continue; }
        const previous = current.get(mutation.path);
        if (mutation.kind === 'create' && previous) fail('MIRROR_CREATE_ALREADY_EXISTS');
        current.set(mutation.path, { path: mutation.path,
          fields: mutation.kind === 'set' && mutation.merge ? mergeFields(previous?.fields || {}, mutation.data) : mutation.data,
          createTime: previous?.createTime ?? null, updateTime: previous?.updateTime ?? null,
          lastSeconds: stamp.seconds, lastNanos: stamp.nanos,
        });
      }
    }
    for (let offset = 0; offset < hashes.length; offset += 100) {
      const part = hashes.slice(offset, offset + 100);
      await db.execute('DELETE FROM booking_migration_documents WHERE document_key IN (' + part.map(() => '?').join(',') + ')', part);
    }
    await insertDocuments(db, [...paths].flatMap(relative => current.has(relative) ? [current.get(relative)] : []));
    for (let offset = 0; offset < fresh.length; offset += 50) {
      const part = fresh.slice(offset, offset + 50);
      await db.execute('INSERT INTO booking_migration_operations (operation_id,payload_hash,payload_json,source_seconds,source_nanos,applied_at_utc) VALUES ' + part.map(() => '(?,?,?,?,?,UTC_TIMESTAMP(6))').join(','), part.flatMap(op => {
        const stamp = version(op.sourceVersion); return [Buffer.from(op.id), op.hash, op.json, stamp.seconds, stamp.nanos];
      }));
    }
    if (fresh.length) await db.execute('UPDATE booking_migration_state SET latest_seconds=?,latest_nanos=?,revision=revision+? WHERE id=1', [latest.seconds, latest.nanos, fresh.length]);
    await db.commit(); result.applied = fresh.length; return result;
  } catch (error) { await db.rollback(); throw error; }
}

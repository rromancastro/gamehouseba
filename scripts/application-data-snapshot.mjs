import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { verifySnapshot } from './backup-firestore.mjs';
import { canonicalFields } from './restore-firestore.mjs';
import { stableJson, timestampFromWire, scalarKey } from '../app/lib/sqlValueCodec.mjs';
import { pathKey, validatePath, QUERY_FIELDS } from '../app/lib/sqlDocumentQuery.mjs';
import { APPLICATION_ROOTS } from '../app/lib/applicationDataModel.mjs';

export { APPLICATION_ROOTS };
export async function loadApplicationSnapshot(directory) {
  const manifest = await verifySnapshot(directory), documents = [];
  if (manifest.scope && stableJson([...manifest.scope.rootCollections].sort()) !== stableJson([...APPLICATION_ROOTS].sort())) throw Error('INCOMPLETE_APPLICATION_SCOPE');
  const root = `projects/${manifest.projectId}/databases/${manifest.databaseId}/documents/`;
  for (const page of manifest.pages.filter(p => p.kind === 'documents')) {
    const raw = await readFile(path.join(directory, page.file), 'utf8');
    if (createHash('sha256').update(raw).digest('hex') !== page.sha256) throw Error('BACKUP_CHANGED');
    for (const doc of JSON.parse(raw).documents || []) {
      if (!doc.name.startsWith(root)) throw Error('INVALID_SOURCE_PATH');
      const relative = doc.name.slice(root.length); if (!APPLICATION_ROOTS.includes(relative.split('/')[0])) continue;
      validatePath(relative); if (!doc.fields && !doc.createTime && !doc.updateTime) continue;
      canonicalFields(doc.fields || {}); const created = timestampFromWire(doc.createTime), updated = timestampFromWire(doc.updateTime);
      documents.push({ path: relative, fields: doc.fields || {}, created, updated });
    }
  }
  if (new Set(documents.map(d => d.path)).size !== documents.length) throw Error('DUPLICATE_SOURCE_PATH');
  return { projectId: manifest.projectId, databaseId: manifest.databaseId, readTime: manifest.readTime, documents };
}
async function assertDestination(db, { production = false, local = false } = {}) {
  if (production && local) throw Error('AMBIGUOUS_DATA_DESTINATION');
  const [[name]] = await db.query('SELECT DATABASE() AS db');
  const expected = local ? 'gamehouse_local_sql' : production ? 'gamehouse_dashboard' : 'gamehouse_booking_state_test';
  if (name.db !== expected) throw Error('UNEXPECTED_DATA_DATABASE');
  if (local) {
    const config = db.connection?.config || db.config;
    if (config?.host !== '127.0.0.1' || Number(config.port) !== 3306) throw Error('LOCAL_DATABASE_CONNECTION_REQUIRED');
  }
}
export async function prepareApplicationTables(db, options = {}) {
  await assertDestination(db, options);
  const sql = await readFile(new URL('../database/dashboard/009_application_data.sql', import.meta.url), 'utf8');
  for (const statement of sql.replace(/^--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean)) await db.query(statement);
}
export async function verifyApplicationSnapshot(db, snapshot, { unchangedOnly = false } = {}) {
  const [rows] = await db.query('SELECT document_path,fields_json,create_seconds,create_nanos,update_seconds,update_nanos,revision FROM app_data_documents');
  const selected = rows.filter(row => APPLICATION_ROOTS.includes(row.document_path.toString('utf8').split('/')[0]) && (!unchangedOnly || Number(row.revision) === 0));
  if (!unchangedOnly && selected.length !== snapshot.documents.length) throw Error('APPLICATION_COUNT_MISMATCH');
  const byPath = new Map(snapshot.documents.map(doc => [doc.path, doc]));
  for (const row of selected) {
    const doc = byPath.get(row.document_path.toString('utf8'));
    if (!doc || JSON.stringify(canonicalFields(JSON.parse(row.fields_json))) !== JSON.stringify(canonicalFields(doc.fields)) ||
        String(row.create_seconds) !== String(doc.created.seconds) || Number(row.create_nanos) !== doc.created.nanoseconds ||
        String(row.update_seconds) !== String(doc.updated.seconds) || Number(row.update_nanos) !== doc.updated.nanoseconds) throw Error('APPLICATION_DOCUMENT_MISMATCH');
  }
  return selected.length;
}
export async function importApplicationSnapshot(db, snapshot, options = {}) {
  await assertDestination(db, options);
  await db.beginTransaction();
  try {
    const [[state]] = await db.query('SELECT * FROM app_data_state WHERE id=1 FOR UPDATE');
    if (state?.schema_version !== 1 || state.imported_at_utc) throw Error('APPLICATION_ALREADY_IMPORTED');
    const [[count]] = await db.query('SELECT COUNT(*) AS count FROM app_data_documents'); if (Number(count.count)) throw Error('APPLICATION_TARGET_NOT_EMPTY');
    let latest = timestampFromWire(snapshot.readTime);
    for (let offset = 0; offset < snapshot.documents.length; offset += 25) {
      const batch = snapshot.documents.slice(offset, offset + 25), values = [], indexes = [];
      for (const doc of batch) {
        const segments = doc.path.split('/'), collection = segments.slice(0, -1).join('/'), key = pathKey(doc.path), collectionKey = pathKey(collection);
        values.push([key, Buffer.from(doc.path), collectionKey, Buffer.from(segments.at(-1)), stableJson(doc.fields), String(doc.created.seconds), doc.created.nanoseconds, String(doc.updated.seconds), doc.updated.nanoseconds]);
        for (const field of QUERY_FIELDS) if (doc.fields[field]) { const sort = scalarKey(doc.fields[field]); if (sort) indexes.push([key, collectionKey, Buffer.from(field), sort]); }
        if (doc.updated.seconds > latest.seconds || doc.updated.seconds === latest.seconds && doc.updated.nanoseconds > latest.nanoseconds) latest = doc.updated;
      }
      await db.execute('INSERT INTO app_data_documents (document_key,document_path,collection_key,document_id,fields_json,create_seconds,create_nanos,update_seconds,update_nanos,revision) VALUES ' + batch.map(() => '(?,?,?,?,?,?,?,?,?,0)').join(','), values.flat());
      if (indexes.length) await db.execute('INSERT INTO app_data_fields (document_key,collection_key,field_name,sort_key) VALUES ' + indexes.map(() => '(?,?,?,?)').join(','), indexes.flat());
    }
    await verifyApplicationSnapshot(db, snapshot);
    await db.execute('UPDATE app_data_state SET project_id=?,database_id=?,snapshot_read_time=?,clock_seconds=?,clock_nanos=?,imported_at_utc=UTC_TIMESTAMP(6),revision=1 WHERE id=1', [snapshot.projectId, snapshot.databaseId, snapshot.readTime, String(latest.seconds), latest.nanoseconds]);
    await db.commit(); return snapshot.documents.length;
  } catch (failure) { await db.rollback(); throw failure; }
}

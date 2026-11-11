import { gunzipSync } from 'node:zlib';
import { Timestamp } from 'firebase-admin/firestore';
import { APPLICATION_ROOTS, DATA_JOURNAL_COLLECTION, DATA_JOURNAL_FORMAT, resolveServerTimestamps } from '../app/lib/applicationDataModel.mjs';
import { timestampFromWire } from '../app/lib/sqlValueCodec.mjs';
import { pathKey, validatePath } from '../app/lib/sqlDocumentQuery.mjs';

const fail = code => { throw Object.assign(Error(code), { code }); };
export const compareClock = (a, b) => Number(a.seconds) - Number(b.seconds) || Number(a.nanoseconds ?? a.nanos) - Number(b.nanoseconds ?? b.nanos);

export async function readApplicationJournal(native, { readTime, maximum = 5000 } = {}) {
  // A single fixed read time includes every earlier commit. Never page a moving
  // pending query while acknowledging entries; that could miss another writer.
  return native.runTransaction(async tx => {
    const snapshot = await tx.get(native.collection(DATA_JOURNAL_COLLECTION).where('pending', '==', true));
    if (snapshot.size > maximum) fail('JOURNAL_BACKLOG_TOO_LARGE');
    const entries = [];
    for (const header of snapshot.docs) {
      const data = header.data(); data.chunkCount = Number(data.chunkCount);
      if (data.format !== DATA_JOURNAL_FORMAT || data.operationId !== header.id || !Number.isInteger(data.chunkCount) || data.chunkCount < 1 || data.chunkCount > 15 || !/^[a-f0-9]{64}$/.test(data.payloadHash)) fail('INVALID_JOURNAL_HEADER');
      const parts = await tx.getAll(...Array.from({ length: data.chunkCount }, (_, i) => header.ref.collection('chunks').doc(String(i).padStart(3, '0'))));
      if (parts.some(part => !part.exists || !Buffer.isBuffer(part.get('data')))) fail('MISSING_JOURNAL_CHUNK');
      const compressed = Buffer.concat(parts.map(part => part.get('data')));
      if (compressed.length > 6000000) fail('JOURNAL_PAYLOAD_TOO_LARGE');
      const payload = gunzipSync(compressed, { maxOutputLength: 15000000 }).toString('utf8');
      if (pathKey(payload).toString('hex') !== data.payloadHash) fail('JOURNAL_HASH_MISMATCH');
      const changes = JSON.parse(payload);
      if (!Array.isArray(changes) || !changes.length || changes.length > 450 || new Set(changes.map(change => change.path)).size !== changes.length) fail('INVALID_JOURNAL_CHANGES');
      for (const change of changes) { validatePath(change.path); if (!APPLICATION_ROOTS.includes(change.path.split('/')[0]) || !change.deleted && !change.fields || change.deleted && change.fields) fail('INVALID_JOURNAL_CHANGE'); }
      if (!(data.recordedAt instanceof Timestamp)) fail('INVALID_JOURNAL_CLOCK');
      entries.push({ id: header.id, ref: header.ref, version: header.createTime, recordedAt: data.recordedAt, hash: data.payloadHash, compressed, changes });
    }
    return { readTime: snapshot.readTime, entries: entries.sort((a, b) => compareClock(a.version, b.version) || a.id.localeCompare(b.id)) };
  }, { readOnly: true, ...(readTime ? { readTime } : {}) });
}

export async function replayApplicationJournal(store, entries, { production = false } = {}) {
  const db = await store.pool.getConnection();
  let applied = 0, duplicate = 0, coveredBySnapshot = 0;
  try {
    const [[database]] = await db.query('SELECT DATABASE() AS db');
    if (database.db !== (production ? 'gamehouse_dashboard' : 'gamehouse_booking_state_test')) fail('UNEXPECTED_DATA_DATABASE');
    for (const entry of entries) {
      await db.beginTransaction();
      try {
        const [[state]] = await db.query('SELECT * FROM app_data_state WHERE id=1 FOR UPDATE');
        if (state?.schema_version !== 1 || !state.imported_at_utc || state.authority_ready) fail('NOT_A_STANDBY_DATABASE');
        if (state.project_id !== store.projectId) fail('SQL_PROJECT_MISMATCH');
        const [[existing]] = await db.execute('SELECT source_kind,payload_hash FROM app_data_changes WHERE operation_id=?', [entry.id]);
        if (existing) {
          if (existing.source_kind !== 'firestore' || existing.payload_hash.toString('hex') !== entry.hash) fail('JOURNAL_ID_CONFLICT');
          await db.commit(); duplicate++; continue;
        }
        const [[latest]] = await db.query("SELECT source_seconds,source_nanos FROM app_data_changes WHERE source_kind='firestore' ORDER BY source_seconds DESC,source_nanos DESC LIMIT 1");
        const snapshotTime = timestampFromWire(state.snapshot_read_time), covered = compareClock(entry.version, snapshotTime) <= 0;
        if (!covered && latest && compareClock(entry.version, { seconds: latest.source_seconds, nanos: latest.source_nanos }) < 0) fail('OUT_OF_ORDER_JOURNAL');
        const revision = BigInt(state.revision) + 1n, collections = new Set();
        if (!covered) for (const change of entry.changes) {
          const ref = store.doc(change.path), fields = change.deleted ? undefined : resolveServerTimestamps(change.fields, entry.recordedAt);
          const created = change.created ? timestampFromWire(change.created) : entry.version;
          await store._persist(db, ref, fields, created, entry.version, revision); collections.add(ref.parent.path);
        }
        for (const collection of collections) {
          await db.execute('INSERT IGNORE INTO app_data_collections (collection_key,revision) VALUES (?,0)', [pathKey(collection)]);
          await db.execute('UPDATE app_data_collections SET revision=revision+1 WHERE collection_key=?', [pathKey(collection)]);
        }
        await db.execute('INSERT INTO app_data_changes (operation_id,source_kind,source_seconds,source_nanos,payload_hash,payload_gzip,revision) VALUES (?,?,?,?,?,?,?)', [entry.id, 'firestore', String(entry.version.seconds), entry.version.nanoseconds, Buffer.from(entry.hash, 'hex'), entry.compressed, String(revision)]);
        const clock = compareClock(entry.version, { seconds: state.clock_seconds, nanos: state.clock_nanos }) > 0 ? entry.version : new Timestamp(Number(state.clock_seconds), Number(state.clock_nanos));
        await db.execute('UPDATE app_data_state SET revision=?,clock_seconds=?,clock_nanos=? WHERE id=1', [String(revision), String(clock.seconds), clock.nanoseconds]);
        await db.commit(); if (covered) coveredBySnapshot++; else applied++;
      } catch (cause) { await db.rollback(); throw cause; }
    }
    return { applied, duplicate, coveredBySnapshot };
  } finally { db.release(); }
}

export async function acknowledgeApplicationJournal(native, entries) {
  // Header/chunks remain available for audit and reconstruction. Updating the
  // header does not alter createTime, the ordering key used by the replay.
  for (let offset = 0; offset < entries.length; offset += 400) {
    const batch = native.batch(); for (const entry of entries.slice(offset, offset + 400)) batch.update(entry.ref, { pending: false }); await batch.commit();
  }
}

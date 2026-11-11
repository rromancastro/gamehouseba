import { randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { DATA_CONTROL_PATH } from '../app/lib/applicationDataModel.mjs';
import { stableJson, timestampWire } from '../app/lib/sqlValueCodec.mjs';
import { pathKey } from '../app/lib/sqlDocumentQuery.mjs';
import { readApplicationJournal, replayApplicationJournal, acknowledgeApplicationJournal } from './application-data-replay.mjs';
import { verifyApplicationReplica } from './application-data-verify.mjs';

const fail = code => { throw Object.assign(Error(code), { code }); };

// Call only after every legacy writer is fenced and the compatible instance is
// serving traffic. The production CLI enforces those operational prerequisites.
export async function handoffApplicationData(native, store, { production = false, verifyReplica = verifyApplicationReplica, maximumMs = 45000 } = {}) {
  const db = await store.pool.getConnection(), lock = 'gamehouse-application-authority', fenceId = randomUUID();
  let locked = false, fenced = false, enabled = false, started;
  const controlRef = native.doc(DATA_CONTROL_PATH);
  const deadline = () => { if (started && Date.now() - started > maximumMs) fail('HANDOFF_DEADLINE_EXCEEDED'); };
  try {
    if (!production && native.projectId !== 'demo-gamehouse-journal' || production && native.projectId !== 'game-house-5c6ee') fail('UNEXPECTED_HANDOFF_PROJECT');
    const [[database]] = await db.query('SELECT DATABASE() AS db');
    if (database.db !== (production ? 'gamehouse_dashboard' : 'gamehouse_booking_state_test')) fail('UNEXPECTED_DATA_DATABASE');
    const [[acquired]] = await db.execute('SELECT GET_LOCK(?,0) AS acquired', [lock]);
    if (Number(acquired.acquired) !== 1) fail('HANDOFF_ALREADY_RUNNING'); locked = true;
    const [[state]] = await db.query('SELECT * FROM app_data_state WHERE id=1');
    if (!state?.imported_at_utc || state.authority_ready || state.project_id !== native.projectId || state.project_id !== store.projectId) fail('HANDOFF_TARGET_NOT_STANDBY');
    if ((await controlRef.get()).get('authority') !== 'firestore') fail('HANDOFF_SOURCE_NOT_FIRESTORE');
    const initial = await readApplicationJournal(native);
    await replayApplicationJournal(store, initial.entries, { production });
    await verifyReplica(native, store.pool, { readTime: initial.readTime });
    // The control read in every compatible native write transaction fences all
    // earlier work atomically. A conflicting SDK transaction retries and routes
    // to SQL. New requests wait for authority_ready, preserving their payloads.
    fenced = true; started = Date.now();
    await native.runTransaction(async tx => {
      const control = await tx.get(controlRef);
      if (control.get('authority') !== 'firestore') fail('HANDOFF_AUTHORITY_CHANGED');
      tx.update(controlRef, { authority: 'mysql', fenceId });
    });
    // runTransaction returns the callback value, not its commit write time.
    const control = await controlRef.get();
    if (control.get('authority') !== 'mysql' || control.get('fenceId') !== fenceId) fail('HANDOFF_FENCE_UNVERIFIED');
    const tail = await readApplicationJournal(native, { readTime: control.updateTime }); deadline();
    const replay = await replayApplicationJournal(store, tail.entries, { production }); deadline();
    const verified = await verifyReplica(native, store.pool, { readTime: control.updateTime }); deadline();
    const latest = await controlRef.get();
    if (latest.get('authority') !== 'mysql' || latest.get('fenceId') !== fenceId || !latest.updateTime.isEqual(control.updateTime)) fail('HANDOFF_FENCE_CHANGED');
    const proof = stableJson({ fenceId, sourceReadTime: timestampWire(control.updateTime), documents: verified.documents }), proofId = 'authority-' + fenceId;
    await db.beginTransaction();
    try {
      const [[current]] = await db.query('SELECT * FROM app_data_state WHERE id=1 FOR UPDATE');
      if (current.authority_ready) fail('SQL_ALREADY_AUTHORITATIVE'); deadline();
      const revision = BigInt(current.revision) + 1n;
      await db.execute('INSERT INTO app_data_changes (operation_id,source_kind,source_seconds,source_nanos,payload_hash,payload_gzip,revision) VALUES (?,?,?,?,?,?,?)', [proofId, 'authority', String(control.updateTime.seconds), control.updateTime.nanoseconds, pathKey(proof), gzipSync(proof), String(revision)]);
      await db.execute('UPDATE app_data_state SET authority_ready=1,revision=? WHERE id=1', [String(revision)]);
      await db.commit(); enabled = true;
    } catch (cause) { await db.rollback(); throw cause; }
    let sourceAcknowledged = false;
    // Acknowledgement is bookkeeping after the handoff. Failure cannot undo SQL
    // authority or cause already completed payments/messages to run again.
    try { await acknowledgeApplicationJournal(native, tail.entries); sourceAcknowledged = true; } catch {}
    return { active: 'mysql', fenceId, readTime: timestampWire(control.updateTime), ...verified, replay, sourceAcknowledged, handoffMs: Date.now() - started };
  } catch (cause) {
    if (fenced && !enabled) {
      let state;
      try { [[state]] = await db.query('SELECT authority_ready FROM app_data_state WHERE id=1'); } catch { fail('HANDOFF_OUTCOME_REQUIRES_CHECK'); }
      if (state?.authority_ready !== 0) fail('HANDOFF_OUTCOME_REQUIRES_CHECK');
      await native.runTransaction(async tx => {
        const current = await tx.get(controlRef);
        if (current.get('authority') === 'firestore') return;
        if (current.get('authority') !== 'mysql' || current.get('fenceId') !== fenceId) fail('HANDOFF_OUTCOME_REQUIRES_CHECK');
        tx.update(controlRef, { authority: 'firestore', fenceId: null });
      });
    }
    throw cause;
  } finally {
    try { if (locked) await db.execute('SELECT RELEASE_LOCK(?)', [lock]); } finally { db.release(); }
  }
}

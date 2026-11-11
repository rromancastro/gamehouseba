import { APPLICATION_ROOTS, nativeFields } from '../app/lib/applicationDataModel.mjs';
import { canonicalFields } from './restore-firestore.mjs';

// Collections present in the imported snapshot and journal cover descendants,
// including subcollections whose parent document does not exist. This check is
// valid for handoff only after legacy SDK/IAM writers have been fenced.
export async function verifyApplicationReplica(native, pool, { readTime } = {}) {
  const [rows] = await pool.query('SELECT * FROM app_data_documents');
  if (rows.some(row => !APPLICATION_ROOTS.includes(row.document_path.toString('utf8').split('/')[0]))) throw Error('UNEXPECTED_APPLICATION_ROOT');
  const expected = new Map(rows.map(row => [row.document_path.toString('utf8'), row]));
  const collections = new Set([...APPLICATION_ROOTS, ...[...expected.keys()].map(path => path.split('/').slice(0, -1).join('/'))]);
  const canonical = fields => JSON.stringify(canonicalFields(fields));
  let documents = 0;
  await native.runTransaction(async tx => {
    for (const path of [...collections].sort()) {
      const snapshot = await tx.get(native.collection(path));
      for (const doc of snapshot.docs) {
        const target = expected.get(doc.ref.path);
        if (!target || canonical(nativeFields(doc)) !== canonical(JSON.parse(target.fields_json)) ||
            String(doc.createTime.seconds) !== String(target.create_seconds) || doc.createTime.nanoseconds !== Number(target.create_nanos) ||
            String(doc.updateTime.seconds) !== String(target.update_seconds) || doc.updateTime.nanoseconds !== Number(target.update_nanos)) throw Error('APPLICATION_REPLICA_MISMATCH');
        expected.delete(doc.ref.path); documents++;
      }
    }
  }, { readOnly: true, ...(readTime ? { readTime } : {}) });
  if (expected.size) throw Error('APPLICATION_REPLICA_EXTRA_DOCUMENTS');
  return { verified: true, documents, collections: collections.size };
}

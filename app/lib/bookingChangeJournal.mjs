import { randomUUID } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';

export const BOOKING_JOURNAL_COLLECTION = 'booking-change-journal';
export const BOOKING_JOURNAL_FORMAT = 'gamehouse-booking-changes-v1';
export const BOOKING_JOURNAL_ROOTS = Object.freeze([
  'reservas-admin-status', 'bookeo-booking-snapshots', 'bookeo-api-cache-meta',
  'whatsapp-booking-confirmations', 'whatsapp-booking-photos', 'whatsapp-automated-replies',
]);
export const isBookingJournalEnabled = () => process.env.BOOKING_CHANGE_JOURNAL_ENABLED === 'true';
const fail = code => { throw new Error(code); };

function pathFor(ref) {
  const segments = typeof ref?.path === 'string' ? ref.path.split('/') : [];
  if (segments.length !== 2 || !segments[1] || !BOOKING_JOURNAL_ROOTS.includes(segments[0])) fail('UNSUPPORTED_JOURNAL_PATH');
  return ref.path;
}
function clone(value) {
  if (value instanceof FieldValue && !value.isEqual(FieldValue.serverTimestamp())) fail('UNSUPPORTED_JOURNAL_TRANSFORM');
  if (value instanceof Date) return new Date(value.getTime());
  if (Buffer.isBuffer(value)) return Buffer.from(value);
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (Array.isArray(value)) return value.map(clone);
  if (value && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    return Object.fromEntries(Object.entries(value).map(([key, field]) => [key, clone(field)]));
  }
  // Firestore Timestamp, GeoPoint, DocumentReference and FieldValue are SDK
  // values. Let the SDK encode them, rather than converting them to JSON.
  return value;
}
function mergeOption(options) {
  if (options === undefined) return false;
  if (!options || Object.keys(options).length !== 1 || typeof options.merge !== 'boolean') fail('UNSUPPORTED_JOURNAL_SET_OPTIONS');
  return options.merge;
}
function journal(origin, operationId, changes) {
  if (typeof origin !== 'string' || !origin || origin.length > 100) fail('INVALID_JOURNAL_ORIGIN');
  return {
    format: BOOKING_JOURNAL_FORMAT, operationId, origin, pending: true,
    recordedAt: FieldValue.serverTimestamp(), mutationCount: changes.length,
    // Maps allow serverTimestamp transforms in mutation data. Firestore does
    // not permit those transforms inside arrays. Keep explicit ordinal keys.
    mutations: Object.fromEntries(changes.map((change, index) => [`m${String(index).padStart(4, '0')}`, change])),
  };
}

export function runBookingTransaction(db, execute, { origin = 'booking-state', ...transactionOptions } = {}) {
  if (!isBookingJournalEnabled() || db.migrationJournalManaged) return db.runTransaction(execute, transactionOptions);
  const operationId = randomUUID(), journalRef = db.collection(BOOKING_JOURNAL_COLLECTION).doc(operationId);
  return db.runTransaction(async native => {
    // Reinitialize for each SDK retry, but retain one operation ID per call.
    const changes = [];
    let wrapped;
    wrapped = new Proxy(native, {
      get(target, key) {
        if (key === 'set') return (ref, data, options) => {
          const path = pathFor(ref), merge = mergeOption(options), fields = clone(data);
          if (options === undefined) target.set(ref, fields); else target.set(ref, fields, { merge });
          changes.push({ kind: 'set', path, merge, data: fields }); return wrapped;
        };
        if (key === 'create') return (ref, data) => {
          const path = pathFor(ref), fields = clone(data);
          target.create(ref, fields); changes.push({ kind: 'create', path, data: fields }); return wrapped;
        };
        if (key === 'delete') return (ref, ...preconditions) => {
          const path = pathFor(ref); target.delete(ref, ...preconditions);
          changes.push({ kind: 'delete', path }); return wrapped;
        };
        if (key === 'update') return () => fail('UNSUPPORTED_JOURNAL_UPDATE');
        const value = Reflect.get(target, key, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    const result = await execute(wrapped);
    if (changes.length) {
      if (changes.length > 450) fail('JOURNAL_TRANSACTION_TOO_LARGE');
      // A failure here aborts business writes too. Never fall back to a source
      // write without its journal entry. No extra shared counter/lock document.
      native.create(journalRef, journal(origin, operationId, changes));
    }
    return result;
  }, transactionOptions);
}

export function setBookingDocument(db, ref, data, options, origin = 'booking-state') {
  if (!isBookingJournalEnabled()) return options === undefined ? ref.set(data) : ref.set(data, options);
  return runBookingTransaction(db, transaction => {
    if (options === undefined) transaction.set(ref, data); else transaction.set(ref, data, options);
  }, { origin });
}
export function deleteBookingDocument(db, ref, origin = 'booking-state') {
  if (!isBookingJournalEnabled()) return ref.delete();
  return runBookingTransaction(db, transaction => { transaction.delete(ref); }, { origin });
}

export async function commitBookingMutations(db, mutations, origin = 'booking-state') {
  if (!Array.isArray(mutations) || mutations.some(m => !m || !['set', 'create', 'delete'].includes(m.kind))) fail('INVALID_JOURNAL_MUTATIONS');
  // Leave room for the journal document and its transforms in each commit.
  for (let offset = 0; offset < mutations.length; offset += 450) {
    const chunk = mutations.slice(offset, offset + 450);
    const apply = writer => {
      for (const mutation of chunk) {
        if (mutation.kind === 'delete') writer.delete(mutation.ref);
        else if (mutation.kind === 'create') writer.create(mutation.ref, mutation.data);
        else if (mutation.options === undefined) writer.set(mutation.ref, mutation.data);
        else writer.set(mutation.ref, mutation.data, mutation.options);
      }
    };
    if (isBookingJournalEnabled()) await runBookingTransaction(db, apply, { origin });
    else { const batch = db.batch(); apply(batch); await batch.commit(); }
  }
}

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { canonicalFields } from './restore-firestore.mjs';
import { verifySnapshot } from './backup-firestore.mjs';
import { BOOKING_JOURNAL_FORMAT, BOOKING_JOURNAL_ROOTS, BOOKING_JOURNAL_COLLECTION } from '../app/lib/bookingChangeJournal.mjs';

export const BOOKING_MIRROR_ROOTS = Object.freeze([...BOOKING_JOURNAL_ROOTS, 'whatsapp-chat-meta', 'whatsapp-chats'].sort());
const fail = code => { throw new Error(code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const sha256 = value => createHash('sha256').update(value).digest();
export function losslessJson(value) {
  if (typeof value === 'number') { if (!Number.isFinite(value)) fail('INVALID_JSON_NUMBER'); return Object.is(value, -0) ? '-0' : String(value); }
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + Array.from(value, item => losslessJson(item)).join(',') + ']';
  if (!object(value)) fail('INVALID_JSON_VALUE');
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + losslessJson(value[key])).join(',') + '}';
}
export function fieldsJson(fields) { canonicalFields(fields); return losslessJson(fields); }
export function fieldsEqual(a, b) { return JSON.stringify(canonicalFields(a)) === JSON.stringify(canonicalFields(b)); }
export function version(value) {
  const match = typeof value === 'string' && value.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/);
  if (!match) fail('INVALID_SOURCE_VERSION');
  const seconds = Date.parse(match[1] + 'Z') / 1000;
  if (!Number.isSafeInteger(seconds) || new Date(seconds * 1000).toISOString().slice(0, 19) !== match[1]) fail('INVALID_SOURCE_VERSION');
  return { seconds: String(seconds), nanos: Number((match[2] || '').padEnd(9, '0')) };
}
export function compareVersion(a, b) {
  const left = typeof a === 'string' ? version(a) : a, right = typeof b === 'string' ? version(b) : b;
  return BigInt(left.seconds) < BigInt(right.seconds) ? -1 : BigInt(left.seconds) > BigInt(right.seconds) ? 1 : Math.sign(Number(left.nanos) - Number(right.nanos));
}
export function validMirrorPath(value) {
  if (typeof value !== 'string' || Buffer.byteLength(value) > 6144) return false;
  const segments = value.split('/');
  return segments.length >= 2 && segments.length % 2 === 0 && BOOKING_MIRROR_ROOTS.includes(segments[0]) &&
    segments.every(segment => segment && segment !== '.' && segment !== '..' && Buffer.byteLength(segment) <= 1500);
}
// Firestore merge:true recursively merges nonempty maps. Empty maps replace the
// old map; arrays/scalars replace the field. Dots in names are literal here.
export function mergeFields(previous, patch) {
  canonicalFields(previous); canonicalFields(patch);
  const result = new Map(Object.entries(previous));
  for (const [key, value] of Object.entries(patch)) {
    const fields = value.mapValue?.fields || {};
    if (value.mapValue && Object.keys(fields).length) result.set(key, { mapValue: { fields: mergeFields(result.get(key)?.mapValue?.fields || {}, fields) } });
    else result.set(key, value);
  }
  return Object.fromEntries(result);
}
export async function loadBookingMirrorSnapshot(directory) {
  const manifest = await verifySnapshot(directory);
  if (manifest.scope && losslessJson(manifest.scope.rootCollections.slice().sort()) !== losslessJson(BOOKING_MIRROR_ROOTS)) fail('INCOMPLETE_BOOKING_SCOPE');
  version(manifest.readTime);
  const root = `projects/${manifest.projectId}/databases/${manifest.databaseId}/documents/`, documents = [];
  for (const entry of manifest.pages.filter(p => p.kind === 'documents')) {
    const raw = await readFile(path.join(directory, entry.file), 'utf8');
    if (!sha256(raw).equals(Buffer.from(entry.sha256, 'hex'))) fail('BACKUP_CHANGED');
    for (const doc of JSON.parse(raw).documents || []) {
      if (!doc.name.startsWith(root)) fail('INVALID_SOURCE_DOCUMENT');
      const relative = doc.name.slice(root.length);
      if (!BOOKING_MIRROR_ROOTS.includes(relative.split('/')[0])) continue;
      if (!validMirrorPath(relative)) fail('INVALID_SOURCE_PATH');
      if (!Object.hasOwn(doc, 'fields') && !doc.createTime && !doc.updateTime) continue; // Missing parent, not an empty document.
      version(doc.createTime); version(doc.updateTime);
      if (compareVersion(doc.updateTime, manifest.readTime) > 0) fail('DOCUMENT_AFTER_SNAPSHOT');
      const fields = doc.fields || {}; fieldsJson(fields);
      documents.push({ path: relative, fields, createTime: doc.createTime, updateTime: doc.updateTime });
    }
  }
  if (new Set(documents.map(doc => doc.path)).size !== documents.length) fail('DUPLICATE_SOURCE_PATH');
  return { projectId: manifest.projectId, databaseId: manifest.databaseId, readTime: manifest.readTime, roots: [...BOOKING_MIRROR_ROOTS], documents };
}
export function parseJournalDocument(doc, projectId, databaseId = '(default)') {
  const prefix = `projects/${projectId}/databases/${databaseId}/documents/${BOOKING_JOURNAL_COLLECTION}/`;
  if (!object(doc) || typeof doc.name !== 'string' || !doc.name.startsWith(prefix)) fail('INVALID_JOURNAL_DOCUMENT');
  const id = doc.name.slice(prefix.length), f = doc.fields || {};
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id) || f.operationId?.stringValue !== id ||
      f.format?.stringValue !== BOOKING_JOURNAL_FORMAT || typeof f.pending?.booleanValue !== 'boolean' ||
      typeof f.origin?.stringValue !== 'string' || !f.origin.stringValue || f.origin.stringValue.length > 100) fail('INVALID_JOURNAL_DOCUMENT');
  version(doc.createTime); version(f.recordedAt?.timestampValue);
  if (typeof f.mutationCount?.integerValue !== 'string' || !/^[1-9]\d{0,2}$/.test(f.mutationCount.integerValue)) fail('INVALID_JOURNAL_MUTATIONS');
  const count = Number(f.mutationCount.integerValue), fields = f.mutations?.mapValue?.fields;
  if (!Number.isInteger(count) || count < 1 || count > 450 || !object(fields) || Object.keys(fields).length !== count) fail('INVALID_JOURNAL_MUTATIONS');
  const mutations = Array.from({ length: count }, (_, index) => {
    const row = fields[`m${String(index).padStart(4, '0')}`]?.mapValue?.fields;
    const kind = row?.kind?.stringValue, relative = row?.path?.stringValue;
    if (!['set', 'create', 'delete'].includes(kind) || !validMirrorPath(relative) || relative.split('/').length !== 2) fail('INVALID_JOURNAL_MUTATION');
    const keys = kind === 'delete' ? ['kind', 'path'] : kind === 'create' ? ['data', 'kind', 'path'] : ['data', 'kind', 'merge', 'path'];
    if (Object.keys(row).sort().join(',') !== keys.join(',')) fail('INVALID_JOURNAL_MUTATION');
    if (kind === 'delete') return { kind, path: relative };
    if (!object(row.data?.mapValue) || kind === 'set' && typeof row.merge?.booleanValue !== 'boolean') fail('INVALID_JOURNAL_MUTATION');
    const data = row.data.mapValue.fields || {}; fieldsJson(data);
    return { kind, path: relative, ...(kind === 'set' ? { merge: row.merge.booleanValue } : {}), data };
  });
  const payload = { id, sourceVersion: doc.createTime, origin: f.origin.stringValue, mutations };
  const canonical = { ...payload, sourceVersion: version(payload.sourceVersion), mutations: mutations.map(m => m.data ? { ...m, data: canonicalFields(m.data) } : m) };
  return { ...payload, hash: sha256(losslessJson(canonical)), json: losslessJson(payload) };
}

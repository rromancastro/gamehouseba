import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifySnapshot } from './backup-firestore.mjs';

export const RESTORE_PROJECT = 'demo-gamehouse-restore';
const DATABASE = `projects/${RESTORE_PROJECT}/databases/(default)`;
const ROOT = `${DATABASE}/documents`;
class RestoreError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const fail = code => { throw new RestoreError(code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const identifier = value => typeof value === 'string' && value !== '' && !value.includes('/') && value !== '.' && value !== '..';
const isDocument = value => object(value) && (Object.hasOwn(value, 'fields') || value.createTime || value.updateTime);
const digest = raw => createHash('sha256').update(raw).digest('hex');
const parse = raw => {
  try {
    // ProtoJSON accepts numeric strings for doubles. Preserve the signed zero
    // before JSON.stringify would turn it into positive zero, including GeoPoint.
    return JSON.parse(raw, (_key, value) => Object.is(value, -0) ? '-0' : value);
  } catch { fail('INVALID_JSON'); }
};
const resourcePath = resource => resource.split('/').map(encodeURIComponent).join('/');
const documentName = value => typeof value === 'string' && value.startsWith(ROOT + '/') &&
  value.slice(ROOT.length + 1).split('/').length % 2 === 0 &&
  value.slice(ROOT.length + 1).split('/').every(identifier);

export function validateEmulator(endpoint) {
  // A literal IPv4 loopback address prevents DNS, proxy credentials, alternative
  // IP representations and an accidental production host from entering this tool.
  if (typeof endpoint !== 'string' || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(endpoint)) fail('LOCAL_EMULATOR_REQUIRED');
  const port = Number(endpoint.slice(endpoint.lastIndexOf(':') + 1));
  if (port > 65535) fail('LOCAL_EMULATOR_REQUIRED');
  return endpoint;
}

export function createEmulatorRequest(endpoint, fetchImpl = globalThis.fetch) {
  validateEmulator(endpoint);
  return async ({ kind, parent = ROOT, collectionId, pageToken, writes }) => {
    let route, method = 'GET', body;
    if (kind === 'probe') route = `/emulator/v1/projects/${RESTORE_PROJECT}:ruleCoverage`;
    else if (kind === 'commit') {
      if (!Array.isArray(writes) || !writes.length || writes.length > 100 || writes.some(write =>
        !object(write) || Object.keys(write).sort().join(',') !== 'currentDocument,update' ||
        !object(write.update) || !documentName(write.update.name) ||
        Object.keys(write.currentDocument || {}).join(',') !== 'exists' || write.currentDocument.exists !== false)) fail('INVALID_WRITES');
      route = `/v1/${resourcePath(ROOT)}:commit`;
      method = 'POST'; body = { writes };
    } else {
      if (!(parent === ROOT || documentName(parent)) || (pageToken !== undefined && (typeof pageToken !== 'string' || !pageToken))) fail('INVALID_CONTEXT');
      if (kind === 'collections') {
        route = `/v1/${resourcePath(parent)}:listCollectionIds`;
        method = 'POST'; body = { pageSize: 500, ...(pageToken ? { pageToken } : {}) };
      } else if (kind === 'documents' && identifier(collectionId)) {
        const query = new URLSearchParams({ pageSize: '500', showMissing: 'true', ...(pageToken ? { pageToken } : {}) });
        route = `/v1/${resourcePath(parent)}/${encodeURIComponent(collectionId)}?${query}`;
      } else fail('INVALID_CONTEXT');
    }
    const response = await fetchImpl(endpoint + route, {
      // The Firestore server SDK uses this fixed emulator-only marker for admin
      // operations such as listing collections. It is not a Google credential.
      method, headers: { Authorization: 'Bearer owner', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: 'error', signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) { await response.body?.cancel(); fail('EMULATOR_REQUEST_FAILED'); }
    const result = parse(await response.text());
    if (!object(result) || result.error) fail('EMULATOR_REQUEST_FAILED');
    return result;
  };
}

function numberKey(value) {
  if (!(typeof value === 'number' || typeof value === 'string' && value !== '')) fail('INVALID_VALUE');
  const number = Number(value);
  if (Number.isNaN(number)) {
    if (value !== 'NaN') fail('INVALID_VALUE');
    return 'NaN';
  }
  return Object.is(number, -0) ? '-0' : String(number);
}
function timestampKey(value) {
  const match = typeof value === 'string' && value.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?(Z|[+-]\d\d:\d\d)$/);
  if (!match) fail('INVALID_VALUE');
  const seconds = Date.parse(match[1] + match[3]) / 1000;
  if (!Number.isSafeInteger(seconds)) fail('INVALID_VALUE');
  return [String(seconds), (match[2] || '').padEnd(9, '0')];
}
const sorted = entries => entries.sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
export function canonicalFields(fields) {
  if (!object(fields)) fail('INVALID_VALUE');
  return sorted(Object.entries(fields).map(([key, value]) => [key, canonicalValue(value)]));
}
function canonicalValue(value) {
  if (!object(value) || Object.keys(value).length !== 1) fail('INVALID_VALUE');
  const [kind, data] = Object.entries(value)[0];
  switch (kind) {
    case 'nullValue':
      if (![null, 'NULL_VALUE', 0].includes(data)) fail('INVALID_VALUE');
      return [kind];
    case 'booleanValue':
      if (typeof data !== 'boolean') fail('INVALID_VALUE');
      return [kind, data];
    case 'stringValue': case 'referenceValue':
      if (typeof data !== 'string') fail('INVALID_VALUE');
      return [kind, data];
    case 'integerValue': {
      if (typeof data !== 'string' || !/^-?\d+$/.test(data)) fail('INVALID_VALUE');
      const integer = BigInt(data);
      if (integer < -9223372036854775808n || integer > 9223372036854775807n) fail('INVALID_VALUE');
      return [kind, String(integer)];
    }
    case 'doubleValue': return [kind, numberKey(data)];
    case 'timestampValue': return [kind, ...timestampKey(data)];
    case 'bytesValue':
      if (typeof data !== 'string' || !/^[A-Za-z0-9+/_-]*={0,2}$/.test(data)) fail('INVALID_VALUE');
      return [kind, Buffer.from(data, 'base64').toString('base64')];
    case 'geoPointValue':
      if (!object(data)) fail('INVALID_VALUE');
      return [kind, numberKey(data.latitude ?? 0), numberKey(data.longitude ?? 0)];
    case 'arrayValue':
      if (!object(data) || data.values !== undefined && !Array.isArray(data.values)) fail('INVALID_VALUE');
      return [kind, (data.values || []).map(canonicalValue)];
    case 'mapValue':
      if (!object(data)) fail('INVALID_VALUE');
      return [kind, canonicalFields(data.fields || {})];
    default: fail('INVALID_VALUE');
  }
}
function remapValue(value, sourceRoot) {
  // Recurse through typed values only: a customer's plain string that resembles
  // a resource name must remain unchanged.
  if (!object(value)) fail('INVALID_VALUE');
  if (typeof value.referenceValue === 'string' && value.referenceValue.startsWith(sourceRoot + '/')) {
    return { ...value, referenceValue: ROOT + value.referenceValue.slice(sourceRoot.length) };
  }
  if (value.mapValue) return { mapValue: { ...value.mapValue, fields: remapFields(value.mapValue.fields || {}, sourceRoot) } };
  if (value.arrayValue) return { arrayValue: { ...value.arrayValue, values: (value.arrayValue.values || []).map(item => remapValue(item, sourceRoot)) } };
  return value;
}
function remapFields(fields, sourceRoot) {
  if (!object(fields)) fail('INVALID_VALUE');
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, remapValue(value, sourceRoot)]));
}

async function loadDocuments(directory, manifest) {
  const sourceRoot = `projects/${manifest.projectId}/databases/${manifest.databaseId}/documents`;
  const documents = [], missing = new Set();
  for (const entry of manifest.pages.filter(page => page.kind === 'documents')) {
    const raw = await readFile(path.join(directory, entry.file), 'utf8');
    // Verify again while loading, before any HTTP request. Do not restore changed
    // bytes between the initial integrity pass and preparing the writes.
    if (digest(raw) !== entry.sha256 || Buffer.byteLength(raw) !== entry.bytes) fail('BACKUP_CHANGED');
    for (const document of parse(raw).documents || []) {
      const name = ROOT + document.name.slice(sourceRoot.length);
      if (!documentName(name)) fail('INVALID_DOCUMENT');
      if (!isDocument(document)) { missing.add(name); continue; }
      const fields = remapFields(document.fields || {}, sourceRoot);
      const expected = canonicalFields(fields); // Validate every value before writes.
      documents.push({ name, fields, expected });
    }
  }
  if (documents.length !== manifest.totals.documents || missing.size !== manifest.totals.missingDocuments) fail('COUNT_MISMATCH');
  return { documents, missing };
}

async function verifyDestination(request, documents, missing) {
  const expected = new Map(documents.map(document => [document.name, JSON.stringify(document.expected)]));
  const missingExpected = new Set(missing), seen = new Set(), parents = [ROOT];
  let verified = 0, missingVerified = 0;
  async function pages(context, consume) {
    let pageToken;
    const tokens = new Set();
    do {
      const body = await request({ ...context, ...(pageToken ? { pageToken } : {}) });
      if (!object(body) || body.error) fail('INVALID_RESPONSE');
      await consume(body);
      pageToken = body.nextPageToken;
      if (pageToken !== undefined && (typeof pageToken !== 'string' || !pageToken || tokens.has(pageToken))) fail('INVALID_PAGINATION');
      if (pageToken) tokens.add(pageToken);
    } while (pageToken);
  }
  async function parentCollections(parent) {
    const collections = new Set();
    await pages({ kind: 'collections', parent }, async body => {
      if (body.collectionIds !== undefined && !Array.isArray(body.collectionIds)) fail('INVALID_RESPONSE');
      for (const collectionId of body.collectionIds || []) {
        if (!identifier(collectionId) || collections.has(collectionId)) fail('INVALID_RESPONSE');
        collections.add(collectionId);
        await pages({ kind: 'documents', parent, collectionId }, async data => {
          if (data.documents !== undefined && !Array.isArray(data.documents)) fail('INVALID_RESPONSE');
          for (const document of data.documents || []) {
            if (!object(document) || !documentName(document.name) ||
                !document.name.startsWith(`${parent}/${collectionId}/`) ||
                !identifier(document.name.slice(`${parent}/${collectionId}/`.length)) || seen.has(document.name)) fail('RESTORE_MISMATCH');
            seen.add(document.name); parents.push(document.name);
            if (isDocument(document)) {
              if (!expected.has(document.name) || expected.get(document.name) !== JSON.stringify(canonicalFields(document.fields || {}))) fail('RESTORE_MISMATCH');
              expected.delete(document.name); verified++;
            } else {
              if (!missingExpected.delete(document.name)) fail('RESTORE_MISMATCH');
              missingVerified++;
            }
          }
        });
      }
    });
  }
  for (let cursor = 0; cursor < parents.length;) {
    const batch = parents.slice(cursor, cursor + 8);
    cursor += batch.length;
    const settled = await Promise.allSettled(batch.map(parentCollections));
    const failure = settled.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
  }
  if (expected.size || missingExpected.size) fail('RESTORE_MISMATCH');
  return { verified, missingVerified };
}

export async function restoreSnapshot({ directory, emulator, request }) {
  validateEmulator(emulator);
  // Neither this script nor its dependency loads environment files, credentials,
  // business workflows, Firebase clients or a production storage connection.
  const manifest = await verifySnapshot(directory);
  const { documents, missing } = await loadDocuments(directory, manifest);
  request ||= createEmulatorRequest(emulator);
  const probe = await request({ kind: 'probe' });
  if (!object(probe) || probe.error) fail('EMULATOR_NOT_CONFIRMED');
  const initial = await request({ kind: 'collections', parent: ROOT });
  if (!object(initial) || initial.error || initial.collectionIds !== undefined && !Array.isArray(initial.collectionIds)) fail('INVALID_RESPONSE');
  if (initial.collectionIds?.length || initial.nextPageToken) fail('DESTINATION_NOT_EMPTY');
  for (let index = 0; index < documents.length; index += 100) {
    const writes = documents.slice(index, index + 100).map(({ name, fields }) => ({ update: { name, fields }, currentDocument: { exists: false } }));
    const result = await request({ kind: 'commit', writes });
    if (!object(result) || result.error || !Array.isArray(result.writeResults) || result.writeResults.length !== writes.length) fail('COMMIT_FAILED');
  }
  const { verified, missingVerified } = await verifyDestination(request, documents, missing);
  return { restored: documents.length, verified, missingParents: missingVerified, sourceReadTime: manifest.readTime, projectId: RESTORE_PROJECT };
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Restaurar y comparar solo en emulador local vacío:\nnode scripts/restore-firestore.mjs RUTA --emulator http://127.0.0.1:8085\nDestino fijo: demo-gamehouse-restore/(default). Sin credenciales, borrados ni envíos.');
    return;
  }
  if (args.length !== 3 || args[1] !== '--emulator') fail('INVALID_ARGUMENTS');
  console.log(JSON.stringify(await restoreSnapshot({ directory: args[0], emulator: args[2] })));
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    console.error('No se pudo completar la restauración de prueba (' + (error instanceof RestoreError ? error.code : 'RESTORE_FAILED') + ').');
    process.exitCode = 1;
  });
}

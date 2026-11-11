import { mkdir, open, readFile, lstat } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FORMAT = 'gamehouse-firestore-rest-backup';
class BackupError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const fail = code => { throw new BackupError(code); };
const digest = raw => createHash('sha256').update(raw).digest('hex');
const identifier = value => typeof value === 'string' && value.length > 0 && !value.includes('/') && value !== '.' && value !== '..';
const rootName = (projectId, databaseId) => {
  if (!identifier(projectId) || !identifier(databaseId)) fail('INVALID_DATABASE');
  return `projects/${projectId}/databases/${databaseId}/documents`;
};
function normalizeScope(value) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || !value.length || value.some(id => !identifier(id)) || new Set(value).size !== value.length) fail('INVALID_SCOPE');
  return [...value].sort();
}
function parse(raw) {
  if (typeof raw !== 'string') fail('INVALID_PAGE');
  let value;
  try { value = JSON.parse(raw); } catch { fail('INVALID_PAGE'); }
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.error) fail('INVALID_PAGE');
  return value;
}
async function writeExclusive(file, raw) {
  const handle = await open(file, 'wx', 0o600);
  try { await handle.writeFile(raw); await handle.sync(); }
  finally { await handle.close(); }
}
async function tokenWithinTimeout(credential) {
  let timer;
  try {
    return await Promise.race([credential.getAccessToken(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new BackupError('AUTH_TIMEOUT')), 30000);
    })]);
  } finally { clearTimeout(timer); }
}

// Parse only envelopes and resource names. Raw REST field values are never
// reserialized: this preserves int64, nanoseconds, references and special doubles.
function inspector(root, rootCollections) {
  const groups = new Map(), collections = new Set(), documents = new Set();
  const listedCollections = new Set(), scope = rootCollections && new Set(rootCollections);
  const parents = new Set([root]);
  const totals = { documents: 0, missingDocuments: 0, collections: 0, pages: 0 };
  const key = ({ kind, parent, collectionId }) => JSON.stringify([kind, parent, collectionId || '']);
  function page(context, raw) {
    const { kind, parent, collectionId, pageToken } = context;
    if (!['collections', 'documents'].includes(kind) || typeof parent !== 'string' ||
        !(parent === root || (parent.startsWith(root + '/') && (parent.slice(root.length + 1).split('/').length % 2 === 0))) ||
        (kind === 'documents' ? !identifier(collectionId) : collectionId !== undefined) ||
        (pageToken !== undefined && (typeof pageToken !== 'string' || !pageToken))) fail('INVALID_CONTEXT');
    const groupKey = key(context), previous = groups.get(groupKey);
    if ((previous && (!previous.next || previous.next !== pageToken)) || (!previous && pageToken !== undefined)) fail('INVALID_PAGINATION');
    const body = parse(raw), next = body.nextPageToken || undefined;
    if (next !== undefined && typeof next !== 'string') fail('INVALID_PAGINATION');
    const tokens = previous?.tokens || new Set();
    if (next && tokens.has(next)) fail('INVALID_PAGINATION');
    if (next) tokens.add(next);
    groups.set(groupKey, { next, tokens });
    const values = body[kind === 'collections' ? 'collectionIds' : 'documents'] ?? [];
    if (!Array.isArray(values)) fail('INVALID_PAGE');
    let count = 0, missingCount = 0;
    for (const value of values) {
      if (kind === 'collections') {
        if (!identifier(value)) fail('INVALID_COLLECTION');
        const name = `${parent}/${value}`;
        if (listedCollections.has(name)) fail('DUPLICATE_COLLECTION');
        listedCollections.add(name);
        if (parent === root && scope && !scope.has(value)) continue;
        collections.add(name); totals.collections++;
      } else {
        const prefix = `${parent}/${collectionId}/`;
        if (!value || typeof value !== 'object' || typeof value.name !== 'string' ||
            !value.name.startsWith(prefix) || !identifier(value.name.slice(prefix.length))) fail('INVALID_DOCUMENT');
        if (documents.has(value.name)) fail('DUPLICATE_DOCUMENT');
        documents.add(value.name); parents.add(value.name);
        if (Object.hasOwn(value, 'fields') || value.createTime || value.updateTime) { totals.documents++; count++; }
        else { totals.missingDocuments++; missingCount++; }
      }
    }
    totals.pages++;
    return { body, next, count, missingCount, collectionCount: kind === 'collections' ? values.length : 0 };
  }
  function finish() {
    for (const state of groups.values()) if (state.next) fail('INCOMPLETE_PAGINATION');
    for (const parent of parents) if (!groups.has(key({ kind: 'collections', parent }))) fail('INCOMPLETE_TREE');
    for (const name of collections) {
      const slash = name.lastIndexOf('/');
      if (!groups.has(key({ kind: 'documents', parent: name.slice(0, slash), collectionId: name.slice(slash + 1) }))) fail('INCOMPLETE_TREE');
    }
    for (const encoded of groups.keys()) {
      const [kind, parent, collectionId] = JSON.parse(encoded);
      if (kind === 'collections' ? !parents.has(parent) : !collections.has(`${parent}/${collectionId}`)) fail('UNEXPECTED_PAGE');
    }
    return { ...totals };
  }
  return { page, finish, totals };
}

export async function exportSnapshot({ directory, projectId, databaseId = '(default)', readTime, request, maxDocuments = 20000, rootCollections }) {
  const root = rootName(projectId, databaseId);
  const scope = normalizeScope(rootCollections);
  if (!directory || typeof request !== 'function' || typeof readTime !== 'string' || !Number.isFinite(Date.parse(readTime)) ||
      !Number.isSafeInteger(maxDocuments) || maxDocuments < 1) fail('INVALID_OPTIONS');
  // An interrupted export remains private and has no completed manifest. Never
  // reuse its directory: an existing successful or partial export is immutable.
  await mkdir(directory, { mode: 0o700 });
  const manifest = { format: FORMAT, version: scope ? 2 : 1, ...(scope ? { scope: { rootCollections: scope } } : {}), complete: true, projectId, databaseId, readTime,
    consistency: 'fixed-read-time', startedAt: new Date().toISOString(), pages: [] };
  const inspect = inspector(root, scope);
  let nextPageNumber = 1;
  const pendingParents = [root];
  async function pages(context, consume) {
    let pageToken;
    do {
      const query = { ...context, ...(pageToken ? { pageToken } : {}), readTime };
      const raw = await request(query), checked = inspect.page(query, raw);
      if (inspect.totals.documents + inspect.totals.missingDocuments > maxDocuments) fail('DOCUMENT_LIMIT');
      const file = `page-${String(nextPageNumber++).padStart(6, '0')}.json`;
      await writeExclusive(path.join(directory, file), raw);
      manifest.pages.push({ file, ...query, bytes: Buffer.byteLength(raw), sha256: digest(raw),
        documentCount: checked.count, missingDocumentCount: checked.missingCount, collectionCount: checked.collectionCount });
      await consume(checked.body);
      pageToken = checked.next;
    } while (pageToken);
  }
  async function parentCollections(parent) {
    await pages({ kind: 'collections', parent }, async body => {
      for (const collectionId of body.collectionIds || []) {
        if (parent === root && scope && !scope.includes(collectionId)) continue;
        await pages({ kind: 'documents', parent, collectionId }, async data => {
          // showMissing includes parents without data; their children still exist.
          for (const document of data.documents || []) pendingParents.push(document.name);
        });
      }
    });
  }
  // Bounded parallel discovery keeps thousands of leaf documents practical.
  // Each collection's pagination is sequential. Settle the entire active batch
  // before propagating failure so no worker can write after this function exits.
  for (let cursor = 0; cursor < pendingParents.length;) {
    const batch = pendingParents.slice(cursor, cursor + 8);
    cursor += batch.length;
    const settled = await Promise.allSettled(batch.map(parentCollections));
    const failed = settled.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
  }
  manifest.totals = inspect.finish();
  manifest.finishedAt = new Date().toISOString();
  await writeExclusive(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

export async function verifySnapshot(directory) {
  const manifest = parse(await readFile(path.join(directory, 'manifest.json'), 'utf8'));
  if (manifest.format !== FORMAT || ![1, 2].includes(manifest.version) || manifest.complete !== true ||
      manifest.consistency !== 'fixed-read-time' || typeof manifest.readTime !== 'string' || !Number.isFinite(Date.parse(manifest.readTime)) ||
      !Array.isArray(manifest.pages) || !manifest.totals) fail('INVALID_MANIFEST');
  if (manifest.version === 1 && manifest.scope !== undefined || manifest.version === 2 && (!manifest.scope || Object.keys(manifest.scope).join(',') !== 'rootCollections' || !Array.isArray(manifest.scope.rootCollections))) fail('INVALID_MANIFEST');
  const scope = manifest.version === 2 ? normalizeScope(manifest.scope.rootCollections) : undefined;
  const inspect = inspector(rootName(manifest.projectId, manifest.databaseId), scope), files = new Set();
  for (const entry of manifest.pages) {
    if (!entry || !/^page-\d{6}\.json$/.test(entry.file) || files.has(entry.file) || entry.readTime !== manifest.readTime) fail('INVALID_MANIFEST');
    files.add(entry.file);
    const file = path.join(directory, entry.file), info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink()) fail('INVALID_FILE');
    const raw = await readFile(file, 'utf8');
    if (Buffer.byteLength(raw) !== entry.bytes || digest(raw) !== entry.sha256) fail('CHECKSUM_MISMATCH');
    const checked = inspect.page(entry, raw);
    if (checked.count !== entry.documentCount || checked.missingCount !== entry.missingDocumentCount ||
        checked.collectionCount !== entry.collectionCount) fail('COUNT_MISMATCH');
  }
  const totals = inspect.finish();
  for (const [key, count] of Object.entries(totals)) if (manifest.totals[key] !== count) fail('COUNT_MISMATCH');
  return manifest;
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Exportar: node scripts/backup-firestore.mjs\nExportar un módulo: node scripts/backup-firestore.mjs --collections precios,codigos_descuentos,site-settings\nVerificar sin red: node scripts/backup-firestore.mjs --verify RUTA\nCopia privada en .env.backups; datos y subcolecciones a un instante fijo, sin escribir Firestore.');
    return;
  }
  if (args.length === 2 && args[0] === '--verify') {
    const manifest = await verifySnapshot(args[1]);
    console.log(JSON.stringify({ verified: true, readTime: manifest.readTime, totals: manifest.totals, ...(manifest.scope ? { scope: manifest.scope } : {}) }));
    return;
  }
  let rootCollections;
  if (args.length === 2 && args[0] === '--collections') rootCollections = normalizeScope(args[1].split(','));
  else if (args.length) fail('INVALID_ARGUMENTS');
  const [{ default: nextEnv }, { cert }] = await Promise.all([import('@next/env'), import('firebase-admin/app')]);
  nextEnv.loadEnvConfig(process.cwd(), undefined, { info() {}, error() {} });
  let account;
  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    try { account = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY); } catch { fail('INVALID_CREDENTIALS'); }
  } else {
    account = { projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n') };
  }
  const projectId = account.project_id || account.projectId, databaseId = '(default)';
  const root = rootName(projectId, databaseId), credential = cert(account);
  async function responseFor({ kind, parent, collectionId, pageToken, readTime, pageSize }) {
    const resource = parent.split('/').map(encodeURIComponent).join('/');
    const url = new URL(`https://firestore.googleapis.com/v1/${resource}${kind === 'collections' ? ':listCollectionIds' : '/' + encodeURIComponent(collectionId)}`);
    const token = await tokenWithinTimeout(credential);
    const headers = { Authorization: `Bearer ${token.access_token}` };
    let options;
    if (kind === 'collections') {
      headers['Content-Type'] = 'application/json';
      options = { method: 'POST', body: JSON.stringify({ pageSize: pageSize || 500, ...(pageToken ? { pageToken } : {}), ...(readTime ? { readTime } : {}) }) };
    } else {
      for (const [key, value] of Object.entries({ pageSize: pageSize || 500, showMissing: true, ...(pageToken ? { pageToken } : {}), readTime })) url.searchParams.set(key, String(value));
      options = { method: 'GET' };
    }
    const response = await fetch(url, { ...options, headers, signal: AbortSignal.timeout(30000) });
    if (!response.ok) { await response.body?.cancel(); fail('FIRESTORE_READ_FAILED'); }
    return response;
  }
  // Trust the service clock rather than the workstation clock. Every subsequent
  // discovery, data page and descendant uses exactly this one readTime.
  const initial = await responseFor({ kind: 'collections', parent: root, pageSize: 1 });
  const serverTime = Date.parse(initial.headers.get('date'));
  await initial.body?.cancel();
  if (!Number.isFinite(serverTime)) fail('SERVER_TIME_UNAVAILABLE');
  const readTime = new Date(serverTime - 1000).toISOString();
  const parentDirectory = path.resolve('.env.backups');
  await mkdir(parentDirectory, { recursive: true, mode: 0o700 });
  const directory = path.join(parentDirectory, `firestore-${readTime.replace(/[:.]/g, '-')}-${randomUUID()}`);
  const manifest = await exportSnapshot({ directory, projectId, databaseId, readTime, rootCollections,
    request: async query => (await responseFor(query)).text() });
  await verifySnapshot(directory);
  console.log(JSON.stringify({ verified: true, directory, readTime, totals: manifest.totals, ...(manifest.scope ? { scope: manifest.scope } : {}) }));
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    console.error('No se pudo completar el respaldo/verificación (' + (error instanceof BackupError ? error.code : 'BACKUP_FAILED') + ').');
    process.exitCode = 1;
  });
}

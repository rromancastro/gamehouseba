import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { exportSnapshot, verifySnapshot } from '../scripts/backup-firestore.mjs';

const projectId = 'test-project', readTime = '2026-11-11T13:00:00.000Z';
const root = `projects/${projectId}/databases/(default)/documents`;
const firstName = `${root}/items/first`, secondName = `${root}/items/second`;
const missingName = `${root}/items/gone`, childName = `${missingName}/children/child`;
const firstDocument = `{
  "name": "${firstName}",
  "fields": {
    "integer": { "integerValue": "9223372036854775807" },
    "integerMin": { "integerValue": "-9223372036854775808" },
    "timestamp": { "timestampValue": "2026-11-11T12:34:56.123456789Z" },
    "reference": { "referenceValue": "projects/another/databases/other/documents/a/b" },
    "bytes": { "bytesValue": "AAH/" },
    "nan": { "doubleValue": "NaN" },
    "infinity": { "doubleValue": "Infinity" },
    "negativeInfinity": { "doubleValue": "-Infinity" },
    "negativeZero": { "doubleValue": -0 },
    "geo": { "geoPointValue": { "latitude": -34.6, "longitude": -58.4 } },
    "nested": { "mapValue": { "fields": { "array": { "arrayValue": { "values": [
      { "nullValue": null }, { "booleanValue": false }, { "stringValue": "á\uD83D\uDE00" }
    ] } } } } }
  },
  "createTime": "2026-11-01T01:00:00.000000123Z",
  "updateTime": "2026-11-11T12:00:00.000000456Z"
}`;
const rawItems = ` { "documents": [ { "name": "${missingName}" }, ${firstDocument} ], "nextPageToken": "items-next" }\n`;

async function temporary(t) {
  const parent = await mkdtemp(path.join(tmpdir(), 'gh-firestore-test-'));
  t.after(() => rm(parent, { recursive: true, force: true }));
  return path.join(parent, 'snapshot');
}
function fixture(onRequest = () => {}) {
  const calls = [];
  const request = async query => {
    assert.equal(query.readTime, readTime, 'all discovery/data pages use one readTime');
    calls.push(query); await onRequest(query);
    const { kind, parent, collectionId, pageToken } = query;
    if (kind === 'collections') {
      if (parent === root) return pageToken === 'root-next' ? '{"collectionIds":["empty"]}' : '{"collectionIds":["items"],"nextPageToken":"root-next"}';
      if (parent === missingName) return '{"collectionIds":["children"]}';
      assert.ok([firstName, secondName, childName].includes(parent));
      return '{}';
    }
    if (parent === root && collectionId === 'items') return pageToken ? `{"documents":[{"name":"${secondName}","fields":{},"createTime":"2026-11-01T00:00:00Z"}]}` : rawItems;
    if (parent === root && collectionId === 'empty') return '{}';
    if (parent === missingName && collectionId === 'children') return `{"documents":[{"name":"${childName}","fields":{"value":{"integerValue":"7"}}}]}`;
    assert.fail('unexpected request');
  };
  return { request, calls };
}
async function snapshot(t) {
  const directory = await temporary(t), data = fixture();
  const manifest = await exportSnapshot({ directory, projectId, readTime, request: data.request });
  return { directory, manifest, ...data };
}
async function replacePage(directory, manifest, entry, raw) {
  await writeFile(path.join(directory, entry.file), raw);
  entry.bytes = Buffer.byteLength(raw);
  entry.sha256 = createHash('sha256').update(raw).digest('hex');
  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
}

test('a scoped backup preserves raw discovery but reads only selected roots and all their descendants', async t => {
  const directory = await temporary(t), { request, calls } = fixture();
  const manifest = await exportSnapshot({ directory, projectId, readTime, request, rootCollections: ['items'] });
  assert.equal(manifest.version, 2);
  assert.deepEqual(manifest.scope, { rootCollections: ['items'] });
  assert.equal(manifest.totals.documents, 3);
  assert.equal(manifest.totals.missingDocuments, 1);
  assert.equal(manifest.totals.collections, 2);
  assert.ok(!calls.some(query => query.kind === 'documents' && query.collectionId === 'empty'));
  assert.ok(calls.some(query => query.parent === missingName));
  const discovery = manifest.pages.find(entry => entry.kind === 'collections' && entry.pageToken === 'root-next');
  assert.equal(await readFile(path.join(directory, discovery.file), 'utf8'), '{"collectionIds":["empty"]}');
  assert.deepEqual(await verifySnapshot(directory), manifest);
});

test('invalid scopes and manifests cannot masquerade as a complete unscoped backup', async t => {
  for (const rootCollections of [[], ['a', 'a'], ['a/b'], 'items']) {
    const directory = await temporary(t);
    await assert.rejects(exportSnapshot({ directory, projectId, readTime, request: fixture().request, rootCollections }), /INVALID_SCOPE/);
  }
  const { directory, manifest } = await snapshot(t);
  manifest.scope = { rootCollections: ['items'] };
  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
  await assert.rejects(verifySnapshot(directory), /INVALID_MANIFEST/);
  manifest.version = 2; manifest.scope = {};
  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
  await assert.rejects(verifySnapshot(directory), /INVALID_MANIFEST/);
});

test('exports all pagination, empty documents and descendants of missing parents at one readTime', async t => {
  const { directory, manifest, calls } = await snapshot(t);
  assert.deepEqual(manifest.totals, { documents: 3, missingDocuments: 1, collections: 3, pages: 10 });
  assert.equal(manifest.consistency, 'fixed-read-time');
  assert.ok(calls.some(q => q.parent === missingName && q.kind === 'collections'));
  assert.ok(calls.some(q => q.pageToken === 'root-next'));
  assert.ok(calls.some(q => q.pageToken === 'items-next'));
  assert.deepEqual(await verifySnapshot(directory), manifest);
});

test('stores raw REST JSON byte-for-byte, without converting Firestore field types', async t => {
  const { directory, manifest } = await snapshot(t);
  const entry = manifest.pages.find(page => page.kind === 'documents' && page.collectionId === 'items' && !page.pageToken);
  const raw = await readFile(path.join(directory, entry.file), 'utf8');
  assert.equal(raw, rawItems);
  assert.ok(raw.includes('9223372036854775807'));
  assert.ok(raw.includes('123456789Z'));
  assert.ok(raw.includes('"doubleValue": -0'));
  assert.equal(entry.bytes, Buffer.byteLength(rawItems));
});

test('does not overwrite an existing export', async t => {
  const { directory, manifest, request } = await snapshot(t);
  await assert.rejects(exportSnapshot({ directory, projectId, readTime, request }), { code: 'EEXIST' });
  assert.deepEqual(await verifySnapshot(directory), manifest);
});

test('limits include missing parents, fail closed and do not publish a completed manifest', async t => {
  const directory = await temporary(t), { request } = fixture();
  await assert.rejects(exportSnapshot({ directory, projectId, readTime, request, maxDocuments: 1 }), /DOCUMENT_LIMIT/);
  await assert.rejects(access(path.join(directory, 'manifest.json')), { code: 'ENOENT' });
  await assert.rejects(verifySnapshot(directory));
});

test('a read failure leaves no completed manifest', async t => {
  const directory = await temporary(t);
  const { request } = fixture(query => { if (query.parent === missingName) throw new Error('READ_FAILURE'); });
  await assert.rejects(exportSnapshot({ directory, projectId, readTime, request }), /READ_FAILURE/);
  await assert.rejects(access(path.join(directory, 'manifest.json')), { code: 'ENOENT' });
});

test('offline verification rejects changed pages', async t => {
  const { directory, manifest } = await snapshot(t);
  await writeFile(path.join(directory, manifest.pages[0].file), '{}');
  await assert.rejects(verifySnapshot(directory), /CHECKSUM_MISMATCH/);
});

test('offline verification rejects duplicate document paths even with matching checksums', async t => {
  const { directory, manifest } = await snapshot(t);
  const entry = manifest.pages.find(page => page.pageToken === 'items-next');
  const raw = (await readFile(path.join(directory, entry.file), 'utf8')).replace(secondName, firstName);
  await replacePage(directory, manifest, entry, raw);
  await assert.rejects(verifySnapshot(directory), /DUPLICATE_DOCUMENT/);
});

test('offline verification rejects incorrect totals and incomplete trees', async t => {
  const { directory, manifest } = await snapshot(t);
  manifest.totals.documents++;
  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
  await assert.rejects(verifySnapshot(directory), /COUNT_MISMATCH/);
  manifest.totals.documents--;
  manifest.pages = manifest.pages.filter(entry => !(entry.kind === 'collections' && entry.parent === childName));
  manifest.totals.pages--;
  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
  await assert.rejects(verifySnapshot(directory), /INCOMPLETE_TREE/);
});

test('offline verification rejects missing pagination, unsafe page paths and explicit incomplete manifests', async t => {
  const { directory, manifest } = await snapshot(t);
  const secondPage = manifest.pages.findIndex(entry => entry.pageToken === 'items-next');
  const [removed] = manifest.pages.splice(secondPage, 1);
  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
  await assert.rejects(verifySnapshot(directory), /INCOMPLETE_PAGINATION/);
  manifest.pages.splice(secondPage, 0, removed);
  manifest.pages[0].file = '../outside.json';
  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
  await assert.rejects(verifySnapshot(directory), /INVALID_MANIFEST/);
  manifest.complete = false;
  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
  await assert.rejects(verifySnapshot(directory), /INVALID_MANIFEST/);
});

test('export rejects repeated pagination tokens and duplicate document paths', async t => {
  const directory = await temporary(t);
  const request = async query => query.kind === 'collections'
    ? '{"nextPageToken":"repeat"}' : '{}';
  await assert.rejects(exportSnapshot({ directory, projectId, readTime, request }), /INVALID_PAGINATION/);
  await assert.rejects(access(path.join(directory, 'manifest.json')), { code: 'ENOENT' });
  const other = path.join(path.dirname(directory), 'duplicate');
  const source = fixture();
  await assert.rejects(exportSnapshot({ directory: other, projectId, readTime, request: query => query.pageToken === 'items-next'
    ? `{"documents":[${firstDocument}]}` : source.request(query) }), /DUPLICATE_DOCUMENT/);
});

test('discovery runs at most eight parents in parallel and waits for all workers on failure', async t => {
  const directory = await temporary(t);
  let active = 0, peak = 0, completed = 0;
  const request = async query => {
    if (query.parent === root) return query.kind === 'collections'
      ? '{"collectionIds":["items"]}'
      : JSON.stringify({ documents: Array.from({ length: 12 }, (_, i) => ({ name: `${root}/items/${i}`, fields: {} })) });
    active++; peak = Math.max(peak, active);
    try {
      await delay(query.parent.endsWith('/0') ? 1 : 20);
      if (query.parent.endsWith('/0')) throw new Error('WORKER_FAILURE');
      completed++;
      return '{}';
    } finally { active--; }
  };
  await assert.rejects(exportSnapshot({ directory, projectId, readTime, request }), /WORKER_FAILURE/);
  assert.equal(peak, 8);
  assert.equal(active, 0, 'all requests settled before rejecting');
  assert.equal(completed, 7, 'remaining batches were not started');
  await assert.rejects(access(path.join(directory, 'manifest.json')), { code: 'ENOENT' });
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { exportSnapshot } from '../scripts/backup-firestore.mjs';
import { restoreSnapshot, createEmulatorRequest, validateEmulator, RESTORE_PROJECT } from '../scripts/restore-firestore.mjs';

const emulator = 'http://127.0.0.1:8085';
const sourceRoot = 'projects/source-project/databases/(default)/documents';
const targetRoot = `projects/${RESTORE_PROJECT}/databases/(default)/documents`;
const readTime = '2026-11-11T14:38:34.000Z';
const first = sourceRoot + '/items/first', empty = sourceRoot + '/items/empty';
const missing = sourceRoot + '/items/gone', child = missing + '/children/child';
const rawFirst = `{"name":"${first}","fields":{
  "max":{"integerValue":"9223372036854775807"},"min":{"integerValue":"-9223372036854775808"},
  "time":{"timestampValue":"2026-11-11T14:01:02.123456789+00:00"},
  "zeroTime":{"timestampValue":"2026-11-11T14:01:02.000Z"},
  "bytes":{"bytesValue":"AAH/"},"zero":{"doubleValue":-0},
  "number":{"doubleValue":1.25},"nan":{"doubleValue":"NaN"},
  "inf":{"doubleValue":"Infinity"},"negativeInf":{"doubleValue":"-Infinity"},
  "geo":{"geoPointValue":{"latitude":0,"longitude":-58.4}},
  "null":{"nullValue":null},"false":{"booleanValue":false},
  "text":{"stringValue":"${first}"},
  "reference":{"referenceValue":"${empty}"},
  "external":{"referenceValue":"projects/elsewhere/databases/external/documents/a/b"},
  "nested":{"mapValue":{"fields":{"array":{"arrayValue":{"values":[
    {"referenceValue":"${child}"},{"mapValue":{}},{"arrayValue":{}}
  ]}}}}}
},"createTime":"2026-11-01T00:00:00Z","updateTime":"2026-11-11T14:00:00Z"}`;
const targetName = name => targetRoot + name.slice(sourceRoot.length);

async function temporary(t) {
  const base = path.resolve(tmpdir());
  const parent = await mkdtemp(path.join(base, 'gh-firestore-restore-test-'));
  t.after(async () => {
    const resolved = path.resolve(parent);
    assert.equal(path.dirname(resolved), base, 'recursive cleanup is confined to its generated temp directory');
    await rm(resolved, { recursive: true, force: true });
  });
  return path.join(parent, 'snapshot');
}
async function backup(t, firstRaw = rawFirst) {
  const directory = await temporary(t);
  const request = async ({ kind, parent, collectionId }) => {
    if (kind === 'collections') {
      if (parent === sourceRoot) return '{"collectionIds":["items"]}';
      if (parent === missing) return '{"collectionIds":["children"]}';
      return '{}';
    }
    if (parent === sourceRoot && collectionId === 'items') return `{"documents":[${firstRaw},{"name":"${empty}","createTime":"2026-01-01T00:00:00Z"},{"name":"${missing}"}]}`;
    if (parent === missing && collectionId === 'children') return JSON.stringify({ documents: [{ name: child, fields: { value: { stringValue: 'child' } } }] });
    assert.fail('unexpected backup request');
  };
  const manifest = await exportSnapshot({ directory, projectId: 'source-project', readTime, request });
  return { directory, manifest };
}

function localStore(options = {}) {
  const data = new Map(options.initial || []), calls = [], writes = [];
  let commitCalls = 0;
  const page = (items, token) => {
    const offset = token ? Number(token) : 0;
    const size = options.pageSize || 500;
    return { items: items.slice(offset, offset + size), ...(offset + size < items.length ? { nextPageToken: String(offset + size) } : {}) };
  };
  const request = async query => {
    calls.push(query);
    if (query.kind === 'probe') return options.probe === undefined ? { rules: [] } : options.probe;
    if (query.kind === 'commit') {
      commitCalls++;
      if (options.failCommit === commitCalls) return { error: { status: 'FAILED_PRECONDITION' } };
      if (options.beforeCommit) await options.beforeCommit(data, query, commitCalls);
      for (const write of query.writes) {
        assert.deepEqual(write.currentDocument, { exists: false });
        assert.ok(write.update.name.startsWith(targetRoot + '/'));
        if (data.has(write.update.name)) return { error: { status: 'ALREADY_EXISTS' } };
      }
      for (const write of query.writes) {
        writes.push(write);
        data.set(write.update.name, { ...write.update, createTime: '2026-11-11T15:00:00Z', updateTime: '2026-11-11T15:00:00Z' });
      }
      if (options.afterCommit) await options.afterCommit(data, query, commitCalls);
      return { writeResults: query.writes.map(() => ({ updateTime: '2026-11-11T15:00:00Z' })) };
    }
    if (query.kind === 'collections') {
      const prefix = query.parent + '/';
      const ids = [...new Set([...data.keys()].filter(name => name.startsWith(prefix)).map(name => name.slice(prefix.length).split('/')[0]))].sort();
      const result = page(ids, query.pageToken);
      return { collectionIds: result.items, ...(result.nextPageToken ? { nextPageToken: result.nextPageToken } : {}) };
    }
    if (query.kind === 'documents') {
      const prefix = `${query.parent}/${query.collectionId}/`;
      const names = [...new Set([...data.keys()].filter(name => name.startsWith(prefix)).map(name => prefix + name.slice(prefix.length).split('/')[0]))].sort();
      const result = page(names, query.pageToken);
      return { documents: result.items.map(name => data.get(name) || { name }), ...(result.nextPageToken ? { nextPageToken: result.nextPageToken } : {}) };
    }
    assert.fail('unexpected emulator request');
  };
  return { request, data, calls, writes };
}

test('only accepts an explicit IPv4 loopback HTTP endpoint and rejects alternate hosts and URL features', () => {
  assert.equal(validateEmulator(emulator), emulator);
  for (const endpoint of ['https://firestore.googleapis.com', 'http://localhost:8085', 'http://[::1]:8085', 'http://127.0.0.1:0',
    'http://127.0.0.1:65536', 'http://127.0.0.1:8085/', 'http://127.0.0.1:8085?x=1', 'http://127.0.0.1:8085#x',
    'http://u:p@127.0.0.1:8085', 'http://2130706433:8085', 'http://127.0.0.1.evil:8085', 'http://127.1:8085', undefined]) {
    assert.throws(() => validateEmulator(endpoint), /LOCAL_EMULATOR_REQUIRED/);
  }
});

test('restores typed fields, nested references, empty documents and descendants without creating missing parents', async t => {
  const { directory } = await backup(t), store = localStore({ pageSize: 1 });
  assert.deepEqual(await restoreSnapshot({ directory, emulator, request: store.request }), {
    restored: 3, verified: 3, missingParents: 1, sourceReadTime: readTime, projectId: RESTORE_PROJECT,
  });
  assert.equal(store.data.has(targetName(missing)), false);
  const fields = store.data.get(targetName(first)).fields;
  assert.equal(fields.max.integerValue, '9223372036854775807');
  assert.equal(fields.min.integerValue, '-9223372036854775808');
  assert.equal(fields.zero.doubleValue, '-0');
  assert.equal(fields.time.timestampValue, '2026-11-11T14:01:02.123456789+00:00');
  assert.equal(fields.bytes.bytesValue, 'AAH/');
  assert.equal(fields.reference.referenceValue, targetName(empty));
  assert.equal(fields.nested.mapValue.fields.array.arrayValue.values[0].referenceValue, targetName(child));
  assert.equal(fields.external.referenceValue, 'projects/elsewhere/databases/external/documents/a/b');
  assert.equal(fields.text.stringValue, first, 'plain strings are never rewritten');
  assert.ok(store.calls.some(call => call.pageToken), 'verification follows all pages');
});

test('comparison tolerates equivalent ProtoJSON formatting and preserves nanoseconds and type distinctions', async t => {
  const { directory } = await backup(t);
  const store = localStore({ afterCommit(data) {
    const fields = data.get(targetName(first)).fields;
    fields.time.timestampValue = '2026-11-11T14:01:02.123456789Z';
    fields.zeroTime.timestampValue = '2026-11-11T14:01:02Z';
    fields.number.doubleValue = '1.2500';
    fields.bytes.bytesValue = 'AAH_';
    fields.null.nullValue = 'NULL_VALUE';
    delete fields.geo.geoPointValue.latitude;
  } });
  assert.equal((await restoreSnapshot({ directory, emulator, request: store.request })).verified, 3);
});

test('an invalid backup is rejected before network access or any writes', async t => {
  const { directory, manifest } = await backup(t), store = localStore();
  await writeFile(path.join(directory, manifest.pages[0].file), '{}');
  await assert.rejects(restoreSnapshot({ directory, emulator, request: store.request }), /CHECKSUM_MISMATCH/);
  assert.equal(store.calls.length, 0);
  assert.equal(store.writes.length, 0);
});

test('rejects a nonempty target before writes and does not remove existing documents', async t => {
  const { directory } = await backup(t);
  const existing = { name: targetRoot + '/old/value', fields: {} };
  const store = localStore({ initial: [[existing.name, existing]] });
  await assert.rejects(restoreSnapshot({ directory, emulator, request: store.request }), /DESTINATION_NOT_EMPTY/);
  assert.equal(store.writes.length, 0);
  assert.deepEqual(store.data.get(existing.name), existing);
});

test('requires the emulator diagnostic endpoint before checking the destination or writing', async t => {
  const { directory } = await backup(t), store = localStore({ probe: null });
  await assert.rejects(restoreSnapshot({ directory, emulator, request: store.request }), /EMULATOR_NOT_CONFIRMED/);
  assert.deepEqual(store.calls.map(call => call.kind), ['probe']);
  assert.equal(store.writes.length, 0);
});

test('detects altered precision, changed types, extra paths and missing documents in the restored target', async t => {
  const { directory } = await backup(t);
  const changes = [
    data => { data.get(targetName(first)).fields.time.timestampValue = '2026-11-11T14:01:02.123456788Z'; },
    data => { data.get(targetName(first)).fields.max = { stringValue: '9223372036854775807' }; },
    data => { data.get(targetName(first)).fields.zero.doubleValue = 0; },
    data => { data.set(targetRoot + '/surprise/value', { name: targetRoot + '/surprise/value', fields: {} }); },
    data => { data.delete(targetName(child)); },
  ];
  for (const change of changes) {
    const store = localStore({ afterCommit: change });
    await assert.rejects(restoreSnapshot({ directory, emulator, request: store.request }), /RESTORE_MISMATCH/);
  }
});

test('create-only preconditions prevent overwriting a document introduced after the empty-target check', async t => {
  const { directory } = await backup(t);
  const existing = { name: targetName(first), fields: { marker: { stringValue: 'keep' } } };
  const store = localStore({ beforeCommit(data) { data.set(existing.name, existing); } });
  await assert.rejects(restoreSnapshot({ directory, emulator, request: store.request }), /COMMIT_FAILED/);
  assert.equal(store.writes.length, 0);
  assert.deepEqual(store.data.get(existing.name), existing);
});

test('unknown or malformed values fail before any emulator request', async t => {
  for (const firstRaw of [rawFirst.replace('"doubleValue":1.25', '"unknownValue":1.25'),
    rawFirst.replace('9223372036854775807', '9223372036854775808')]) {
    const { directory } = await backup(t, firstRaw), store = localStore();
    await assert.rejects(restoreSnapshot({ directory, emulator, request: store.request }), /INVALID_VALUE/);
    assert.equal(store.calls.length, 0);
  }
});

test('a later failed commit leaves an explicit partial target and never reports verification success', async t => {
  const directory = await temporary(t);
  const documents = Array.from({ length: 205 }, (_, i) => ({ name: `${sourceRoot}/items/${i}`, fields: { count: { integerValue: String(i) } } }));
  await exportSnapshot({ directory, projectId: 'source-project', readTime, request: async ({ kind, parent }) =>
    kind === 'documents' ? JSON.stringify({ documents }) : parent === sourceRoot ? '{"collectionIds":["items"]}' : '{}' });
  const store = localStore({ failCommit: 2 });
  await assert.rejects(restoreSnapshot({ directory, emulator, request: store.request }), /COMMIT_FAILED/);
  assert.equal(store.data.size, 100);
  assert.equal(store.calls.filter(call => call.kind === 'commit').length, 2);
  assert.equal(store.calls.filter(call => call.kind === 'collections').length, 1, 'verification did not start');
});

test('transport fixes the demo project, uses only the emulator marker, refuses redirects and only permits create-only writes', async () => {
  const calls = [];
  const request = createEmulatorRequest(emulator, async (url, options) => {
    calls.push({ url, options });
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  await request({ kind: 'probe' });
  await request({ kind: 'collections', parent: targetRoot });
  await request({ kind: 'documents', parent: targetRoot, collectionId: 'items', pageToken: 'next' });
  await request({ kind: 'commit', writes: [{ update: { name: targetRoot + '/items/new', fields: {} }, currentDocument: { exists: false } }] });
  assert.ok(calls.every(call => call.url.startsWith(emulator + '/')));
  assert.ok(calls.every(call => call.options.redirect === 'error'));
  assert.ok(calls.every(call => call.options.headers?.Authorization === 'Bearer owner'), 'only the fixed local emulator admin marker is used');
  assert.equal(calls[0].url, emulator + '/emulator/v1/projects/demo-gamehouse-restore:ruleCoverage');
  assert.equal(new URL(calls[2].url).searchParams.get('showMissing'), 'true');
  assert.equal(calls[3].options.method, 'POST');
  assert.equal(JSON.parse(calls[3].options.body).writes[0].currentDocument.exists, false);
  const before = calls.length;
  for (const writes of [[], [{ delete: targetRoot + '/items/new' }],
    [{ update: { name: sourceRoot + '/items/new' }, currentDocument: { exists: false } }],
    [{ update: { name: targetRoot + '/items/new' }, currentDocument: { exists: true } }]]) {
    await assert.rejects(request({ kind: 'commit', writes }), /INVALID_WRITES/);
  }
  await assert.rejects(request({ kind: 'collections', parent: sourceRoot }), /INVALID_CONTEXT/);
  assert.equal(calls.length, before);
  const redirect = createEmulatorRequest(emulator, async () => new Response(null, { status: 302, headers: { Location: 'https://firestore.googleapis.com/' } }));
  await assert.rejects(redirect({ kind: 'probe' }), /EMULATOR_REQUEST_FAILED/);
});

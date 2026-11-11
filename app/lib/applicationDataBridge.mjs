import { randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { FieldValue } from 'firebase-admin/firestore';
import { SqlDocumentStore } from './sqlDocumentStore.mjs';
import { cloneWriteData, stableJson, timestampWire } from './sqlValueCodec.mjs';
import { pathKey } from './sqlDocumentQuery.mjs';
import { APPLICATION_ROOTS, DATA_CONTROL_PATH, DATA_JOURNAL_COLLECTION, DATA_JOURNAL_FORMAT, SERVER_TIMESTAMP_MARKER, mutationFields, nativeFields } from './applicationDataModel.mjs';

const routed = () => Object.assign(Error('SQL authority selected'), { code: 'ROUTE_TO_MYSQL' });
const fail = code => { throw Object.assign(Error(code), { code }); };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export class ApplicationDataBridge extends SqlDocumentStore {
  constructor(native, sql, options = {}) {
    super(sql.pool, { projectId: sql.projectId, databaseId: sql.databaseId, ...options });
    if (native.projectId !== sql.projectId) fail('BRIDGE_PROJECT_MISMATCH');
    this.native = native; this.sql = sql; this.kind = 'bridge';
  }
  _nativeTarget(target) {
    if (!Array.isArray(target.filters)) return this.native.doc(target.path);
    let query = this.native.collection(target.path);
    for (const filter of target.filters) query = query.where(filter.field, filter.op, filter.value);
    for (const order of target.orders) query = query.orderBy(order.field, order.direction);
    if (target.maximum !== null) query = query.limit(target.maximum);
    if (target.cursor) {
      if (!target.cursor._native) fail('CURSOR_BACKEND_CHANGED');
      query = query.startAfter(target.cursor._native);
    }
    return query;
  }
  _snapshot(snapshot) {
    if (snapshot.docs) {
      const docs = snapshot.docs.map(doc => this._snapshot(doc));
      return { docs, size: docs.length, empty: !docs.length, forEach: fn => docs.forEach(fn) };
    }
    return { id: snapshot.id, ref: this.doc(snapshot.ref.path), exists: snapshot.exists,
      createTime: snapshot.createTime, updateTime: snapshot.updateTime, _native: snapshot, _fields: nativeFields(snapshot),
      data: () => snapshot.data(), get: field => snapshot.get(field) };
  }
  async _waitSql() {
    const deadline = Date.now() + 55000;
    for (;;) {
      try { await this.sql._ready(this.sql.pool); return true; }
      catch (cause) { if (cause.code !== 'DATA_STORE_NOT_READY' || Date.now() >= deadline) throw cause; }
      const control = await this.native.doc(DATA_CONTROL_PATH).get();
      if (control.get('authority') === 'firestore') return false;
      await pause(200);
    }
  }
  async _readTarget(target) {
    try {
      return await this.native.runTransaction(async tx => {
        const control = await tx.get(this.native.doc(DATA_CONTROL_PATH));
        if (!control.exists || control.get('authority') !== 'firestore' && control.get('authority') !== 'mysql') fail('DATA_CONTROL_NOT_INITIALIZED');
        if (control.get('authority') === 'mysql') throw routed();
        return this._snapshot(await tx.get(this._nativeTarget(target)));
      }, { readOnly: true });
    } catch (cause) {
      if (cause.code !== 'ROUTE_TO_MYSQL') throw cause;
      if (!await this._waitSql()) return this._readTarget(target);
      return Array.isArray(target.filters) ? this.sql._readQuery(target) : this.sql._readDoc(target);
    }
  }
  _readDoc(ref) { return this._readTarget(ref); }
  _readQuery(query) { return this._readTarget(query); }
  async runTransaction(execute, options) {
    const operationId = randomUUID();
    try {
      return await this.native.runTransaction(async native => {
        const control = await native.get(this.native.doc(DATA_CONTROL_PATH));
        if (!control.exists || !['firestore', 'mysql'].includes(control.get('authority'))) fail('DATA_CONTROL_NOT_INITIALIZED');
        if (control.get('authority') === 'mysql') throw routed();
        const mutations = []; let writing = false;
        const transaction = {
          get: async target => { if (writing) fail('TRANSACTION_READ_AFTER_WRITE'); return this._snapshot(await native.get(this._nativeTarget(target))); },
          getAll: async (...refs) => { if (writing) fail('TRANSACTION_READ_AFTER_WRITE'); return (await native.getAll(...refs.map(ref => this.native.doc(ref.path)))).map(doc => this._snapshot(doc)); },
        };
        for (const kind of ['set', 'create', 'update', 'delete']) transaction[kind] = (ref, data, opts) => {
          if (ref.firestore !== this || !APPLICATION_ROOTS.includes(ref.path.split('/')[0])) fail('UNSUPPORTED_APPLICATION_WRITE');
          writing = true; mutations.push({ kind, ref, data: cloneWriteData(data), options: cloneWriteData(opts) }); return transaction;
        };
        const result = await execute(transaction);
        if (!mutations.length) return result;
        if (mutations.length > 450) fail('MIGRATION_TRANSACTION_TOO_LARGE');
        const paths = [...new Set(mutations.map(m => m.ref.path))];
        const before = await native.getAll(...paths.map(path => this.native.doc(path)));
        const documents = new Map(before.map(doc => [doc.ref.path, { path: doc.ref.path, fields: nativeFields(doc), created: doc.createTime && timestampWire(doc.createTime) }]));
        const context = { referenceName: ref => this.referenceName(ref), serverTimestamp: () => SERVER_TIMESTAMP_MARKER };
        for (const mutation of mutations) {
          const doc = documents.get(mutation.ref.path), fields = mutationFields(doc.fields, mutation, context);
          const created = mutation.kind === 'delete' ? undefined : doc.fields ? doc.created : undefined;
          documents.set(doc.path, { path: doc.path, fields, created });
        }
        const payload = stableJson([...documents.values()].map(doc => doc.fields ? { path: doc.path, fields: doc.fields, ...(doc.created ? { created: doc.created } : {}) } : { path: doc.path, deleted: true }));
        const compressed = gzipSync(payload), chunkSize = 400000, chunkCount = Math.ceil(compressed.length / chunkSize);
        if (compressed.length > 6000000 || chunkCount + mutations.length + 1 > 500) fail('MIGRATION_PAYLOAD_TOO_LARGE');
        for (const mutation of mutations) {
          const ref = this.native.doc(mutation.ref.path);
          if (mutation.kind === 'delete') native.delete(ref, mutation.data);
          else if (mutation.kind === 'set') mutation.options === undefined ? native.set(ref, mutation.data) : native.set(ref, mutation.data, mutation.options);
          else if (mutation.kind === 'update') mutation.options === undefined ? native.update(ref, mutation.data) : native.update(ref, mutation.data, mutation.options);
          else native.create(ref, mutation.data);
        }
        const entry = this.native.collection(DATA_JOURNAL_COLLECTION).doc(operationId);
        native.create(entry, { format: DATA_JOURNAL_FORMAT, operationId, pending: true, chunkCount, payloadHash: pathKey(payload).toString('hex'), recordedAt: FieldValue.serverTimestamp() });
        for (let i = 0; i < chunkCount; i++) native.create(entry.collection('chunks').doc(String(i).padStart(3, '0')), { data: compressed.subarray(i * chunkSize, (i + 1) * chunkSize) });
        return result;
      }, options);
    } catch (cause) {
      if (cause.code !== 'ROUTE_TO_MYSQL') throw cause;
      if (!await this._waitSql()) return this.runTransaction(execute, options);
      // References remain stable across the handoff. The SQL transaction owns
      // its own references; adapt only this boundary, never replay providers.
      return this.sql.runTransaction(tx => {
        const routedTx = {
          get: target => tx.get(Array.isArray(target.filters) ? target : this.sql.doc(target.path)),
          getAll: (...refs) => tx.getAll(...refs.map(ref => this.sql.doc(ref.path))),
        };
        for (const kind of ['set', 'create', 'update', 'delete']) routedTx[kind] = (ref, ...args) => { tx[kind](this.sql.doc(ref.path), ...args); return routedTx; };
        return execute(routedTx);
      });
    }
  }
  _listen(target, next, failure) {
    let active = true, timer, previous, previousDocs = [];
    const tick = async () => {
      try {
        const snapshot = await target.get(), docs = snapshot.docs || [snapshot], fingerprint = stableJson(docs.map(doc => [doc.id, doc._fields || null]));
        if (active && previous !== fingerprint) {
          if (snapshot.docs) {
            const old = new Map(previousDocs.map((doc, index) => [doc.id, { doc, index }])), current = new Set(docs.map(doc => doc.id));
            const changes = [...previousDocs.flatMap((doc, oldIndex) => current.has(doc.id) ? [] : [{ type: 'removed', doc, oldIndex, newIndex: -1 }]), ...docs.flatMap((doc, newIndex) => { const before = old.get(doc.id); return !before || stableJson(doc._fields) !== stableJson(before.doc._fields) ? [{ type: before ? 'modified' : 'added', doc, oldIndex: before?.index ?? -1, newIndex }] : []; })];
            snapshot.docChanges = () => changes;
          }
          previous = fingerprint; previousDocs = docs; next(snapshot);
        }
      } catch (cause) { if (active) { active = false; failure?.(cause); } }
      if (active) timer = setTimeout(tick, this.pollInterval);
    };
    tick(); return () => { active = false; clearTimeout(timer); };
  }
  async terminate() { await this.native.terminate(); await super.terminate(); }
}

import { randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { Timestamp } from 'firebase-admin/firestore';
import { encodeFields, encodeValue, decodeFields, stableJson, scalarKey, DELETE_FIELD, cloneWriteData } from './sqlValueCodec.mjs';
import { QUERY_FIELDS, compileQuery, pathKey, validatePath } from './sqlDocumentQuery.mjs';

const error = (message, code = 'DATA_STORE_FAILED') => Object.assign(new Error(message), { code });
const asText = value => Buffer.isBuffer(value) ? value.toString('utf8') : value;
class DataSnapshot {
  constructor(ref, row) {
    this.ref = ref; this.id = ref.id; this.exists = !!row;
    this._fields = row ? JSON.parse(row.fields_json) : undefined;
    this.createTime = row ? new Timestamp(Number(row.create_seconds), Number(row.create_nanos)) : undefined;
    this.updateTime = row ? new Timestamp(Number(row.update_seconds), Number(row.update_nanos)) : undefined;
  }
  data() { return this.exists ? decodeFields(this._fields, name => this.ref.firestore.reference(name)) : undefined; }
  get(field) { return field.split('.').reduce((value, part) => value?.[part], this.data()); }
}
class QuerySnapshot {
  constructor(docs) { this.docs = docs; this.size = docs.length; this.empty = !docs.length; this._previous = []; }
  forEach(callback) { this.docs.forEach(callback); }
  docChanges() {
    const previous = new Map(this._previous.map((doc, index) => [doc.id, { doc, index }]));
    const current = new Map(this.docs.map((doc, index) => [doc.id, { doc, index }]));
    return [...this._previous.flatMap((doc, oldIndex) => current.has(doc.id) ? [] : [{ type: 'removed', doc, oldIndex, newIndex: -1 }]),
      ...this.docs.flatMap((doc, newIndex) => { const old = previous.get(doc.id); return !old || stableJson(doc._fields) !== stableJson(old.doc._fields) ? [{ type: old ? 'modified' : 'added', doc, oldIndex: old?.index ?? -1, newIndex }] : []; })];
  }
}
class DataQuery {
  constructor(store, path, options = {}) { this.firestore = store; this.path = validatePath(path, false); this.filters = options.filters || []; this.orders = options.orders || []; this.maximum = options.maximum ?? null; this.cursor = options.cursor || null; }
  _copy(options) { return new DataQuery(this.firestore, this.path, { filters: this.filters, orders: this.orders, maximum: this.maximum, cursor: this.cursor, ...options }); }
  where(field, op, value) { return this._copy({ filters: [...this.filters, { field, op, value }] }); }
  orderBy(field, direction = 'asc') { return this._copy({ orders: [...this.orders, { field, direction }] }); }
  limit(maximum) { return this._copy({ maximum }); }
  startAfter(cursor) { return this._copy({ cursor }); }
  count() { return { get: async () => { const snapshot = await this.get(); return { data: () => ({ count: snapshot.size }) }; } }; }
  get() { return this.firestore._readQuery(this); }
  onSnapshot(next, failure) { return this.firestore._listen(this, next, failure); }
}
class DataCollection extends DataQuery {
  get id() { return this.path.split('/').at(-1); }
  doc(id = randomUUID()) { if (typeof id !== 'string' || !id || id.includes('/')) throw error('Invalid document id', 3); return this.firestore.doc(this.path + '/' + id); }
}
class DataReference {
  constructor(store, path) { this.firestore = store; this.path = validatePath(path); this.id = path.split('/').at(-1); }
  get parent() { return this.firestore.collection(this.path.split('/').slice(0, -1).join('/')); }
  collection(name) { return this.firestore.collection(this.path + '/' + name); }
  get() { return this.firestore._readDoc(this); }
  set(data, options) { const captured = cloneWriteData(data); return this.firestore.runTransaction(tx => { tx.set(this, captured, options); }); }
  create(data) { const captured = cloneWriteData(data); return this.firestore.runTransaction(tx => { tx.create(this, captured); }); }
  update(data, precondition) { const captured = cloneWriteData(data); return this.firestore.runTransaction(tx => { tx.update(this, captured, precondition); }); }
  delete(precondition) { return this.firestore.runTransaction(tx => { tx.delete(this, precondition); }); }
  onSnapshot(next, failure) { return this.firestore._listen(this, next, failure); }
  isEqual(other) { return this.path === other?.path && this.firestore.projectId === other.firestore?.projectId; }
  toJSON() { return { path: this.path }; }
}
export class SqlDocumentStore {
  constructor(pool, { projectId, databaseId = '(default)', allowStandby = false, pollInterval = 1000 } = {}) {
    this.pool = pool; this.projectId = projectId; this.databaseId = databaseId; this.allowStandby = allowStandby;
    this.pollInterval = pollInterval; this.migrationJournalManaged = true; this.kind = 'mysql'; this._watches = new Map();
  }
  collection(path) { return new DataCollection(this, path); }
  doc(path) { return new DataReference(this, path); }
  referenceName(ref) { return `projects/${ref.firestore?.projectId || this.projectId}/databases/${ref.firestore?.databaseId || '(default)'}/documents/${ref.path}`; }
  reference(name) {
    const prefix = `projects/${this.projectId}/databases/${this.databaseId}/documents/`;
    if (name.startsWith(prefix)) return this.doc(name.slice(prefix.length));
    return Object.freeze({ path: name.split('/documents/')[1], formattedName: name, get() { throw error('External reference access requires a configured store'); }, toJSON() { return { reference: name }; } });
  }
  _context(now) { return { now, referenceName: ref => ref.formattedName || this.referenceName(ref) }; }
  async _ready(db) {
    const [[state]] = await db.query('SELECT * FROM app_data_state WHERE id=1');
    if (state?.schema_version !== 1 || !state.imported_at_utc || !this.allowStandby && !state.authority_ready) throw error('SQL data store is not ready', 'DATA_STORE_NOT_READY');
    if (this.projectId && state.project_id !== this.projectId) throw error('SQL project mismatch');
    this.projectId = state.project_id; return state;
  }
  async _doc(db, ref) {
    const [[row]] = await db.execute('SELECT * FROM app_data_documents WHERE document_key=?', [pathKey(ref.path)]);
    if (row && asText(row.document_path) !== ref.path) throw error('Document hash collision');
    return new DataSnapshot(ref, row);
  }
  async _query(db, query) {
    const compiled = compileQuery(query, this._context());
    const [rows] = await db.execute(compiled.sql, compiled.args);
    return new QuerySnapshot(rows.map(row => new DataSnapshot(this.doc(asText(row.document_path)), row)));
  }
  async _readDoc(ref) { await this._ready(this.pool); return this._doc(this.pool, ref); }
  async _readQuery(query) { await this._ready(this.pool); return this._query(this.pool, query); }
  async getAll(...refs) { return Promise.all(refs.map(ref => ref.get())); }
  async terminate() { for (const watch of this._watches.values()) clearTimeout(watch.timer); this._watches.clear(); await this.pool.end(); }
  async runTransaction(execute) {
    const db = await this.pool.getConnection();
    try {
      await db.query("SET time_zone = '+00:00'");
      await db.beginTransaction();
      const [[state]] = await db.query('SELECT * FROM app_data_state WHERE id=1 FOR UPDATE');
      if (state?.schema_version !== 1 || !state.imported_at_utc || !this.allowStandby && !state.authority_ready) throw error('SQL data store is not ready', 'DATA_STORE_NOT_READY');
      if (this.projectId && state.project_id !== this.projectId) throw error('SQL project mismatch');
      this.projectId = state.project_id;
      const [[clock]] = await db.query('SELECT CAST(UNIX_TIMESTAMP(UTC_TIMESTAMP(6)) AS CHAR) AS seconds');
      const parts = clock.seconds.split('.'); let seconds = BigInt(parts[0]), nanos = Number((parts[1] || '').padEnd(9, '0'));
      if (seconds < BigInt(state.clock_seconds) || seconds === BigInt(state.clock_seconds) && nanos <= Number(state.clock_nanos)) { seconds = BigInt(state.clock_seconds); nanos = Number(state.clock_nanos) + 1; }
      if (nanos >= 1000000000) { seconds++; nanos = 0; }
      const now = new Timestamp(Number(seconds), nanos), mutations = []; let writing = false;
      const transaction = {
        get: target => { if (writing) throw error('Transaction reads must precede writes', 3); return target instanceof DataReference ? this._doc(db, target) : this._query(db, target); },
        getAll: (...refs) => { if (writing) throw error('Transaction reads must precede writes', 3); return Promise.all(refs.map(ref => this._doc(db, ref))); },
      };
      for (const kind of ['set', 'create', 'update', 'delete']) transaction[kind] = (ref, data, options) => {
        if (!(ref instanceof DataReference) || ref.firestore !== this) throw error('Reference belongs to another store', 3);
        writing = true; mutations.push({ kind, ref, data: cloneWriteData(data), options: cloneWriteData(options) }); return transaction;
      };
      const result = await execute(transaction);
      if (mutations.length) {
        if (mutations.length > 500) throw error('Too many transaction writes', 3);
        const revision = BigInt(state.revision) + 1n, collections = new Set(), changes = [];
        for (const mutation of mutations) {
          const before = await this._doc(db, mutation.ref), { kind, ref } = mutation;
          const precondition = kind === 'delete' ? mutation.data : kind === 'update' ? mutation.options : undefined;
          if (precondition?.lastUpdateTime && (!before.updateTime || !before.updateTime.isEqual(precondition.lastUpdateTime))) throw error('Document changed since it was read', 9);
          if (precondition?.exists !== undefined && precondition.exists !== before.exists) throw error('Document existence precondition failed', 9);
          if (kind === 'create' && before.exists) throw error('Document already exists', 6);
          if (kind === 'update' && !before.exists) throw error('Document not found', 5);
          let fields;
          if (kind !== 'delete') {
            if (kind === 'update') {
              fields = JSON.parse(stableJson(before._fields));
              for (const [name, value] of Object.entries(mutation.data)) {
                const segments = name.split('.'); if (segments.some(p => !p)) throw error('Invalid field path', 3);
                let current = fields;
                for (const part of segments.slice(0, -1)) {
                  const existing = current[part]?.mapValue?.fields || {};
                  Object.defineProperty(current, part, { value: { mapValue: { fields: existing } }, enumerable: true, writable: true, configurable: true }); current = existing;
                }
                const encoded = encodeValue(value, this._context(now)), key = segments.at(-1);
                if (encoded === DELETE_FIELD) delete current[key];
                else Object.defineProperty(current, key, { value: encoded, enumerable: true, writable: true, configurable: true });
              }
            } else {
              if (mutation.options && (Object.keys(mutation.options).length !== 1 || typeof mutation.options.merge !== 'boolean')) throw error('Unsupported set options', 3);
              fields = encodeFields(mutation.data, this._context(now), before._fields, !!mutation.options?.merge);
            }
          }
          await this._persist(db, ref, fields, before.createTime || now, now, revision);
          collections.add(ref.parent.path); changes.push({ path: ref.path, ...(fields ? { fields } : { deleted: true }) });
        }
        for (const collection of collections) {
          await db.execute('INSERT IGNORE INTO app_data_collections (collection_key,revision) VALUES (?,0)', [pathKey(collection)]);
          await db.execute('UPDATE app_data_collections SET revision=revision+1 WHERE collection_key=?', [pathKey(collection)]);
        }
        const payload = stableJson(changes), id = randomUUID();
        await db.execute('INSERT INTO app_data_changes (operation_id,source_kind,source_seconds,source_nanos,payload_hash,payload_gzip,revision) VALUES (?,?,?,?,?,?,?)', [id, 'mysql', String(seconds), nanos, pathKey(payload), gzipSync(payload), String(revision)]);
        await db.execute('UPDATE app_data_state SET revision=?,clock_seconds=?,clock_nanos=? WHERE id=1', [String(revision), String(seconds), nanos]);
      }
      await db.commit(); return result;
    } catch (failure) { await db.rollback(); throw failure; }
    finally { db.release(); }
  }
  async _persist(db, ref, fields, created, updated, revision) {
    const key = pathKey(ref.path), collection = pathKey(ref.parent.path);
    await db.execute('DELETE FROM app_data_fields WHERE document_key=?', [key]);
    await db.execute('DELETE FROM app_data_documents WHERE document_key=?', [key]);
    if (!fields) return;
    await db.execute('INSERT INTO app_data_documents (document_key,document_path,collection_key,document_id,fields_json,create_seconds,create_nanos,update_seconds,update_nanos,revision) VALUES (?,?,?,?,?,?,?,?,?,?)', [key, Buffer.from(ref.path), collection, Buffer.from(ref.id), stableJson(fields), String(created.seconds), created.nanoseconds, String(updated.seconds), updated.nanoseconds, String(revision)]);
    const indexes = QUERY_FIELDS.flatMap(field => { const sort = fields[field] && scalarKey(fields[field]); return sort ? [[key, collection, Buffer.from(field), sort]] : []; });
    if (indexes.length) await db.execute('INSERT INTO app_data_fields (document_key,collection_key,field_name,sort_key) VALUES ' + indexes.map(() => '(?,?,?,?)').join(','), indexes.flat());
  }
  batch() {
    const operations = [], batch = { commit: () => this.runTransaction(tx => { for (const op of operations) tx[op.kind](...op.args); }) };
    for (const kind of ['set', 'create', 'update', 'delete']) batch[kind] = (...args) => { operations.push({ kind, args: args.map((value, index) => index ? cloneWriteData(value) : value) }); return batch; };
    return batch;
  }
  bulkWriter() {
    const pending = [], waiters = []; let running = 0, closed = false, retry;
    const pump = () => {
      while (running < 2 && pending.length) {
        const job = pending.shift(); running++;
        Promise.resolve().then(() => job.ref.delete(job.precondition)).then(job.resolve, failure => {
          if (retry?.({ ...failure, failedAttempts: ++job.attempts }) && job.attempts < 5) pending.push(job); else job.reject(failure);
        }).finally(() => { running--; pump(); if (!running && !pending.length) while (waiters.length) waiters.shift()(); });
      }
    };
    return {
      onWriteError(callback) { retry = callback; },
      delete(ref, precondition) { if (closed) return Promise.reject(error('Writer is closed')); return new Promise((resolve, reject) => { pending.push({ ref, precondition, resolve, reject, attempts: 0 }); pump(); }); },
      close() { closed = true; return !running && !pending.length ? Promise.resolve() : new Promise(resolve => waiters.push(resolve)); },
    };
  }
  _listen(target, next, failure) {
    const collection = target instanceof DataReference ? target.parent.path : target.path;
    let watch = this._watches.get(collection);
    if (!watch) {
      watch = { subscribers: new Set(), revision: null, timer: null }; this._watches.set(collection, watch);
      const tick = async () => {
        try {
          await this._ready(this.pool);
          const [[row]] = await this.pool.execute('SELECT revision FROM app_data_collections WHERE collection_key=?', [pathKey(collection)]);
          const revision = String(row?.revision || 0);
          if (watch.revision !== revision) { watch.revision = revision; for (const subscription of [...watch.subscribers]) await subscription.send(); }
        } catch (cause) { for (const subscription of [...watch.subscribers]) subscription.fail(cause); }
        if (watch.subscribers.size) watch.timer = setTimeout(tick, this.pollInterval);
      };
      watch.tick = tick;
    }
    let active = true, previous, previousDocs = [];
    const stop = () => { active = false; watch.subscribers.delete(subscription); if (!watch.subscribers.size) { clearTimeout(watch.timer); this._watches.delete(collection); } };
    const subscription = {
      send: async () => { if (!active) return; const snapshot = await target.get(), docs = snapshot.docs || [snapshot]; const fingerprint = stableJson(docs.map(doc => [doc.id, doc._fields || null])); if (active && previous !== fingerprint) { previous = fingerprint; snapshot._previous = previousDocs; previousDocs = docs; next(snapshot); } },
      fail: cause => { if (!active) return; stop(); failure?.(cause); },
    };
    watch.subscribers.add(subscription);
    if (!watch.timer && watch.subscribers.size === 1) { watch.timer = setTimeout(watch.tick, 0); }
    else subscription.send().catch(subscription.fail);
    return stop;
  }
}

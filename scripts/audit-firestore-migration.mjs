import nextEnv from '@next/env';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldPath, Timestamp } from 'firebase-admin/firestore';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { openDashboardDatabase } from '../app/lib/dashboard/database.mjs';

// Read-only inventory. Never imports application workflows or prints document values.
nextEnv.loadEnvConfig(process.cwd());
const report = { startedAt: new Date().toISOString(), collections: [], services: {}, limitations: [] };
const account = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '{}');
const app = initializeApp({ credential: cert(account) }, 'migration-readonly-audit');
const db = getFirestore(app);
report.projectId = account.project_id;
const credential = app.options.credential;
async function api(url) {
  const token = await credential.getAccessToken();
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(30000) });
  const body = await response.json();
  if (!response.ok) return { error: body.error?.status || response.status, httpStatus: response.status };
  return body;
}
function type(value) {
  if (value === null) return 'null';
  if (value instanceof Timestamp) return 'timestamp';
  if (Array.isArray(value)) return 'array';
  if (Buffer.isBuffer(value)) return 'bytes';
  if (value?.path && value?.firestore) return 'reference';
  return typeof value;
}
let totalRead = 0;
const cap = 20000;
async function inventory(collection, depth = 0) {
  const item = { collection: depth ? '[subcollection]' : collection.id, depth, count: null, scanned: 0, approximateJsonBytes: 0, largestJsonBytes: 0, fields: {}, duplicateKeys: {}, subcollections: 0 };
  report.collections.push(item);
  try {
    item.count = (await collection.count().get()).data().count;
    const unique = new Map();
    let cursor;
    while (totalRead < cap) {
      let query = collection.orderBy(FieldPath.documentId()).limit(Math.min(250, cap - totalRead));
      if (cursor) query = query.startAfter(cursor);
      const page = await query.get();
      if (page.empty) break;
      for (const doc of page.docs) {
        const data = doc.data();
        const bytes = Buffer.byteLength(JSON.stringify(data));
        item.scanned++; totalRead++; item.approximateJsonBytes += bytes;
        item.largestJsonBytes = Math.max(item.largestJsonBytes, bytes);
        for (const [key, value] of Object.entries(data)) {
          const field = item.fields[key] ||= { present: 0, types: {} };
          field.present++;
          const kind = type(value); field.types[kind] = (field.types[kind] || 0) + 1;
          if (['codigo-gift-card', 'paymentId', 'payment_id', 'messageId', 'attemptId'].includes(key) && value !== null && value !== '') {
            const values = unique.get(key) || new Map(); unique.set(key, values);
            const hash = createHash('sha256').update(JSON.stringify(value)).digest('hex');
            values.set(hash, (values.get(hash) || 0) + 1);
          }
        }
      }
      if (depth < 5) {
        for (let offset = 0; offset < page.docs.length; offset += 20) {
          const children = await Promise.all(page.docs.slice(offset, offset + 20).map(doc => doc.ref.listCollections()));
          for (const refs of children) {
            item.subcollections += refs.length;
            for (const child of refs) await inventory(child, depth + 1);
          }
        }
      }
      cursor = page.docs.at(-1);
      if (page.size < 250) break;
    }
    for (const [key, values] of unique) item.duplicateKeys[key] = { repeatedValues: [...values.values()].filter(n => n > 1).length };
    item.complete = item.scanned === item.count;
  } catch (error) { item.error = String(error.code || 'READ_FAILED'); }
  console.log(JSON.stringify({ collection: item.collection, count: item.count, scanned: item.scanned, subcollections: item.subcollections, error: item.error }));
}
try {
  const collections = await db.listCollections();
  for (const collection of collections) await inventory(collection);
} catch (error) { report.services.firestore = { error: String(error.code || 'READ_FAILED') }; }
for (const [name, url] of Object.entries({
  rules: `https://firebaserules.googleapis.com/v1/projects/${account.project_id}/releases/cloud.firestore`,
  indexes: `https://firestore.googleapis.com/v1/projects/${account.project_id}/databases/(default)/collectionGroups/-/indexes`,
  fieldOverrides: `https://firestore.googleapis.com/v1/projects/${account.project_id}/databases/(default)/collectionGroups/-/fields?filter=indexConfig.usesAncestorConfig=false`,
})) {
  try { report.services[name] = await api(url); }
  catch (error) { report.services[name] = { error: error.name }; }
}
if (report.services.rules?.rulesetName) {
  const result = await api(`https://firebaserules.googleapis.com/v1/${report.services.rules.rulesetName}`);
  report.services.ruleset = result;
}
let connection;
try {
  connection = await openDashboardDatabase();
  await connection.query('START TRANSACTION READ ONLY');
  const [[info]] = await connection.query('SELECT DATABASE() databaseName, VERSION() version');
  const [tables] = await connection.query('SELECT TABLE_NAME, ENGINE, TABLE_ROWS, DATA_LENGTH, INDEX_LENGTH FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()');
  const [grants] = await connection.query('SHOW GRANTS FOR CURRENT_USER');
  report.services.mysql = { ...info, tables, privileges: grants.map(row => Object.values(row)[0].replace(/ TO .+$/, '')) };
  if (tables.some(t => t.TABLE_NAME === 'dashboard_bookings')) {
    const [[counts]] = await connection.query('SELECT COUNT(*) bookings FROM dashboard_bookings');
    report.services.mysql.counts = counts;
  }
  await connection.rollback();
} catch (error) { report.services.mysql = { error: error.code || 'READ_FAILED' }; }
finally { await connection?.end(); }
report.finishedAt = new Date().toISOString();
report.limitations.push('Live reads, not a consistent backup; JSON byte counts exclude indexes and Firestore encoding.', 'Subcollections checked beneath existing documents only; orphaned descendants require a separate export/listDocuments audit.', 'Maximum 20000 document reads. Does not inspect remote PM2, cron, backups or load.');
await mkdir('.env.audit', { recursive: true });
await writeFile('.env.audit/firestore-migration.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({ projectId: report.projectId, services: Object.fromEntries(Object.entries(report.services).map(([key, value]) => [key, { error: value.error, httpStatus: value.httpStatus, count: value.indexes?.length, bookings: value.counts?.bookings }])), report: '.env.audit/firestore-migration.json' }));
await db.terminate();

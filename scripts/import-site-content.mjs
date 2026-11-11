import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifySnapshot } from './backup-firestore.mjs';
import { moneyDecimal, validContentId, SiteContentError } from '../app/lib/siteContentModel.mjs';
import { validatePopupConfig } from '../app/lib/popupConfig.js';

const fail = code => { throw new SiteContentError(code); };
const tables = ['site_prices', 'site_discount_codes', 'site_settings'];
const canonical = value => JSON.stringify(sortJson(value));
function sortJson(value) {
  if (Array.isArray(value)) return value.map(sortJson);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortJson(value[key])]));
  return value;
}
function decode(value) {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 1) fail('UNSUPPORTED_FIELD');
  const [kind, data] = Object.entries(value)[0];
  switch (kind) {
    case 'stringValue': case 'timestampValue': return data;
    case 'booleanValue': return data;
    case 'nullValue': return null;
    case 'integerValue': {
      const integer = BigInt(data);
      if (integer > BigInt(Number.MAX_SAFE_INTEGER) || integer < BigInt(Number.MIN_SAFE_INTEGER)) fail('UNSAFE_INTEGER');
      return Number(integer);
    }
    case 'doubleValue':
      if (typeof data !== 'number' || !Number.isFinite(data)) fail('UNSUPPORTED_NUMBER');
      return data;
    case 'arrayValue': return (data.values || []).map(decode);
    case 'mapValue': return decodeFields(data.fields || {});
    default: fail('UNSUPPORTED_FIELD');
  }
}
const decodeFields = fields => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decode(value)]));
function sqlTime(value) {
  const match = typeof value === 'string' && value.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?(Z|[+-]\d\d:\d\d)$/);
  if (!match || /[1-9]/.test((match[2] || '').slice(6))) fail('UNSUPPORTED_DATE');
  const date = new Date(match[1] + match[3]);
  if (!Number.isFinite(date.getTime())) fail('UNSUPPORTED_DATE');
  return date.toISOString().slice(0, 19).replace('T', ' ') + '.' + (match[2] || '').padEnd(6, '0').slice(0, 6);
}

export async function loadSiteContentSnapshot(directory) {
  const manifest = await verifySnapshot(directory);
  if (manifest.scope && JSON.stringify(manifest.scope.rootCollections) !== JSON.stringify(['codigos_descuentos', 'precios', 'site-settings'])) fail('INCOMPLETE_SITE_SCOPE');
  const root = `projects/${manifest.projectId}/databases/${manifest.databaseId}/documents`;
  const result = { prices: [], discounts: [], settings: [], readTime: manifest.readTime };
  for (const entry of manifest.pages.filter(entry => entry.kind === 'documents' && entry.parent === root && ['precios', 'codigos_descuentos', 'site-settings'].includes(entry.collectionId))) {
    const raw = await readFile(path.join(directory, entry.file), 'utf8');
    if (createHash('sha256').update(raw).digest('hex') !== entry.sha256 || Buffer.byteLength(raw) !== entry.bytes) fail('BACKUP_CHANGED');
    for (const document of JSON.parse(raw).documents || []) {
      if (!document.fields && !document.createTime && !document.updateTime) fail('MISSING_SITE_DOCUMENT');
      const id = document.name.slice((root + '/' + entry.collectionId + '/').length);
      if (!validContentId(id)) fail('INVALID_DOCUMENT_ID');
      const fields = document.fields || {}, data = decodeFields(fields);
      const row = { id, fields, updatedAt: sqlTime(data.updatedAt || manifest.readTime) };
      if (entry.collectionId === 'precios') {
        if (typeof data.cantidad !== 'string' || data.cantidad.length > 512 || typeof data.precio !== 'number') fail('INVALID_SOURCE_PRICE');
        result.prices.push({ ...row, quantity: data.cantidad, amount: moneyDecimal(data.precio) });
      } else if (entry.collectionId === 'codigos_descuentos') {
        const code = typeof data.codigo === 'string' ? data.codigo : null;
        if (code !== null && code.length > 255) fail('INVALID_DISCOUNT_CODE');
        const amount = typeof data.descuento_por_jugador === 'number' && data.descuento_por_jugador >= 0
          ? moneyDecimal(data.descuento_por_jugador, { allowZero: true }) : null;
        result.discounts.push({ ...row, code, amount });
      } else {
        if (id !== 'editable-popup') fail('UNSUPPORTED_SITE_SETTING');
        validatePopupConfig(data);
        result.settings.push({ ...row, config: data });
      }
    }
  }
  if (!result.prices.length) fail('EMPTY_SOURCE_PRICES');
  return result;
}

export async function verifySiteContent(connection, snapshot) {
  for (const [table, expectedRows, project] of [
    ['site_prices', snapshot.prices, row => ({ id: row.id, quantity_text: row.quantity, price_amount: row.amount, source_fields: row.fields, updated_at_utc: row.updatedAt })],
    ['site_discount_codes', snapshot.discounts, row => ({ id: row.id, code: row.code, per_person_amount: row.amount, source_fields: row.fields, updated_at_utc: row.updatedAt })],
    ['site_settings', snapshot.settings, row => ({ id: row.id, config: row.config, source_fields: row.fields, updated_at_utc: row.updatedAt })],
  ]) {
    const [rows] = await connection.query(`SELECT CONVERT(id USING utf8mb4) document_id, t.* FROM ${table} t ORDER BY id`);
    if (rows.length !== expectedRows.length) fail('IMPORT_MISMATCH');
    const actual = new Map(rows.map(row => {
      const item = { ...row, id: row.document_id };
      delete item.document_id;
      for (const key of ['source_fields', 'config']) if (typeof item[key] === 'string') item[key] = JSON.parse(item[key]);
      return [item.id, item];
    }));
    for (const row of expectedRows) if (canonical(actual.get(row.id)) !== canonical(project(row))) fail('IMPORT_MISMATCH');
  }
  return { prices: snapshot.prices.length, discounts: snapshot.discounts.length, settings: snapshot.settings.length };
}

export async function importSiteContent(connection, snapshot) {
  try {
    await connection.beginTransaction();
    const [[state]] = await connection.execute('SELECT imported_at_utc FROM site_content_state WHERE id=1 FOR UPDATE');
    if (!state) fail('SCHEMA_NOT_PREPARED');
    if (state.imported_at_utc) fail('DESTINATION_NOT_EMPTY');
    for (const table of tables) {
      const [[row]] = await connection.query(`SELECT COUNT(*) count FROM ${table}`);
      if (Number(row.count) !== 0) fail('DESTINATION_NOT_EMPTY');
    }
    for (const row of snapshot.prices) await connection.execute(
      'INSERT INTO site_prices (id,quantity_text,price_amount,source_fields,updated_at_utc) VALUES (?,?,?,?,?)',
      [row.id, row.quantity, row.amount, JSON.stringify(row.fields), row.updatedAt],
    );
    for (const row of snapshot.discounts) await connection.execute(
      'INSERT INTO site_discount_codes (id,code,per_person_amount,source_fields,updated_at_utc) VALUES (?,?,?,?,?)',
      [row.id, row.code, row.amount, JSON.stringify(row.fields), row.updatedAt],
    );
    for (const row of snapshot.settings) await connection.execute(
      'INSERT INTO site_settings (id,config,source_fields,updated_at_utc) VALUES (?,?,?,?)',
      [row.id, JSON.stringify(row.config), JSON.stringify(row.fields), row.updatedAt],
    );
    const counts = await verifySiteContent(connection, snapshot);
    await connection.execute('UPDATE site_content_state SET imported_at_utc=UTC_TIMESTAMP(6),revision=revision+1 WHERE id=1');
    await connection.commit();
    return counts;
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Validar copia sin red: node scripts/import-site-content.mjs RUTA\nImportar a prueba: node scripts/import-site-content.mjs RUTA --database gamehouse_site_content_test --prepare-test --apply\nImportar a destino ya migrado: node scripts/import-site-content.mjs RUTA --database gamehouse_dashboard --apply\nComparar sin escribir: agregar --database BASE --verify-only. Nunca sobrescribe un destino con datos.');
    return;
  }
  const [directory, ...flags] = args;
  if (!directory) fail('INVALID_ARGUMENTS');
  let database;
  const options = new Set();
  for (let index = 0; index < flags.length; index++) {
    if (flags[index] === '--database' && !database) database = flags[++index];
    else if (['--apply', '--prepare-test', '--verify-only'].includes(flags[index]) && !options.has(flags[index])) options.add(flags[index]);
    else fail('INVALID_ARGUMENTS');
  }
  if ((options.size && !database) || (options.has('--apply') && options.has('--verify-only')) || (options.has('--prepare-test') && (!options.has('--apply') || database !== 'gamehouse_site_content_test'))) fail('INVALID_ARGUMENTS');
  const snapshot = await loadSiteContentSnapshot(directory);
  const counts = { prices: snapshot.prices.length, discounts: snapshot.discounts.length, settings: snapshot.settings.length };
  if (!database) { console.log(JSON.stringify({ validated: true, readTime: snapshot.readTime, counts, writes: false })); return; }
  if (!['gamehouse_dashboard', 'gamehouse_site_content_test'].includes(database) || (!options.has('--apply') && !options.has('--verify-only'))) fail('INVALID_ARGUMENTS');
  const [{ default: env }, { default: mysql }, { getDashboardDatabaseConfig }] = await Promise.all([
    import('@next/env'), import('mysql2/promise'), import('../app/lib/dashboard/database.mjs'),
  ]);
  env.loadEnvConfig(process.cwd(), undefined, { info() {}, error() {} });
  const connection = await mysql.createConnection({ ...getDashboardDatabaseConfig(), database });
  try {
    const [[target]] = await connection.query('SELECT DATABASE() name');
    if (target.name !== database) fail('WRONG_DATABASE');
    if (options.has('--prepare-test')) {
      const ddl = await readFile(new URL('../database/dashboard/008_site_content.sql', import.meta.url), 'utf8');
      for (const statement of ddl.split(';').map(value => value.trim()).filter(Boolean)) await connection.query(statement);
    }
    const result = options.has('--verify-only') ? await verifySiteContent(connection, snapshot) : await importSiteContent(connection, snapshot);
    console.log(JSON.stringify({ database, verified: true, imported: options.has('--apply'), readTime: snapshot.readTime, counts: result }));
  } finally { await connection.end(); }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    console.error('No se pudo completar la importación de contenido (' + (error.code || 'IMPORT_FAILED') + ').');
    process.exitCode = 1;
  });
}

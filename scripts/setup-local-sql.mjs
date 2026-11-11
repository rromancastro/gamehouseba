import mysql from 'mysql2/promise';
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { loadApplicationSnapshot, importApplicationSnapshot, verifyApplicationSnapshot } from './application-data-snapshot.mjs';
import { loadSiteContentSnapshot, importSiteContent, verifySiteContent } from './import-site-content.mjs';

const database = 'gamehouse_local_sql', configFile = '.env.sql-local.json';
const fail = code => { throw Object.assign(Error(code), { code }); };
let admin, db;
try {
  if (process.argv.length !== 2) fail('NO_ARGUMENTS_ALLOWED');
  const backups = [];
  for (const directory of await readdir('.env.backups', { withFileTypes: true })) if (directory.isDirectory()) {
    const location = path.resolve('.env.backups', directory.name);
    try { const manifest = JSON.parse(await readFile(path.join(location, 'manifest.json'), 'utf8')); if (manifest.complete) backups.push({ directory: location, manifest }); } catch {}
  }
  const full = backups.filter(item => item.manifest.version === 1 && !item.manifest.scope).sort((a, b) => b.manifest.readTime.localeCompare(a.manifest.readTime))[0];
  const site = backups.filter(item => item.manifest.scope?.rootCollections?.join(',') === 'codigos_descuentos,precios,site-settings').sort((a, b) => b.manifest.readTime.localeCompare(a.manifest.readTime))[0] || full;
  if (!full || !site) fail('LOCAL_BACKUP_REQUIRED');
  const snapshot = await loadApplicationSnapshot(full.directory), content = await loadSiteContentSnapshot(site.directory);
  console.log('Respaldos locales verificados. No se consulto Firestore.');
  admin = await mysql.createConnection({ host: '127.0.0.1', port: 3306, user: 'root', password: process.env.LOCAL_SQL_ROOT_PASSWORD || '', connectTimeout: 3000, multipleStatements: false, timezone: 'Z', dateStrings: true });
  const [[server]] = await admin.query('SELECT VERSION() AS version,@@port AS port'); if (Number(server.port) !== 3306) fail('WRONG_LOCAL_PORT');
  const [[existing]] = await admin.execute('SELECT COUNT(*) AS count FROM information_schema.TABLES WHERE TABLE_SCHEMA=?', [database]);
  if (Number(existing.count)) {
    const [[marker]] = await admin.execute("SELECT COUNT(*) AS count FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME='local_sql_setup'", [database]);
    if (!Number(marker.count)) fail('EXISTING_DATABASE_NOT_OWNED');
  }
  await admin.query('CREATE DATABASE IF NOT EXISTS gamehouse_local_sql CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
  await admin.changeUser({ database });
  await admin.query("CREATE TABLE IF NOT EXISTS local_sql_setup (id TINYINT UNSIGNED PRIMARY KEY,format VARCHAR(64) NOT NULL,source_read_time VARCHAR(40) NULL,created_at_utc DATETIME(6) NOT NULL) ENGINE=InnoDB");
  const [[marker]] = await admin.query('SELECT * FROM local_sql_setup WHERE id=1');
  if (marker && marker.format !== 'gamehouse-local-sql-v1') fail('EXISTING_DATABASE_NOT_OWNED');
  if (!marker) await admin.query("INSERT INTO local_sql_setup (id,format,created_at_utc) VALUES (1,'gamehouse-local-sql-v1',UTC_TIMESTAMP(6))");
  let config;
  try { config = JSON.parse(await readFile(configFile, 'utf8')); } catch (cause) { if (cause.code !== 'ENOENT') throw cause; }
  if (!config) config = { host: '127.0.0.1', port: 3306, database, user: 'gh_local_' + randomBytes(4).toString('hex'), password: randomBytes(24).toString('base64url') };
  if (config.host !== '127.0.0.1' || config.port !== 3306 || config.database !== database || !/^gh_local_[a-f0-9]{8}$/.test(config.user)) fail('INVALID_LOCAL_CONFIGURATION');
  for (const host of ['localhost', '127.0.0.1']) {
    await admin.query('CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?', [config.user, host, config.password]);
    await admin.query('GRANT SELECT,INSERT,UPDATE,DELETE,CREATE,ALTER,INDEX ON gamehouse_local_sql.* TO ?@?', [config.user, host]);
  }
  await writeFile(configFile, JSON.stringify(config, null, 2), { mode: 0o600 });
  await admin.query('CREATE TABLE IF NOT EXISTS dashboard_schema_migrations (version VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,checksum CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,applied_at_utc DATETIME(3) NOT NULL) ENGINE=InnoDB');
  const directory = new URL('../database/dashboard/', import.meta.url);
  for (const file of (await readdir(directory)).filter(name => /^\d+_[a-z0-9_]+\.sql$/.test(name)).sort()) {
    const sql = await readFile(new URL(file, directory), 'utf8'), checksum = createHash('sha256').update(sql).digest('hex');
    const [[applied]] = await admin.execute('SELECT checksum FROM dashboard_schema_migrations WHERE version=?', [file]);
    if (applied) { if (applied.checksum !== checksum) fail('LOCAL_SCHEMA_CHANGED'); continue; }
    for (const statement of sql.replace(/^--.*$/gm, '').split(';').map(value => value.trim()).filter(Boolean)) await admin.query(statement);
    await admin.execute('INSERT INTO dashboard_schema_migrations (version,checksum,applied_at_utc) VALUES (?,?,UTC_TIMESTAMP(3))', [file, checksum]);
  }
  db = await mysql.createConnection({ ...config, charset: 'utf8mb4', timezone: 'Z', dateStrings: true, supportBigNumbers: true, bigNumberStrings: true });
  await db.query("SET time_zone='+00:00'");
  const [[state]] = await db.query('SELECT * FROM app_data_state WHERE id=1');
  let imported;
  if (!state.imported_at_utc) { imported = await importApplicationSnapshot(db, snapshot, { local: true }); await verifyApplicationSnapshot(db, snapshot); await db.query('UPDATE app_data_state SET authority_ready=1 WHERE id=1'); }
  else { if (state.project_id !== snapshot.projectId) fail('LOCAL_PROJECT_CHANGED'); const [[count]] = await db.query('SELECT COUNT(*) AS count FROM app_data_documents'); imported = Number(count.count); }
  const [[siteState]] = await db.query('SELECT imported_at_utc FROM site_content_state WHERE id=1');
  const counts = !siteState.imported_at_utc ? await importSiteContent(db, content) : null;
  if (counts) await verifySiteContent(db, content);
  await admin.execute('UPDATE local_sql_setup SET source_read_time=? WHERE id=1', [state.snapshot_read_time || snapshot.readTime]);
  await mkdir('.env.audit', { recursive: true, mode: 0o700 });
  const report = { checkedAt: new Date().toISOString(), host: '127.0.0.1', port: 3306, database, serverVersion: server.version, documents: imported, site: counts, sourceSnapshot: full.directory, sourceReadTime: state.snapshot_read_time || snapshot.readTime, productionFirestoreReads: 0, productionWrites: 0 };
  await writeFile('.env.audit/local-sql-setup.json', JSON.stringify(report, null, 2), { mode: 0o600 }); console.log(JSON.stringify(report));
} catch (cause) { console.error('Preparacion local detenida (' + (cause.code || (/^[A-Z_]+$/.test(cause.message) ? cause.message : 'LOCAL_SETUP_FAILED')) + ').'); process.exitCode = 1; }
finally { await db?.end(); await admin?.end(); }

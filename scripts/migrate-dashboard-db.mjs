import nextEnv from '@next/env';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { openDashboardDatabase } from '../app/lib/dashboard/database.mjs';

nextEnv.loadEnvConfig(process.cwd());
let connection;
let locked = false;
let lockName;
try {
  connection = await openDashboardDatabase();
  lockName = 'gh-dashboard-' + createHash('sha256').update(process.env.MYSQL_DATABASE).digest('hex').slice(0,40);
  const [[lock]] = await connection.execute('SELECT GET_LOCK(?, 10) AS acquired', [lockName]);
  if (Number(lock.acquired) !== 1) throw new Error('No se pudo obtener el bloqueo de migracion.');
  locked = true;
  await connection.query(
    'CREATE TABLE IF NOT EXISTS dashboard_schema_migrations (' +
    'version VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, ' +
    'checksum CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, ' +
    'applied_at_utc DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
  );
  const directory = new URL('../database/dashboard/', import.meta.url);
  const files = (await readdir(directory)).filter(name => /^\d+_[a-z0-9_]+\.sql$/.test(name)).sort();
  for (const file of files) {
    const sql = await readFile(new URL(file, directory), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const [[applied]] = await connection.execute('SELECT checksum FROM dashboard_schema_migrations WHERE version = ?', [file]);
    if (applied) {
      if (applied.checksum !== checksum) throw new Error('La migracion aplicada fue modificada: ' + file);
      console.log('Ya aplicada: ' + file);
      continue;
    }
    // Files contain simple DDL statements, no procedures or semicolons in values.
    // MySQL DDL commits implicitly. CREATE IF NOT EXISTS allows retry after interruption.
    const statements = sql.replace(/^--.*$/gm, '').split(';').map(value => value.trim()).filter(Boolean);
    for (const statement of statements) await connection.query(statement);
    await connection.execute('INSERT INTO dashboard_schema_migrations (version, checksum, applied_at_utc) VALUES (?, ?, UTC_TIMESTAMP(3))', [file, checksum]);
    console.log('Aplicada: ' + file);
  }
  const [tables] = await connection.query("SHOW TABLES LIKE 'dashboard_%'");
  console.log('Tablas del dashboard: ' + tables.length);
  const [[counts]] = await connection.query('SELECT (SELECT COUNT(*) FROM dashboard_bookings) AS bookings, (SELECT COUNT(*) FROM dashboard_venues) AS venues, (SELECT COUNT(*) FROM dashboard_import_runs) AS imports');
  console.log('Reservas: ' + counts.bookings + ' | Sedes: ' + counts.venues + ' | Importaciones: ' + counts.imports);
} catch (error) {
  // Do not print driver errors containing SQL values or connection credentials.
  console.error('No se pudo completar la migracion: ' + (error.code || error.message));
  process.exitCode = 1;
} finally {
  if (connection) {
    try { if (locked) await connection.execute('SELECT RELEASE_LOCK(?)', [lockName]); }
    finally { await connection.end(); }
  }
}

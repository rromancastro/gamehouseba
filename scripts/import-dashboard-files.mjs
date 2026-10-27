// Consumes a locally validated export bundle. Never calls Bookeo or any HTTP API.
import nextEnv from '@next/env';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { openDashboardDatabase } from '../app/lib/dashboard/database.mjs';
import { normalizeBooking, utcDate } from '../app/lib/dashboard/bookingImport.mjs';
import { bumpReportRevision } from '../app/lib/dashboard/revision.mjs';

nextEnv.loadEnvConfig(process.cwd());
const args = process.argv.slice(2);
const input = args[args.indexOf('--input') + 1];
const apply = args.includes('--apply');
let db, locked = false;
try {
  if (!args.includes('--input') || !input) throw new Error('INPUT_REQUIRED');
  const bundle = JSON.parse(await readFile(resolve(input), 'utf8'));
  if (bundle.version !== 1 || bundle.summary.errors.length || !bundle.files.length) throw new Error('INVALID_BUNDLE');
  const ids = new Set();
  // Validate every source and every row before making any database changes.
  for (const file of bundle.files) {
    const hash = createHash('sha256').update(await readFile(file.sourcePath)).digest('hex');
    if (hash !== file.sha256) throw new Error('SOURCE_CHANGED');
    file.rows = file.records.map(record => {
      const booking = { ...record.booking, _source: { ...record.booking._source, sha256: hash } };
      const row = normalizeBooking(booking);
      if (ids.has(row.booking_number)) throw new Error('DUPLICATE_SOURCE_BOOKING');
      ids.add(row.booking_number);
      if (row.participants_count > 65535 || booking.startTime.slice(0, 10) < file.from || booking.startTime.slice(0, 10) > file.through) throw new Error('INVALID_ROW_RANGE');
      return row;
    });
  }
  db = await openDashboardDatabase();
  const [[lock]] = await db.query("SELECT GET_LOCK('dashboard-file-import',10) AS acquired");
  if (Number(lock.acquired) !== 1) throw new Error('IMPORT_BUSY');
  locked = true;
  const [existing] = await db.query('SELECT booking_number,payload_sha256 FROM dashboard_bookings');
  const existingIds = new Set(existing.map(row => row.booking_number));
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', files: bundle.files.length, records: ids.size, existing: existingIds.size, overlapping: [...ids].filter(id => existingIds.has(id)).length }));
  if (apply) {
    const directory = resolve('.cache/xls-import/backups', new Date().toISOString().replace(/[:.]/g, '-'));
    await mkdir(directory, { recursive: true });
    for (const table of ['dashboard_bookings','dashboard_booking_versions','dashboard_products','dashboard_import_runs','dashboard_file_imports']) {
      const [rows] = await db.query('SELECT * FROM ' + table);
      await writeFile(resolve(directory, table + '.json'), JSON.stringify(rows), { flag: 'wx', mode: 0o600 });
    }
    console.log('Copia previa guardada en la carpeta privada de importaciones.');
  }
  for (const file of bundle.files) {
    const [[done]] = await db.execute('SELECT source_sha256 FROM dashboard_file_imports WHERE source_sha256=?', [file.sha256]);
    if (done) { console.log(file.file + ': ya importado'); continue; }
    const rows = file.rows.filter(row => !existingIds.has(row.booking_number));
    if (!apply) { console.log(file.file + ': nuevas=' + rows.length + ', existentes=' + (file.rows.length - rows.length)); continue; }
    const runId = randomUUID();
    await db.beginTransaction();
    try {
      for (let offset = 0; offset < rows.length; offset += 100) {
        const batch = rows.slice(offset, offset + 100), keys = Object.keys(batch[0]);
        await db.query('INSERT INTO dashboard_bookings (' + keys.join(',') + ',synced_at_utc) VALUES ' + batch.map(() => '(' + keys.map(() => '?').join(',') + ',UTC_TIMESTAMP(3))').join(',') + ' ON DUPLICATE KEY UPDATE booking_number=dashboard_bookings.booking_number', batch.flatMap(row => Object.values(row)));
      }
      const [[count]] = await db.execute("SELECT COUNT(*) AS total FROM dashboard_bookings WHERE JSON_UNQUOTE(JSON_EXTRACT(raw_payload,'$._source.sha256'))=?", [file.sha256]);
      const inserted = Number(count.total);
      if (inserted > rows.length) throw new Error('UNEXPECTED_IMPORTED_COUNT');
      // Do not change product metadata or version ledgers: a historical file is
      // a baseline, and any subsequent live event must be allowed to supersede it.
      const end = new Date(file.through + 'T00:00:00-03:00');
      end.setUTCDate(end.getUTCDate() + 1);
      await db.execute("INSERT INTO dashboard_import_runs (id,range_start_utc,range_end_utc,filter_type,status,processed_count,started_at_utc,updated_at_utc,finished_at_utc) VALUES (?,?,?,'startTime','completed',?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))", [runId,utcDate(file.from + 'T00:00:00-03:00'),utcDate(end.toISOString()),file.rows.length]);
      await db.execute('INSERT INTO dashboard_file_imports (source_sha256,file_name,import_run_id,records_count,inserted_count,skipped_count,imported_at_utc,metadata) VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(3),?)', [file.sha256,file.file,runId,file.rows.length,inserted,file.rows.length-inserted,JSON.stringify({ ...file.stats,timezone:bundle.timezone,currency:bundle.currency })]);
      await bumpReportRevision(db);
      await db.commit();
      console.log(file.file + ': cargadas=' + inserted + ', preservadas=' + (file.rows.length-inserted));
    } catch (error) { await db.rollback(); throw error; }
  }
  const [after] = await db.query('SELECT booking_number,payload_sha256 FROM dashboard_bookings');
  const hashes = new Map(after.map(row => [row.booking_number,row.payload_sha256]));
  if (existing.some(row => hashes.get(row.booking_number) !== row.payload_sha256)) throw new Error('EXISTING_PAYLOAD_CHANGED');
  console.log('Reservas anteriores verificadas sin cambios. Total actual: ' + after.length);
} catch (error) {
  console.error('Importación detenida: ' + (error.code || error.message));
  process.exitCode = 1;
} finally {
  if (db) {
    if (locked) await db.query("SELECT RELEASE_LOCK('dashboard-file-import')");
    await db.end();
  }
}

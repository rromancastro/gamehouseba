// Explicit disaster recovery from the historical snapshot accepted by the owner.
// Does not contact Firestore or replace the existing site_* / dashboard_* data.
import nextEnv from '@next/env';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { loadApplicationSnapshot, importApplicationSnapshot, verifyApplicationSnapshot } from './application-data-snapshot.mjs';
import { getDashboardDatabasePool } from '../app/lib/dashboard/database.mjs';
import { verifyFreshMysqlBackup } from './application-data-preflight.mjs';

const acceptedTime = '2026-11-11T14:38:34.000Z';
const fail = code => { throw Error(code); };
let pool, db, locked = false;
try {
  const [directory, mode, ...extra] = process.argv.slice(2);
  if (!directory || extra.length || !['--verify-only', '--accept-data-loss-after-1138'].includes(mode)) fail('INVALID_RECOVERY_ARGUMENTS');
  const snapshot = await loadApplicationSnapshot(directory);
  if (snapshot.projectId !== 'game-house-5c6ee' || snapshot.databaseId !== '(default)' || snapshot.readTime !== acceptedTime || !snapshot.documents.length) fail('UNEXPECTED_RECOVERY_SNAPSHOT');
  if (mode === '--verify-only') {
    console.log(JSON.stringify({ verified: true, readTime: snapshot.readTime, documents: snapshot.documents.length, firestoreReads: 0 }));
  } else {
    if (process.platform !== 'linux' || process.getuid() !== 0) fail('ROOT_VPS_REQUIRED');
    nextEnv.loadEnvConfig(process.cwd());
    if (process.env.MYSQL_DATABASE !== 'gamehouse_dashboard') fail('UNEXPECTED_RECOVERY_DATABASE');
    const list = JSON.parse(execFileSync('pm2', ['jlist'], { encoding: 'utf8', timeout: 30000 }));
    const relevant = list.filter(p => /^game-house(?:-|$)|^gamehouse-dashboard(?:-|$)/.test(p.name));
    if (!relevant.length || relevant.some(p => p.pm2_env.status !== 'stopped' || p.pid > 0 || p.pm2_env.cron_restart)) fail('STOP_APPLICATION_AND_DISABLE_CRON_FIRST');
    const backup = await verifyFreshMysqlBackup(new Date(Date.now() - 3600000).toISOString().slice(0, 19).replace('T', ' '));
    pool = getDashboardDatabasePool(); db = await pool.getConnection();
    const [[lock]] = await db.query("SELECT GET_LOCK('gamehouse-offline-recovery', 0) AS acquired");
    if (Number(lock.acquired) !== 1) fail('RECOVERY_ALREADY_RUNNING');
    locked = true;
    const [[site]] = await db.query('SELECT imported_at_utc FROM site_content_state WHERE id=1');
    if (!site?.imported_at_utc) fail('EXISTING_SITE_SQL_NOT_READY');
    const [[state]] = await db.query('SELECT * FROM app_data_state WHERE id=1');
    if (state?.authority_ready) fail('SQL_ALREADY_AUTHORITATIVE');
    if (!state?.imported_at_utc) await importApplicationSnapshot(db, snapshot, { production: true });
    else if (state.snapshot_read_time !== acceptedTime || state.project_id !== snapshot.projectId || Number(state.revision) !== 1) fail('DIFFERENT_IMPORT_EXISTS');
    await db.beginTransaction();
    try {
      const [[current]] = await db.query('SELECT authority_ready,revision FROM app_data_state WHERE id=1 FOR UPDATE');
      if (current.authority_ready || Number(current.revision) !== 1) fail('SQL_CHANGED_DURING_RECOVERY');
      const documents = await verifyApplicationSnapshot(db, snapshot);
      await mkdir('.env.audit', { recursive: true, mode: 0o700 });
      const report = { kind: 'owner-accepted-historical-recovery', checkedAt: new Date().toISOString(), readTime: acceptedTime, documents, backup, firestoreReads: 0, laterSourceChangesExcluded: true };
      await writeFile('.env.audit/application-offline-recovery.json', JSON.stringify(report, null, 2), { mode: 0o600 });
      await db.query('UPDATE app_data_state SET authority_ready=1 WHERE id=1');
      await db.commit();
      console.log(JSON.stringify({ ...report, authorityReady: true, applicationRestarted: false }));
    } catch (cause) { await db.rollback(); throw cause; }
  }
} catch (cause) {
  console.error('Recuperacion detenida (' + (cause.code || (/^[A-Z_]+$/.test(cause.message) ? cause.message : 'OFFLINE_RECOVERY_FAILED')) + ').');
  process.exitCode = 1;
} finally {
  if (locked) await db.query("SELECT RELEASE_LOCK('gamehouse-offline-recovery')");
  db?.release(); await pool?.end();
}

import nextEnv from '@next/env';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { writeFile, mkdir } from 'node:fs/promises';
import { getDashboardDatabasePool } from '../app/lib/dashboard/database.mjs';
import { SqlDocumentStore } from '../app/lib/sqlDocumentStore.mjs';
import { DATA_CONTROL_PATH } from '../app/lib/applicationDataModel.mjs';
import { loadApplicationSnapshot, prepareApplicationTables, importApplicationSnapshot } from './application-data-snapshot.mjs';
import { readApplicationJournal, replayApplicationJournal, acknowledgeApplicationJournal } from './application-data-replay.mjs';
import { verifyApplicationReplica } from './application-data-verify.mjs';
import { sourceFencePreflight, verifyFreshMysqlBackup } from './application-data-preflight.mjs';
import { handoffApplicationData } from './application-data-handoff.mjs';

const fail = code => { throw Object.assign(Error(code), { code }); };
let native, pool;
try {
  const args = process.argv.slice(2), command = args.shift(), production = args.includes('--production');
  const options = args.filter(arg => arg !== '--production');
  if (!['init', 'status', 'import', 'replay', 'verify', 'preflight', 'handoff'].includes(command) || (command === 'import' ? options.length !== 1 : options.length !== 0)) fail('INVALID_ARGUMENTS');
  nextEnv.loadEnvConfig(process.cwd());
  if (process.env.FIRESTORE_EMULATOR_HOST) fail('EMULATOR_NOT_ALLOWED');
  if (!production) process.env.MYSQL_DATABASE = 'gamehouse_booking_state_test';
  if (process.env.MYSQL_DATABASE !== (production ? 'gamehouse_dashboard' : 'gamehouse_booking_state_test')) fail('UNEXPECTED_DATA_DATABASE');
  const account = process.env.FIREBASE_SERVICE_ACCOUNT_KEY ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY) : {
    projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  };
  const projectId = account.project_id || account.projectId;
  if (projectId !== 'game-house-5c6ee') fail('UNEXPECTED_FIREBASE_PROJECT');
  const app = getApps()[0] || initializeApp({ credential: cert(account) }); native = getFirestore(app);
  const controlRef = native.doc(DATA_CONTROL_PATH);
  if (command === 'init') {
    if (!production) fail('INIT_REQUIRES_PRODUCTION_FLAG');
    await native.runTransaction(async tx => {
      const control = await tx.get(controlRef);
      if (control.exists) { if (control.get('authority') !== 'firestore') fail('SOURCE_ALREADY_FENCED'); return; }
      tx.create(controlRef, { authority: 'firestore', format: 'gamehouse-data-authority-v1' });
    });
    console.log(JSON.stringify({ initialized: true, authority: 'firestore', publicTrafficChanged: false }));
  } else {
    pool = getDashboardDatabasePool();
    const [[database]] = await pool.query('SELECT DATABASE() AS db');
    if (database.db !== process.env.MYSQL_DATABASE) fail('DATABASE_MISMATCH');
    if (command === 'status') {
      const control = await controlRef.get(); let state = null;
      try { const [[row]] = await pool.query('SELECT schema_version,imported_at_utc,authority_ready,snapshot_read_time,revision FROM app_data_state WHERE id=1'); state = row || null; }
      catch (cause) { if (cause.code !== 'ER_NO_SUCH_TABLE') throw cause; }
      console.log(JSON.stringify({ database: database.db, authority: control.exists ? control.get('authority') : 'not-initialized', sql: state }));
    } else if (command === 'import') {
      const control = await controlRef.get(); if (control.get('authority') !== 'firestore') fail('SOURCE_NOT_FIRESTORE');
      const snapshot = await loadApplicationSnapshot(options[0]);
      if (snapshot.projectId !== projectId || snapshot.databaseId !== '(default)') fail('SNAPSHOT_PROJECT_MISMATCH');
      if (production) await sourceFencePreflight(app, native, { snapshotTime: snapshot.readTime });
      const db = await pool.getConnection();
      try { await prepareApplicationTables(db, { production }); const count = await importApplicationSnapshot(db, snapshot, { production }); console.log(JSON.stringify({ imported: count, database: database.db, authorityReady: false })); }
      finally { db.release(); }
    } else if (command === 'preflight' || command === 'handoff') {
      if (!production) fail('HANDOFF_REQUIRES_PRODUCTION_FLAG');
      const [[state]] = await pool.query('SELECT * FROM app_data_state WHERE id=1');
      if (!state?.imported_at_utc || state.authority_ready) fail('SQL_NOT_STANDBY');
      await sourceFencePreflight(app, native, { snapshotTime: state.snapshot_read_time });
      const backup = await verifyFreshMysqlBackup(state.imported_at_utc);
      if (command === 'preflight') console.log(JSON.stringify({ ready: true, backup, authorityChanged: false }));
      else {
        const report = await handoffApplicationData(native, new SqlDocumentStore(pool, { projectId }), { production });
        await writeFile('.env.audit/application-handoff.json', JSON.stringify({ checkedAt: new Date().toISOString(), ...report, backup }, null, 2), { mode: 0o600 });
        console.log(JSON.stringify(report));
      }
    } else {
      const store = new SqlDocumentStore(pool, { projectId });
      const captured = await readApplicationJournal(native);
      const replay = await replayApplicationJournal(store, captured.entries, { production });
      // A test copy never acknowledges the real source queue.
      if (command === 'replay') {
        if (production) await acknowledgeApplicationJournal(native, captured.entries);
        console.log(JSON.stringify({ ...replay, acknowledged: production, authorityChanged: false }));
      } else {
        const checked = await verifyApplicationReplica(native, pool, { readTime: captured.readTime });
        await mkdir('.env.audit', { recursive: true, mode: 0o700 });
        const report = { checkedAt: new Date().toISOString(), ...checked, database: database.db, readTime: captured.readTime.toDate().toISOString(), replay };
        await writeFile('.env.audit/application-replica-verification.json', JSON.stringify(report, null, 2), { mode: 0o600 });
        console.log(JSON.stringify(report));
      }
    }
  }
} catch (cause) { console.error('Operacion de migracion detenida (' + (cause.code || (/^[A-Z_]+$/.test(cause.message) ? cause.message : 'DATA_MIGRATION_FAILED')) + ').'); process.exitCode = 1; }
finally { await native?.terminate(); await pool?.end(); }

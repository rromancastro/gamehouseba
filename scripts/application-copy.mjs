import { execFileSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nextEnv from '@next/env';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setTimeout as delay } from 'node:timers/promises';
import { APPLICATION_ROOTS } from '../app/lib/applicationDataModel.mjs';
import { getDashboardDatabasePool } from '../app/lib/dashboard/database.mjs';
import { SqlDocumentStore } from '../app/lib/sqlDocumentStore.mjs';
import { sourceFencePreflight } from './application-data-preflight.mjs';
import { loadApplicationSnapshot, importApplicationSnapshot } from './application-data-snapshot.mjs';
import { readApplicationJournal, replayApplicationJournal, acknowledgeApplicationJournal } from './application-data-replay.mjs';
import { verifyApplicationReplica } from './application-data-verify.mjs';

const file = '.env.audit/application-copy.json', name = 'game-house-data-copy';
const fail = code => { throw Object.assign(Error(code), { code }); };
const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
let native, pool, plan;
try {
  const [command, ...extra] = process.argv.slice(2);
  if (process.platform !== 'linux' || process.getuid() !== 0 || extra.length || !['arm', 'run', 'status'].includes(command)) fail('INVALID_COPY_COMMAND');
  if (command === 'status') { const saved = JSON.parse(await readFile(file, 'utf8')); console.log(JSON.stringify(saved)); }
  else if (command === 'arm') {
    if (JSON.parse(run('pm2', ['jlist'])).some(p => p.name === name)) fail('COPY_ALREADY_EXISTS');
    const release = JSON.parse(await readFile('.env.audit/application-release.json', 'utf8')); if (release.phase !== 'active-bridge') fail('BRIDGE_NOT_PUBLIC');
    await writeFile(file, JSON.stringify({ phase: 'waiting', armedAt: new Date().toISOString(), authorityChanged: false }, null, 2), { flag: 'wx', mode: 0o600 });
    run('pm2', ['start', path.resolve('scripts/application-copy.mjs'), '--name', name, '--cwd', process.cwd(), '--interpreter', process.execPath, '--no-autorestart', '--', 'run']); run('pm2', ['save']);
    console.log(JSON.stringify({ phase: 'waiting', monitor: name, authorityChanged: false }));
  } else {
    plan = JSON.parse(await readFile(file, 'utf8')); if (plan.phase === 'ready') process.exit(0);
    const save = async phase => { plan.phase = phase; plan.updatedAt = new Date().toISOString(); await writeFile(file, JSON.stringify(plan, null, 2), { mode: 0o600 }); };
    nextEnv.loadEnvConfig(process.cwd()); if (process.env.FIRESTORE_EMULATOR_HOST || process.env.MYSQL_DATABASE !== 'gamehouse_dashboard') fail('UNEXPECTED_COPY_ENVIRONMENT');
    const account = process.env.FIREBASE_SERVICE_ACCOUNT_KEY ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY) : { projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n') };
    const projectId = account.project_id || account.projectId; if (projectId !== 'game-house-5c6ee') fail('UNEXPECTED_FIREBASE_PROJECT');
    const app = initializeApp({ credential: cert(account), projectId }, 'application-copy'); native = getFirestore(app);
    for (;;) {
      try { await sourceFencePreflight(app, native); break; }
      catch (cause) {
        if (!['LEGACY_WRITERS_NOT_RETIRED', 'LEGACY_CONNECTIONS_REMAIN', 'CLIENT_RULES_PROPAGATION_PENDING'].includes(cause.code)) throw cause;
        plan.waitingFor = cause.code; await save('waiting'); await delay(10000);
      }
    }
    delete plan.waitingFor;
    const env = { ...process.env, NODE_ENV: 'production', MYSQL_DATABASE: 'gamehouse_dashboard' }, execute = promisify(execFile);
    await save('backing-up-mysql'); run('bash', ['scripts/backup-dashboard.sh']);
    await execute(process.execPath, ['scripts/migrate-dashboard-db.mjs'], { env, timeout: 120000, maxBuffer: 1048576 });
    if (!plan.snapshot) {
      await save('capturing-firestore');
      const result = await execute(process.execPath, ['scripts/backup-firestore.mjs', '--collections', APPLICATION_ROOTS.join(',')], { env, timeout: 1200000, maxBuffer: 1048576 });
      const backup = JSON.parse(result.stdout.trim());
      if (!backup.verified || !path.resolve(backup.directory).startsWith(path.resolve('.env.backups') + path.sep)) fail('COPY_BACKUP_NOT_VERIFIED');
      plan.snapshot = backup.directory; plan.snapshotReadTime = backup.readTime; await save('snapshot-verified');
    }
    const snapshot = await loadApplicationSnapshot(plan.snapshot); await sourceFencePreflight(app, native, { snapshotTime: snapshot.readTime });
    pool = getDashboardDatabasePool();
    const [[state]] = await pool.query('SELECT * FROM app_data_state WHERE id=1');
    if (state.authority_ready) fail('SQL_ALREADY_AUTHORITATIVE');
    if (!state.imported_at_utc) {
      await save('importing'); const db = await pool.getConnection();
      try { plan.importedDocuments = await importApplicationSnapshot(db, snapshot, { production: true }); } finally { db.release(); }
    } else if (state.snapshot_read_time !== snapshot.readTime) fail('DIFFERENT_SNAPSHOT_ALREADY_IMPORTED');
    await save('replaying'); const store = new SqlDocumentStore(pool, { projectId });
    const captured = await readApplicationJournal(native); plan.replay = await replayApplicationJournal(store, captured.entries, { production: true });
    await save('verifying'); plan.verification = await verifyApplicationReplica(native, pool, { readTime: captured.readTime });
    await acknowledgeApplicationJournal(native, captured.entries);
    await save('backing-up-import'); run('bash', ['scripts/backup-dashboard.sh']);
    plan.authorityChanged = false; await save('ready'); console.log(JSON.stringify({ phase: plan.phase, verification: plan.verification, authorityChanged: false }));
  }
} catch (cause) {
  const code = cause.code && /^[A-Z_]+$/.test(cause.code) ? cause.code : /^[A-Z_]+$/.test(cause.message) ? cause.message : 'APPLICATION_COPY_FAILED';
  if (plan) { plan.failure = code; plan.phase = 'failed'; await writeFile(file, JSON.stringify(plan, null, 2), { mode: 0o600 }); }
  console.error('Copia detenida (' + code + '). La autoridad no se cambio.'); process.exitCode = 1;
} finally { await native?.terminate(); await pool?.end(); }

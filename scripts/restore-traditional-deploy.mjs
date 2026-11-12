// One-time return from the expenses release copy to the canonical Git checkout.
import { readFile, writeFile, mkdir, realpath, stat, rename, access, readdir, rm } from 'node:fs/promises';
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const canonical = '/var/www/gamehouseba', planFile = '/var/backups/gamehouse-expenses/deployment.json';
const fail = code => { throw Error(code); };
const run = (command, args, options = {}) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000, ...options });
const processes = () => JSON.parse(run('pm2', ['jlist']));
const exists = async file => { try { await access(file); return true; } catch { return false; } };
export function canonicalOverrides(env) {
  if (env.DOCUMENT_STORE_BACKEND !== 'mysql' || env.SITE_CONTENT_MYSQL_ENABLED !== 'true' || env.MYSQL_DATABASE !== 'gamehouse_dashboard' || env.LOCAL_SQL_MODE === 'true') fail('LIVE_SQL_CONFIGURATION_REQUIRED');
  if (!path.posix.isAbsolute(env.EXPENSE_UPLOAD_DIR || '') || env.EXPENSE_UPLOAD_DIR.startsWith('/var/www/')) fail('PERSISTENT_EXPENSE_UPLOAD_DIRECTORY_REQUIRED');
  const keys = Object.keys(env).filter(key => /^EXPENSE_[A-Z_]+$/.test(key) || ['DOCUMENT_STORE_BACKEND', 'DOCUMENT_DATA_PROJECT_ID', 'SITE_CONTENT_MYSQL_ENABLED', 'SITE_CONTENT_WRITES_PAUSED', 'BOOKING_CHANGE_JOURNAL_ENABLED'].includes(key));
  const overrides = Object.fromEntries(keys.map(key => [key, env[key]]));
  overrides.NEXT_BUILD_DIRECTORY = '.next'; overrides.NEXT_LOW_MEMORY_BUILD = 'true';
  for (const value of Object.values(overrides)) if (!/^[a-zA-Z0-9_@./:+-]*$/.test(String(value))) fail('ENVIRONMENT_VALUE_REQUIRES_REVIEW');
  return overrides;
}
export function isOldDeploymentPath(target) {
  return /^\/var\/www\/gamehouse-expenses-\d{13}-[a-f0-9]{8}$/.test(target) || /^\/var\/www\/gamehouseba\/\.next-release-[a-zA-Z0-9-]+$/.test(target) || ['/root/gamehouse-expenses-package', '/root/gamehouse-expenses.tar.gz'].includes(target);
}
async function cleanup() {
  const plan = JSON.parse(await readFile(planFile, 'utf8'));
  if (plan.phase !== 'traditional-active' || plan.directory !== canonical) fail('VERIFY_TRADITIONAL_DEPLOYMENT_FIRST');
  const entries = processes(), web = entries.find(item => item.name === 'game-house');
  if (!web || web.pm2_env.status !== 'online' || await realpath(web.pm2_env.pm_cwd) !== canonical || (web.pm2_env.NEXT_BUILD_DIRECTORY ?? web.pm2_env.env?.NEXT_BUILD_DIRECTORY) !== '.next') fail('CANONICAL_WEB_NOT_CONFIRMED');
  await health();
  const retiredNames = ['game-house-expenses-web', 'game-house-data', 'game-house-green'];
  for (const entry of entries.filter(item => retiredNames.includes(item.name))) if (entry.pm2_env.status !== 'stopped') fail('OLD_PROCESS_STILL_RUNNING');
  const candidates = [
    ...(await readdir('/var/www')).filter(name => /^gamehouse-expenses-\d{13}-[a-f0-9]{8}$/.test(name)).map(name => path.join('/var/www', name)),
    ...(await readdir(canonical)).filter(name => /^\.next-release-[a-zA-Z0-9-]+$/.test(name)).map(name => path.join(canonical, name)),
    '/root/gamehouse-expenses-package', '/root/gamehouse-expenses.tar.gz',
  ];
  const removable = [], skipped = [];
  for (const target of candidates) {
    if (!await exists(target)) continue;
    if (!isOldDeploymentPath(target) || await realpath(target) !== target) fail('CLEANUP_PATH_REQUIRES_REVIEW');
    const referenced = entries.filter(entry => !retiredNames.includes(entry.name)).some(entry => {
      const cwd = entry.pm2_env.pm_cwd || '/', build = entry.pm2_env.NEXT_BUILD_DIRECTORY ?? entry.pm2_env.env?.NEXT_BUILD_DIRECTORY;
      return [cwd, entry.pm2_env.pm_exec_path, build && path.resolve(cwd, build)].filter(Boolean).some(value => value === target || value.startsWith(target + '/'));
    });
    if (referenced) { skipped.push(target); continue; }
    removable.push({ target, kilobytes: Number(run('du', ['-sk', '--', target]).split(/\s+/)[0]) || 0 });
  }
  for (const entry of entries.filter(item => retiredNames.includes(item.name))) run('pm2', ['delete', entry.name]);
  let freed = 0;
  for (const { target, kilobytes } of removable) {
    // The exact absolute allowlist and realpath were verified above. Node rm
    // unlinks contained symlinks; it does not traverse the shared .data/.env.audit.
    if (!isOldDeploymentPath(target) || await realpath(target) !== target) fail('CLEANUP_TARGET_CHANGED');
    await rm(target, { recursive: true, force: false }); freed += kilobytes;
  }
  plan.oldCopiesRemovedAt = new Date().toISOString(); await atomic(planFile, JSON.stringify(plan, null, 2)); run('pm2', ['save']);
  console.log(JSON.stringify({ phase: 'cleaned', removed: removable.map(item => item.target), skippedReferencedPaths: skipped, approximateFreedMiB: Math.round(freed / 1024), databaseAndAttachmentsUntouched: true, backupsPreserved: true }));
}
async function atomic(file, contents) {
  const mode = await stat(file).then(info => info.mode & 0o777).catch(() => 0o600), temporary = file + '.' + randomUUID() + '.tmp';
  await writeFile(temporary, contents, { flag: 'wx', mode }); await rename(temporary, file);
}
async function health() {
  for (let attempt = 0; attempt < 25; attempt++) {
    try {
      let okay = true;
      for (const [route, status] of [['/es/admin', 200], ['/api/prices', 200], ['/api/admin/expenses', 401]]) {
        const response = await fetch('http://127.0.0.1:3004' + route, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
        await response.body?.cancel(); if (response.status !== status) okay = false;
      }
      if (okay) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  fail('CANONICAL_HEALTH_FAILED');
}
async function migrate() {
  if (process.platform !== 'linux' || process.getuid() !== 0) fail('LINUX_ROOT_VPS_REQUIRED');
  if (process.argv.length === 3 && process.argv[2] === '--cleanup') return cleanup();
  if (process.argv.length !== 2) fail('INVALID_ARGUMENTS');
  if (await realpath(process.cwd()) !== canonical || run('git', ['branch', '--show-current']).trim() !== 'main') fail('RUN_FROM_CANONICAL_MAIN_CHECKOUT');
  const entries = processes(), live = entries.find(item => item.name === 'game-house-expenses-web');
  const existingCanonical = entries.find(item => item.name === 'game-house');
  if (!live || live.pm2_env.status !== 'online') fail('CURRENT_EXPENSES_WEB_NOT_ONLINE');
  if (existingCanonical && existingCanonical.pm2_env.status !== 'stopped') fail('CANONICAL_PROCESS_ALREADY_RUNNING');
  const source = await realpath(live.pm2_env.pm_cwd), plan = JSON.parse(await readFile(planFile, 'utf8'));
  if (plan.phase !== 'active' || plan.directory !== source || !/^\/var\/www\/gamehouse-expenses-[a-zA-Z0-9-]+$/.test(source)) fail('CURRENT_RELEASE_NOT_CONFIRMED');
  const require = createRequire(path.join(source, 'package.json'));
  const loaded = require('@next/env').loadEnvConfig(source, false, { info() {}, error() {} });
  const liveEnv = { ...loaded.combinedEnv, ...live.pm2_env.env };
  for (const [key, value] of Object.entries(live.pm2_env)) if (/^[A-Z][A-Z0-9_]*$/.test(key) && ['string', 'number'].includes(typeof value)) liveEnv[key] = String(value);
  const overrides = canonicalOverrides(liveEnv), env = { ...liveEnv, ...overrides, NODE_ENV: 'production' };
  await health();
  const backup = '/var/backups/gamehouse-expenses/traditional-' + Date.now();
  await mkdir(backup, { mode: 0o700 });
  const envFiles = ['.env', '.env.local', '.env.production', '.env.production.local'];
  const previous = new Map();
  for (const name of envFiles) {
    const target = path.join(canonical, name);
    if (await exists(target)) { const content = await readFile(target, 'utf8'); previous.set(name, content); await writeFile(path.join(backup, name + '.before'), content, { mode: 0o600 }); }
    if (await exists(path.join(source, name))) await atomic(target, await readFile(path.join(source, name), 'utf8'));
  }
  let local = await readFile(path.join(canonical, '.env.production.local'), 'utf8').catch(() => '');
  for (const key of Object.keys(overrides)) local = local.replace(new RegExp('^(?:export[ \\t]+)?' + key + '[ \\t]*=.*\\r?\\n?', 'gm'), '');
  await atomic(path.join(canonical, '.env.production.local'), local + '\n' + Object.entries(overrides).map(([key, value]) => key + '=' + value).join('\n') + '\n');
  const oldCanonical = entries.find(item => item.name === 'game-house-data');
  if (oldCanonical?.pm2_env.status === 'online') {
    if (await realpath(oldCanonical.pm2_env.pm_cwd) !== canonical) fail('OLD_CANONICAL_PROCESS_CHANGED');
    run('pm2', ['stop', 'game-house-data']);
  }
  console.log('Compilando en /var/www/gamehouseba/.next. La web actual continúa en la copia temporal…');
  let switched = false, workerChanged = false;
  try {
    const { buildMemory } = await import('./application-release.mjs');
    const releaseMemory = await buildMemory();
    try {
      await new Promise((resolve, reject) => {
        const log = createWriteStream(path.join(backup, 'build.log'), { mode: 0o600 });
        const child = spawn('npm', ['run', 'build'], { cwd: canonical, env: { ...env, FIRESTORE_EMULATOR_HOST: '127.0.0.1:1' }, stdio: ['ignore', 'pipe', 'pipe'] });
        child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false });
        child.once('error', error => { log.end(); reject(error); }); child.once('exit', code => { log.end(); code === 0 ? resolve() : reject(Error('CANONICAL_BUILD_FAILED')); });
      });
    } finally { await releaseMemory(); }
    if (!(await readFile('.next/BUILD_ID', 'utf8')).trim()) fail('CANONICAL_BUILD_NOT_READY');
    const latest = processes().find(item => item.name === 'game-house-expenses-web');
    if (!latest || latest.pid !== live.pid || latest.pm2_env.pm_cwd !== source) fail('LIVE_WEB_CHANGED_DURING_BUILD');
    if (existingCanonical) run('pm2', ['delete', 'game-house']);
    switched = true;
    run('pm2', ['stop', 'game-house-expenses-web']);
    run('pm2', ['start', path.join(canonical, 'ecosystem.production.config.cjs'), '--only', 'game-house'], { env });
    await health();
    const oldWorker = processes().find(item => item.name === 'game-house-expenses');
    workerChanged = true;
    if (oldWorker) run('pm2', ['delete', 'game-house-expenses'], { timeout: 210000 });
    if (env.EXPENSE_NOTIFICATIONS_ENABLED === 'true') run('pm2', ['start', path.join(canonical, 'ecosystem.production.config.cjs'), '--only', 'game-house-expenses'], { env });
    const active = processes();
    for (const name of ['game-house', ...(env.EXPENSE_NOTIFICATIONS_ENABLED === 'true' ? ['game-house-expenses'] : [])]) {
      const item = active.find(entry => entry.name === name);
      if (!item || item.pm2_env.status !== 'online' || await realpath(item.pm2_env.pm_cwd) !== canonical) fail('CANONICAL_PROCESS_NOT_CONFIRMED');
    }
    const { waitForPublicExpenses } = await import('./deploy-expenses-vps.mjs');
    await waitForPublicExpenses();
    plan.phase = 'traditional-active'; plan.previousDirectory = source; plan.directory = canonical; plan.build = '.next'; plan.traditionalBackup = backup;
    await atomic(planFile, JSON.stringify(plan, null, 2)); run('pm2', ['save']);
    console.log(JSON.stringify({ phase: 'traditional-active', directory: canonical, webProcess: 'game-house', build: '.next', attachments: env.EXPENSE_UPLOAD_DIR, oldCopyPreservedUntilVerification: true, backup }));
  } catch (error) {
    if (switched) {
      const failed = processes().find(item => item.name === 'game-house'); if (failed) run('pm2', ['stop', 'game-house']);
      run('pm2', ['restart', 'game-house-expenses-web', '--update-env'], { env: liveEnv }); await health();
    }
    if (workerChanged) {
      const worker = processes().find(item => item.name === 'game-house-expenses'); if (worker) run('pm2', ['delete', 'game-house-expenses'], { timeout: 210000 });
      if (liveEnv.EXPENSE_NOTIFICATIONS_ENABLED === 'true') run('pm2', ['start', path.join(source, 'ecosystem.expenses.config.cjs')], { env: liveEnv });
    }
    for (const [name, content] of previous) await atomic(path.join(canonical, name), content);
    run('pm2', ['save']); throw error;
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) migrate().catch(error => {
  console.error('Cambio detenido:', /^[A-Z_]+$/.test(error.message) ? error.message : 'TRADITIONAL_DEPLOY_FAILED'); process.exitCode = 1;
});

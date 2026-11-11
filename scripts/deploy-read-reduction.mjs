import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, realpath, rename, stat } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { compile, buildMemory } from './application-release.mjs';
import { persistRuntimeBackend } from './application-runtime-env.mjs';
import { scriptIsMain } from './script-main.mjs';

const file = '.env.audit/read-reduction-deployment.json', appName = 'game-house-lowreads';
const run = (command, args, env) => execFileSync(command, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
const processes = () => JSON.parse(run('pm2', ['jlist']));
const value = (entry, key) => entry?.pm2_env[key] ?? entry?.pm2_env.env?.[key];
const fail = code => { throw Object.assign(Error(code), { code }); };
const hash = contents => createHash('sha256').update(contents).digest('hex');
export function lowReadEnvironment(current, build, cwd) {
  if (current?.name !== 'game-house-data' || current.pm2_env.status !== 'online' || path.resolve(current.pm2_env.pm_cwd) !== path.resolve(cwd) || value(current, 'DOCUMENT_STORE_BACKEND') !== 'firestore' || value(current, 'SITE_CONTENT_MYSQL_ENABLED') !== 'true' || value(current, 'BOOKING_CHANGE_JOURNAL_ENABLED') !== 'false') fail('NATIVE_PROCESS_NOT_CONFIRMED');
  if (!/^\.next-release-data-[a-f0-9]+-\d+$/.test(build)) fail('INVALID_READ_REDUCTION_BUILD');
  const inherited = Object.fromEntries(Object.entries(current.pm2_env.env || {}).filter(([, item]) => typeof item === 'string' || typeof item === 'number').map(([key, item]) => [key, String(item)]));
  const env = { ...process.env, ...inherited, NODE_ENV: 'production', DOCUMENT_STORE_BACKEND: 'firestore', BOOKING_CHANGE_JOURNAL_ENABLED: 'false', SITE_CONTENT_MYSQL_ENABLED: 'true', SITE_CONTENT_WRITES_PAUSED: 'false', MYSQL_DATABASE: 'gamehouse_dashboard', NEXT_BUILD_DIRECTORY: build, NEXT_LOW_MEMORY_BUILD: 'true', LOCAL_SQL_MODE: 'false' };
  delete env.FIRESTORE_EMULATOR_HOST; delete env.FIREBASE_AUTH_EMULATOR_HOST; return env;
}
export function lowReadProxy(original) {
  const expression = /(^[ \t]*proxy_pass[ \t]+http:\/\/127\.0\.0\.1:)3002(;[^\n]*$)/gm;
  if ((original.match(expression) || []).length !== 1 || (original.match(/\bproxy_pass\b/g) || []).length !== 1) fail('READ_REDUCTION_PROXY_MISMATCH');
  return original.replace(expression, (_line, prefix, suffix) => prefix + '3003' + suffix);
}
async function health(port) {
  // These routes use the existing SQL site tables or reject unauthenticated
  // requests before database access. Never probe Bookeo or admin data here.
  for (const route of ['/api/prices', '/api/popup']) {
    const response = await fetch(`http://127.0.0.1:${port}${route}`, { signal: AbortSignal.timeout(15000) }); await response.body?.cancel(); if (response.status !== 200) fail('SQL_SITE_HEALTH_FAILED');
  }
  for (const route of ['/api/admin/booking-status', '/api/admin/gift-cards']) {
    const response = await fetch(`http://127.0.0.1:${port}${route}`, { signal: AbortSignal.timeout(10000) }); await response.body?.cancel(); if (response.status !== 401) fail('ADMIN_AUTH_CHECK_FAILED');
  }
}
async function atomic(file, contents) {
  const info = await stat(file), temporary = path.join(path.dirname(file), '.gamehouse-lowreads-' + randomUUID());
  await writeFile(temporary, contents, { flag: 'wx', mode: info.mode & 0o777 }); await rename(temporary, file);
}
async function main(args) {
  if (process.platform !== 'linux' || process.getuid() !== 0 || args.length !== 1 || !['deploy', 'retire', 'status'].includes(args[0])) fail('INVALID_READ_REDUCTION_COMMAND');
  const [command] = args;
  if (command === 'status') {
    const plan = JSON.parse(await readFile(file, 'utf8')), current = processes().find(p => p.name === appName);
    console.log(JSON.stringify({ phase: plan.phase, proxyMatches: hash(await readFile(plan.site, 'utf8')) === plan.afterHash, status: current?.pm2_env.status, backend: value(current, 'DOCUMENT_STORE_BACKEND'), journal: value(current, 'BOOKING_CHANGE_JOURNAL_ENABLED'), oldProcessRetired: !!plan.retiredAt })); return;
  }
  if (command === 'retire') {
    const plan = JSON.parse(await readFile(file, 'utf8')); let idleSince;
    for (;;) {
      if (hash(await readFile(plan.site, 'utf8')) !== plan.afterHash) fail('READ_REDUCTION_PROXY_CHANGED');
      const current = processes().find(p => p.name === appName);
      if (current?.pm2_env.status !== 'online' || value(current, 'DOCUMENT_STORE_BACKEND') !== 'firestore') fail('LOW_READ_PROCESS_CHANGED');
      const workers = /nginx: worker process is shutting down/.test(run('ps', ['-eo', 'args']));
      const connections = /(?:127\.0\.0\.1|\]):3002\b/.test(run('ss', ['-Htn', 'state', 'established']));
      if (workers || connections) idleSince = undefined; else idleSince ??= Date.now();
      if (idleSince && Date.now() - idleSince >= 60000) {
        const old = processes().find(p => p.name === 'game-house-data');
        if (old && (old.pm_id !== plan.old.id || old.pid !== plan.old.pid || old.pm2_env.pm_uptime !== plan.old.uptime)) fail('PREVIOUS_PROCESS_CHANGED');
        await health(3003); if (old) run('pm2', ['delete', 'game-house-data']);
        plan.retiredAt = new Date().toISOString(); await writeFile(file, JSON.stringify(plan, null, 2), { mode: 0o600 }); run('pm2', ['save']); console.log(JSON.stringify({ oldProcessRetired: true, publicProcessRestarted: false })); return;
      }
      await delay(10000);
    }
  }
  const list = processes(); if (list.some(p => p.name === appName)) fail('LOW_READ_INSTANCE_ALREADY_EXISTS');
  const current = list.find(p => p.name === 'game-house-data'), commit = run('git', ['rev-parse', '--short=12', 'HEAD']).trim(), build = '.next-release-data-' + commit + '-' + Date.now();
  const env = lowReadEnvironment(current, build, process.cwd());
  for (const name of ['game-house-data-copy', 'game-house-data-drain', 'game-house-drain']) { const job = list.find(p => p.name === name); if (job?.pm2_env.status === 'online') fail('MIGRATION_JOB_STILL_RUNNING'); }
  const site = await realpath('/etc/nginx/sites-enabled/gamehouse'); if (!site.startsWith('/etc/nginx/sites-available/')) fail('UNEXPECTED_NGINX_PATH');
  const original = await readFile(site, 'utf8'), candidate = lowReadProxy(original), backup = '/var/backups/gamehouse-application/lowreads-' + Date.now();
  await mkdir(backup, { recursive: true, mode: 0o700 }); await writeFile(path.join(backup, 'nginx.conf'), original, { flag: 'wx', mode: 0o600 });
  await writeFile(path.join(backup, 'pm2-before.json'), JSON.stringify(list, null, 2), { flag: 'wx', mode: 0o600 });
  await persistRuntimeBackend('firestore', backup);
  for (const name of ['game-house-data-copy', 'game-house-data-drain', 'game-house-drain']) if (list.some(p => p.name === name)) run('pm2', ['delete', name]);
  const releaseMemory = await buildMemory();
  // The build cannot contact production Firestore, even if a future static
  // page accidentally requests it. The runtime environment has no emulator.
  try { await compile({ ...env, FIRESTORE_EMULATOR_HOST: '127.0.0.1:1' }); } finally { await releaseMemory(); }
  if (!(await readFile(path.join(build, 'BUILD_ID'), 'utf8')).trim()) fail('LOW_READ_BUILD_NOT_READY');
  run('pm2', ['start', path.resolve('node_modules/next/dist/bin/next'), '--name', appName, '--cwd', process.cwd(), '--interpreter', process.execPath, '--', 'start', '--hostname', '127.0.0.1', '--port', '3003'], env);
  let ready = false; for (let i = 0; i < 20; i++) { try { await health(3003); ready = true; break; } catch { await delay(1000); } }
  if (!ready) fail('LOW_READ_INSTANCE_NOT_READY');
  if (hash(await readFile(site, 'utf8')) !== hash(original)) fail('NGINX_CHANGED_DURING_BUILD');
  run('nginx', ['-t']); await atomic(site, candidate);
  try { run('nginx', ['-t']); run('systemctl', ['reload', 'nginx']); }
  catch { await atomic(site, original); run('nginx', ['-t']); run('systemctl', ['reload', 'nginx']); fail('LOW_READ_PROXY_ROLLED_BACK'); }
  const plan = { phase: 'active', site, afterHash: hash(candidate), backup, build, backend: 'firestore', migrationReads: false, old: { id: current.pm_id, pid: current.pid, uptime: current.pm2_env.pm_uptime } };
  await writeFile(file, JSON.stringify(plan, null, 2), { mode: 0o600 });
  run('pm2', ['start', path.resolve('scripts/deploy-read-reduction.mjs'), '--name', 'game-house-lowreads-drain', '--cwd', process.cwd(), '--interpreter', process.execPath, '--no-autorestart', '--', 'retire']); run('pm2', ['save']);
  console.log(JSON.stringify({ phase: 'active', backend: 'firestore', migrationReads: false, sharedPanelListeners: true, previousProcessRestarted: false }));
}
if (scriptIsMain(import.meta.url)) main(process.argv.slice(2)).catch(cause => { console.error('Reduccion de lecturas detenida (' + (/^[A-Z_]+$/.test(cause.message) ? cause.message : 'READ_REDUCTION_FAILED') + ').'); process.exitCode = 1; });

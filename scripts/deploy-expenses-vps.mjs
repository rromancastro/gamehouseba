// Execute the reviewed package on the existing VPS. Never copies a local DB/env.
import { readFile, writeFile, mkdir, realpath, stat, lstat, cp, symlink, rename, access } from 'node:fs/promises';
import { createWriteStream, createReadStream } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = '/var/backups/gamehouse-expenses', planFile = root + '/deployment.json';
const packageRoot = fileURLToPath(new URL('../', import.meta.url));
const fail = code => { throw Object.assign(Error(code), { code }); };
const digest = data => createHash('sha256').update(data).digest('hex');
export const sourceDigest = data => digest(String(data).replace(/\r\n/g, '\n'));
const run = (command, args, options = {}) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000, ...options });
const list = () => JSON.parse(run('pm2', ['jlist']));
const exists = async file => { try { await access(file); return true; } catch { return false; } };
const writePrivate = (file, data) => writeFile(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2), { mode: 0o600 });
export function verifySharpDependency(require) {
  // Sharp does not export package.json. Its supported entry point reports
  // the loaded native module version and also verifies that it can load.
  if (require('sharp').versions?.sharp !== '0.35.4') fail('SHARP_DEPENDENCY_REQUIRES_INSTALL');
}
export function expensesProxyConfig(original, oldPort, newPort) {
  if (!original.includes('gamehouseba.com') || !Number.isInteger(oldPort) || !Number.isInteger(newPort) || oldPort === newPort) fail('UNEXPECTED_EXPENSE_PROXY');
  const expression = new RegExp('(^[ \\t]*proxy_pass[ \\t]+http://127\\.0\\.0\\.1:)' + oldPort + '(;[^\\n]*$)', 'gm');
  if ((original.match(expression) || []).length !== 1 || (original.match(/\bproxy_pass\b/g) || []).length !== 1) fail('UNEXPECTED_EXPENSE_PROXY');
  let candidate = original.replace(expression, (_match, prefix, suffix) => prefix + newPort + suffix);
  const location = /\blocation\s+[^{};]+\{[^{}]*\bproxy_pass\s+http:\/\/127\.0\.0\.1:\d+;[^{}]*\}/g;
  if ((candidate.match(location) || []).length !== 1) fail('UPLOAD_LOCATION_REQUIRES_REVIEW');
  candidate = candidate.replace(location, block => {
    if (/\bclient_max_body_size\s+[^\d\s]/.test(block)) fail('VARIABLE_BODY_LIMIT_REQUIRES_REVIEW');
    if (!/\bclient_max_body_size\b/.test(block)) return block.replace('{', '{\n        client_max_body_size 12m;');
    return block.replace(/\bclient_max_body_size\s+(\d+)([kKmMgG]?)\s*;/g, (line, amount, unit) => {
      const bytes = Number(amount) * ({ k: 1024, m: 1024 ** 2, g: 1024 ** 3 }[unit.toLowerCase()] || 1);
      return bytes === 0 || bytes >= 12 * 1024 ** 2 ? line : 'client_max_body_size 12m;';
    });
  });
  return candidate;
}
export function expenseEnvironment(base, build, uploadDirectory, enabled = false) {
  if (base.DOCUMENT_STORE_BACKEND !== 'mysql' || base.SITE_CONTENT_MYSQL_ENABLED !== 'true' || base.MYSQL_DATABASE !== 'gamehouse_dashboard' || base.LOCAL_SQL_MODE === 'true' || base.FIREBASE_AUTH_EMULATOR_HOST || base.FIRESTORE_EMULATOR_HOST) fail('ACTIVE_SQL_RUNTIME_REQUIRED');
  return { ...base, NODE_ENV: 'production', NEXT_BUILD_DIRECTORY: build, NEXT_LOW_MEMORY_BUILD: 'true',
    EXPENSE_UPLOAD_DIR: uploadDirectory, EXPENSE_NOTIFICATIONS_ENABLED: enabled ? 'true' : 'false',
    EXPENSE_WHATSAPP_TEMPLATE: base.EXPENSE_WHATSAPP_TEMPLATE || 'solicitud_gasto_v1', EXPENSE_WHATSAPP_IMAGE_TEMPLATE: base.EXPENSE_WHATSAPP_IMAGE_TEMPLATE || 'solicitud_gasto_imagen_v1',
    EXPENSE_WHATSAPP_DOCUMENT_TEMPLATE: base.EXPENSE_WHATSAPP_DOCUMENT_TEMPLATE || 'solicitud_gasto_documento_v1', EXPENSE_WHATSAPP_LANGUAGE: base.EXPENSE_WHATSAPP_LANGUAGE || 'es_AR',
    EXPENSE_WHATSAPP_COMMENTS_ENABLED: base.EXPENSE_WHATSAPP_COMMENTS_ENABLED === 'true' ? 'true' : 'false' };
}
async function atomic(file, contents) {
  const information = await stat(file), temporary = path.join(path.dirname(file), '.expenses-' + randomUUID());
  await writeFile(temporary, contents, { flag: 'wx', mode: information.mode & 0o777 }); await rename(temporary, file);
}
async function currentRuntime() {
  const current = list().find(entry => entry.name === 'game-house-data');
  if (!current || current.pm2_env.status !== 'online') fail('CURRENT_WEB_NOT_ONLINE');
  const directory = await realpath(current.pm2_env.pm_cwd);
  if (directory !== await realpath('/var/www/gamehouseba')) fail('CURRENT_WEB_DIRECTORY_CHANGED');
  const require = createRequire(path.join(directory, 'package.json'));
  const loaded = require('@next/env').loadEnvConfig(directory, false, { info() {}, error() {} });
  const env = { ...loaded.combinedEnv, ...current.pm2_env.env };
  for (const [key, item] of Object.entries(current.pm2_env)) if (/^[A-Z][A-Z0-9_]*$/.test(key) && ['string', 'number'].includes(typeof item)) env[key] = String(item);
  return { current, directory, require, env };
}
async function backupMysql(backupDirectory) {
  const file = path.join(backupDirectory, 'database.sql.gz');
  await new Promise((resolve, reject) => {
    const output = createWriteStream(file, { flags: 'wx', mode: 0o600 });
    const dump = spawn('mysqldump', ['--user=root', '--protocol=socket', '--single-transaction', '--quick', '--no-tablespaces', '--set-gtid-purged=OFF', 'gamehouse_dashboard'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const gzip = spawn('gzip', ['-c'], { stdio: ['pipe', 'pipe', 'pipe'] });
    dump.stderr.resume(); gzip.stderr.resume(); dump.stdout.pipe(gzip.stdin); gzip.stdout.pipe(output);
    const done = child => new Promise((yes, no) => { child.once('error', no); child.once('exit', code => code === 0 ? yes() : no(Error('MYSQL_BACKUP_FAILED'))); });
    const written = new Promise((yes, no) => { output.once('finish', yes); output.once('error', no); });
    gzip.stdin.on('error', () => {});
    Promise.all([done(dump), done(gzip), written]).then(resolve, error => { dump.kill(); gzip.kill(); reject(error); });
  });
  if ((await stat(file)).size < 100) fail('MYSQL_BACKUP_EMPTY');
  run('gzip', ['-t', file]);
  const hash = createHash('sha256'); for await (const chunk of createReadStream(file)) hash.update(chunk);
  await writePrivate(file + '.sha256', hash.digest('hex') + '  database.sql.gz\n');
}
async function verifyAccounts(require, env) {
  const { initializeApp, cert, deleteApp } = require('firebase-admin/app');
  const account = env.FIREBASE_SERVICE_ACCOUNT_KEY ? JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_KEY) : { projectId: env.FIREBASE_PROJECT_ID, clientEmail: env.FIREBASE_CLIENT_EMAIL, privateKey: env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n') };
  const app = initializeApp({ credential: cert(account) }, 'expense-preflight-' + randomUUID());
  try {
    const emails = ['flucero.gamehouse@gmail.com', 'emilianotaffarel50@gmail.com', 'eventos@gamehouseba.com', 'luksariel.lr@gmail.com', 'ivan.gamehouse1022@gmail.com', 'gamehouse@admin.com'];
    const result = await require('firebase-admin/auth').getAuth(app).getUsers(emails.map(email => ({ email })));
    const missing = [...result.notFound.map(identity => identity.email), ...result.users.filter(user => user.disabled).map(user => user.email)];
    if (missing.length) { console.error('Cuentas faltantes o deshabilitadas:', missing.join(', ')); fail('FIREBASE_ACCOUNTS_REQUIRE_REVIEW'); }
    console.log('Cuentas de empleados, Iván y Macarena verificadas. No se crearon usuarios ni se enviaron correos.');
  } finally { await deleteApp(app); }
}
async function checkHealth(port) {
  for (const [route, status] of [['/es/admin', 200], ['/api/prices', 200], ['/api/popup', 200], ['/api/admin/access', 401], ['/api/admin/expenses', 401], ['/api/admin/expenses/00000000-0000-0000-0000-000000000000/attachment', 401], ['/api/admin/gift-cards', 401], ['/api/admin/whatsapp-messages', 401]]) {
    const response = await fetch(`http://127.0.0.1:${port}${route}`, { signal: AbortSignal.timeout(20000), redirect: 'manual' });
    await response.body?.cancel(); if (response.status !== status) fail('HEALTH_FAILED_' + status + '_' + response.status);
  }
}
export async function waitForPublicExpenses({ request = fetch, pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)), attempts = 20, report = console.log } = {}) {
  // nginx -s reload returns after signaling the master. Old workers can still
  // serve a request while the new configuration is being installed.
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await request('https://gamehouseba.com/api/admin/expenses', { signal: AbortSignal.timeout(10000), redirect: 'manual', headers: { 'Cache-Control': 'no-cache', Connection: 'close' } });
      const status = response.status, location = response.headers.get('location');
      await response.body?.cancel();
      if (status === 401) return;
      // Only expose routing metadata, never response bodies or runtime secrets.
      report(JSON.stringify({ check: 'public-expenses', attempt, status, ...(location ? { location: new URL(location, 'https://gamehouseba.com').origin } : {}) }));
    } catch (error) { report(JSON.stringify({ check: 'public-expenses', attempt, error: error.name === 'TimeoutError' ? 'TIMEOUT' : 'CONNECTION_FAILED' })); }
    if (attempt < attempts) await pause(1000);
  }
  fail('PUBLIC_EXPENSE_ROUTE_CHECK_FAILED');
}
async function migrate(require, env, directory) {
  const db = await require('mysql2/promise').createConnection({ host: env.MYSQL_HOST, port: Number(env.MYSQL_PORT), user: env.MYSQL_USER, password: env.MYSQL_PASSWORD, database: env.MYSQL_DATABASE, multipleStatements: false });
  const lock = 'gh-dashboard-' + digest(env.MYSQL_DATABASE).slice(0, 40); let locked = false;
  try {
    const [[authority]] = await db.query('SELECT authority_ready FROM app_data_state WHERE id=1');
    if (Number(authority?.authority_ready) !== 1) fail('MYSQL_AUTHORITY_NOT_READY');
    const [[result]] = await db.execute('SELECT GET_LOCK(?, 10) AS acquired', [lock]);
    if (Number(result.acquired) !== 1) fail('MIGRATION_LOCK_UNAVAILABLE'); locked = true;
    for (const file of ['010_expense_requests.sql', '011_expense_numbers.sql', '012_expense_payment_notifications.sql', '013_expense_whatsapp_comments.sql']) {
      const sql = await readFile(path.join(directory, 'database/dashboard', file), 'utf8');
      const [[existing]] = await db.execute('SELECT checksum FROM dashboard_schema_migrations WHERE version = ?', [file]);
      if (existing && existing.checksum !== digest(sql)) fail('EXPENSE_MIGRATION_CHECKSUM_CHANGED');
      if (!existing) {
        for (const statement of sql.split(';').map(item => item.trim()).filter(Boolean)) await db.query(statement);
        await db.execute('INSERT INTO dashboard_schema_migrations (version, checksum, applied_at_utc) VALUES (?, ?, UTC_TIMESTAMP(3))', [file, digest(sql)]);
      }
    }
    const [[counts]] = await db.query("SELECT (SELECT COUNT(*) FROM admin_expense_requests) AS requests, (SELECT COUNT(*) FROM admin_expense_notifications WHERE state IN ('queued','sending')) AS queued");
    return { requests: Number(counts.requests), queued: Number(counts.queued) };
  } finally { if (locked) await db.execute('SELECT RELEASE_LOCK(?)', [lock]); await db.end(); }
}
async function prepare() {
  if (await exists(planFile)) fail('DEPLOYMENT_ALREADY_RECORDED_USE_STATUS');
  const { current, directory: source, require, env: base } = await currentRuntime();
  const manifest = JSON.parse(await readFile(path.join(packageRoot, 'expenses-manifest.json'), 'utf8'));
  if (manifest.kind !== 'gamehouse-expenses-v1' || !manifest.files?.length) fail('INVALID_EXPENSE_PACKAGE');
  const id = Date.now() + '-' + randomUUID().slice(0, 8), directory = '/var/www/gamehouse-expenses-' + id, backup = root + '/' + id;
  const build = '.next-release-expenses-' + id, uploads = '/var/lib/gamehouse/expense-attachments';
  const env = expenseEnvironment(base, build, uploads);
  verifySharpDependency(require);
  for (const item of manifest.files) {
    if (!/^(app|scripts|docs|database|package\.json$|package-lock\.json$|ecosystem\.expenses\.config\.cjs$)/.test(item.path) || item.path.includes('..') || path.isAbsolute(item.path)) fail('UNSAFE_PACKAGE_PATH');
    if (sourceDigest(await readFile(path.join(packageRoot, item.path), 'utf8')) !== item.after) fail('PACKAGE_CHECKSUM_MISMATCH');
    const target = path.join(source, item.path);
    if (await exists(target)) {
      if (!(await lstat(target)).isFile()) fail('SOURCE_SYMLINK_REQUIRES_REVIEW');
      const existing = sourceDigest(await readFile(target, 'utf8'));
      if (existing !== item.after && existing !== item.before) { console.error('Archivo a revisar:', item.path); fail('SOURCE_DIFFERS_FROM_REVIEWED_BASE'); }
    } else if (item.before) { console.error('Archivo faltante:', item.path); fail('SOURCE_FILE_MISSING'); }
  }
  const site = await realpath('/etc/nginx/sites-enabled/gamehouse');
  if (!site.startsWith('/etc/nginx/sites-available/')) fail('UNEXPECTED_NGINX_PATH');
  const original = await readFile(site, 'utf8'), matches = [...original.matchAll(/proxy_pass\s+http:\/\/127\.0\.0\.1:(\d+);/g)];
  if (matches.length !== 1) fail('UNEXPECTED_UPSTREAM_LAYOUT');
  const oldPort = Number(matches[0][1]), newPort = 3004;
  if (list().some(entry => ['game-house-expenses-web', 'game-house-expenses'].includes(entry.name))) fail('EXPENSE_PROCESS_ALREADY_EXISTS');
  try { await fetch('http://127.0.0.1:' + newPort, { signal: AbortSignal.timeout(1000) }); fail('PREVIEW_PORT_OCCUPIED'); } catch (error) { if (error.code === 'PREVIEW_PORT_OCCUPIED') throw error; }
  const candidate = expensesProxyConfig(original, oldPort, newPort);
  await verifyAccounts(require, env);
  await mkdir(backup, { recursive: true, mode: 0o700 });
  await writePrivate(path.join(backup, 'nginx-before.conf'), original);
  await writePrivate(path.join(backup, 'nginx-after.conf'), candidate);
  console.log('Respaldando MySQL sin detener la web…'); await backupMysql(backup);
  console.log('Preparando una copia aislada del código activo…');
  await mkdir(directory, { mode: 0o700 });
  await cp(source, directory, { recursive: true, verbatimSymlinks: true, filter: file => {
    const relative = path.relative(source, file), first = relative.split(path.sep)[0];
    return !['.git', 'node_modules', '.data', '.cache', 'out', 'coverage'].includes(first) && !first.startsWith('.next') && !first.startsWith('.env');
  } });
  for (const name of ['.env', '.env.local', '.env.production', '.env.production.local']) {
    if (await exists(path.join(source, name))) await writePrivate(path.join(directory, name), await readFile(path.join(source, name), 'utf8'));
  }
  for (const name of ['node_modules', '.data', '.env.audit']) if (await exists(path.join(source, name))) await symlink(path.join(source, name), path.join(directory, name), 'dir');
  for (const item of manifest.files) { const target = path.join(directory, item.path); await mkdir(path.dirname(target), { recursive: true }); await cp(path.join(packageRoot, item.path), target); }
  await mkdir(uploads, { recursive: true, mode: 0o700 });
  if (await realpath(uploads) !== uploads) fail('UPLOAD_DIRECTORY_SYMLINK_NOT_ALLOWED');
  const settings = ['EXPENSE_UPLOAD_DIR', 'EXPENSE_NOTIFICATIONS_ENABLED', 'EXPENSE_WHATSAPP_TEMPLATE', 'EXPENSE_WHATSAPP_IMAGE_TEMPLATE', 'EXPENSE_WHATSAPP_DOCUMENT_TEMPLATE', 'EXPENSE_WHATSAPP_LANGUAGE', 'EXPENSE_WHATSAPP_COMMENTS_ENABLED'];
  let production = await readFile(path.join(directory, '.env.production'), 'utf8').catch(() => '');
  for (const key of settings) production = production.replace(new RegExp('^(?:export[ \\t]+)?' + key + '[ \\t]*=.*\\r?\\n?', 'gm'), '');
  production += '\n' + settings.map(key => key + '=' + env[key]).join('\n') + '\n';
  await writePrivate(path.join(directory, '.env.production'), production);
  await writePrivate(path.join(backup, 'runtime-env.json'), env);
  const plan = { phase: 'building', directory, source, backup, build, uploads, site, oldPort, newPort, old: { id: current.pm_id, pid: current.pid, uptime: current.pm2_env.pm_uptime }, originalHash: digest(original), candidateHash: digest(candidate) };
  await writePrivate(planFile, plan);
  console.log('Compilando sin reemplazar el build en servicio…');
  const release = await import(pathToFileURL(path.join(directory, 'scripts/application-release.mjs')));
  const previousDirectory = process.cwd(); process.chdir(directory);
  const releaseMemory = await release.buildMemory();
  try {
    await new Promise((resolve, reject) => {
      const log = createWriteStream(path.join(backup, 'build.log'), { mode: 0o600 });
      const child = spawn(process.execPath, ['scripts/build-vps.mjs'], { cwd: directory, env: { ...env, FIRESTORE_EMULATOR_HOST: '127.0.0.1:1' }, stdio: ['ignore', 'pipe', 'pipe'] });
      child.stdout.pipe(log); child.stderr.pipe(log, { end: false });
      child.once('error', reject); child.once('exit', code => { log.end(); code === 0 ? resolve() : reject(Error('EXPENSE_BUILD_FAILED')); });
    });
  } finally { await releaseMemory(); process.chdir(previousDirectory); }
  if (!await exists(path.join(directory, build, 'BUILD_ID'))) fail('BUILD_NOT_READY');
  plan.sql = await migrate(require, env, directory);
  if (plan.sql.queued) fail('EXISTING_NOTIFICATION_QUEUE_REQUIRES_REVIEW');
  run('pm2', ['start', path.join(directory, 'node_modules/next/dist/bin/next'), '--name', 'game-house-expenses-web', '--cwd', directory, '--interpreter', process.execPath, '--', 'start', '--hostname', '127.0.0.1', '--port', String(newPort)], { env });
  let healthy = false;
  for (let attempt = 0; attempt < 12; attempt++) { try { await checkHealth(newPort); healthy = true; break; } catch { await new Promise(resolve => setTimeout(resolve, 1000)); } }
  if (!healthy) fail('PREVIEW_HEALTH_FAILED');
  plan.phase = 'prepared'; await writePrivate(planFile, plan);
  console.log(JSON.stringify({ phase: plan.phase, previewPort: newPort, originalWebUnchanged: true, notificationsEnabled: false, existingExpenseRequests: plan.sql.requests }));
}
async function activate(enable) {
  const plan = JSON.parse(await readFile(planFile, 'utf8'));
  if (plan.phase !== 'prepared') fail('PREPARED_EXPENSE_RELEASE_REQUIRED');
  const { current } = await currentRuntime();
  if (current.pm_id !== plan.old.id || current.pid !== plan.old.pid || current.pm2_env.pm_uptime !== plan.old.uptime) fail('ORIGINAL_PROCESS_CHANGED');
  if (digest(await readFile(plan.site)) !== plan.originalHash) fail('NGINX_CHANGED_SINCE_PREPARE');
  await checkHealth(plan.newPort);
  const env = JSON.parse(await readFile(path.join(plan.backup, 'runtime-env.json'), 'utf8'));
  if (enable) {
    for (const key of ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_APP_SECRET', 'SMTP_USER', 'SMTP_PASS']) if (!env[key]) fail('NOTIFICATION_CREDENTIAL_MISSING_' + key);
    env.EXPENSE_NOTIFICATIONS_ENABLED = 'true';
    const file = path.join(plan.directory, '.env.production');
    await atomic(file, (await readFile(file, 'utf8')).replace(/^EXPENSE_NOTIFICATIONS_ENABLED=false$/m, 'EXPENSE_NOTIFICATIONS_ENABLED=true'));
    run('pm2', ['restart', 'game-house-expenses-web', '--update-env'], { env });
    await new Promise(resolve => setTimeout(resolve, 2000)); await checkHealth(plan.newPort);
  }
  const original = await readFile(path.join(plan.backup, 'nginx-before.conf'), 'utf8'), candidate = await readFile(path.join(plan.backup, 'nginx-after.conf'), 'utf8');
  try {
    await atomic(plan.site, candidate); run('nginx', ['-t']); run('systemctl', ['reload', 'nginx']);
    await waitForPublicExpenses();
    if (enable) run('pm2', ['start', path.join(plan.directory, 'ecosystem.expenses.config.cjs'), '--update-env'], { env });
    plan.phase = 'active'; plan.notificationsEnabled = enable; await writePrivate(planFile, plan); run('pm2', ['save']);
  } catch (error) {
    await atomic(plan.site, original); run('nginx', ['-t']); run('systemctl', ['reload', 'nginx']);
    const worker = list().find(entry => entry.name === 'game-house-expenses'); if (worker) run('pm2', ['stop', 'game-house-expenses']);
    throw error;
  }
  console.log(JSON.stringify({ phase: 'active', notificationsEnabled: enable, oldWebPreserved: true, backup: plan.backup, next: 'Verificar login y una solicitud por autorizante antes de retirar el proceso anterior.' }));
}
async function main() {
  if (process.platform !== 'linux' || process.getuid() !== 0) fail('LINUX_ROOT_VPS_REQUIRED');
  const [command, flag, ...extra] = process.argv.slice(2);
  if (extra.length || (flag && !(command === 'activate' && flag === '--enable-notifications'))) fail('INVALID_DEPLOY_ARGUMENTS');
  await mkdir(root, { recursive: true, mode: 0o700 });
  if (command === 'prepare') return prepare();
  if (command === 'activate') return activate(flag === '--enable-notifications');
  if (command === 'status') {
    const plan = JSON.parse(await readFile(planFile, 'utf8'));
    console.log(JSON.stringify({ phase: plan.phase, notificationsEnabled: !!plan.notificationsEnabled, directory: plan.directory, previewPort: plan.newPort, nginxMatchesCandidate: digest(await readFile(plan.site)) === plan.candidateHash })); return;
  }
  fail('USE_PREPARE_ACTIVATE_OR_STATUS');
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) main().catch(error => {
  console.error('Despliegue detenido:', /^[A-Z0-9_]+$/.test(error.code || '') ? error.code : /^[A-Z0-9_]+$/.test(error.message) ? error.message : 'EXPENSE_DEPLOY_FAILED'); process.exitCode = 1;
});

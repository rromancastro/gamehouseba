import { execFileSync, spawn } from 'node:child_process';
import { readFile, writeFile, mkdir, realpath, rename, stat, statfs, unlink, chmod } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const planFile = '.env.audit/application-release.json';
const fail = code => { throw Object.assign(Error(code), { code }); };
const hash = value => createHash('sha256').update(value).digest('hex');
const run = (file, args, env) => execFileSync(file, args, { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
const list = () => JSON.parse(run('pm2', ['jlist']));
const value = (processInfo, key) => processInfo.pm2_env[key] ?? processInfo.pm2_env.env?.[key];

export function applicationReleaseEnvironment(current, build, cwd) {
  if (current?.name !== 'game-house-green' || current.pm2_env.status !== 'online' || path.resolve(current.pm2_env.pm_cwd) !== path.resolve(cwd) ||
      value(current, 'SITE_CONTENT_MYSQL_ENABLED') !== 'true' || value(current, 'SITE_CONTENT_WRITES_PAUSED') !== 'false' || value(current, 'MYSQL_DATABASE') !== 'gamehouse_dashboard') fail('CURRENT_APPLICATION_MISMATCH');
  if (!/^\.next-release-data-[a-f0-9]+-\d+$/.test(build)) fail('INVALID_RELEASE_DIRECTORY');
  const inherited = Object.fromEntries(Object.entries(current.pm2_env.env || {}).filter(([, item]) => typeof item === 'string' || typeof item === 'number').map(([key, item]) => [key, String(item)]));
  return { ...process.env, ...inherited, NODE_ENV: 'production', NEXT_BUILD_DIRECTORY: build, NEXT_LOW_MEMORY_BUILD: 'true',
    MYSQL_DATABASE: 'gamehouse_dashboard', SITE_CONTENT_MYSQL_ENABLED: 'true', SITE_CONTENT_WRITES_PAUSED: 'false', DOCUMENT_STORE_BACKEND: 'bridge', BOOKING_CHANGE_JOURNAL_ENABLED: 'false' };
}
export function applicationProxyConfig(original) {
  const proxy = /(^[ \t]*proxy_pass[ \t]+http:\/\/127\.0\.0\.1:)3001(;[^\n]*$)/gm;
  if ((original.match(proxy) || []).length !== 1 || (original.match(/\bproxy_pass\b/g) || []).length !== 1 || !original.includes('gamehouseba.com') || original.includes('$gamehouse_site_content_write_pause')) fail('UNEXPECTED_APPLICATION_PROXY');
  return original.replace(proxy, (_line, prefix, suffix) => prefix + '3002' + suffix);
}
async function health(port, route) {
  const response = await fetch(`http://127.0.0.1:${port}${route}`, { signal: AbortSignal.timeout(20000), cache: 'no-store' });
  if (response.status !== 200) fail('RELEASE_HEALTH_FAILED'); return response;
}
const canonical = value => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
async function check() {
  for (const route of ['/api/prices', '/api/popup']) {
    const [before, after] = await Promise.all([health(3001, route).then(r => r.json()), health(3002, route).then(r => r.json())]);
    if (canonical(before) !== canonical(after)) fail('RELEASE_PUBLIC_DATA_MISMATCH');
  }
  await (await health(3002, '/es/recoleta/la-gran-estafa')).body?.cancel();
  for (const route of ['/api/admin/booking-status', '/api/admin/gift-cards', '/api/admin/whatsapp-messages']) {
    const response = await fetch('http://127.0.0.1:3002' + route, { signal: AbortSignal.timeout(10000) });
    await response.body?.cancel(); if (response.status !== 401) fail('RELEASE_AUTH_CHECK_FAILED');
  }
}
export async function compile(env) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['scripts/build-vps.mjs'], { env, stdio: 'inherit' });
    child.once('error', () => reject(Object.assign(Error('RELEASE_BUILD_FAILED'), { code: 'RELEASE_BUILD_FAILED' })));
    child.once('exit', code => code === 0 ? resolve() : reject(Object.assign(Error('RELEASE_BUILD_FAILED'), { code: 'RELEASE_BUILD_FAILED' })));
  });
}
export async function buildMemory() {
  const memory = await readFile('/proc/meminfo', 'utf8');
  const available = Number(memory.match(/^MemAvailable:\s+(\d+)/m)?.[1] || 0), swap = Number(memory.match(/^SwapFree:\s+(\d+)/m)?.[1] || 0);
  if (available + swap >= 2500000) return async () => {};
  if (process.getuid() !== 0) fail('BUILD_MEMORY_REQUIRES_ROOT');
  const directory = '/var/lib/gamehouse-build-swap'; await mkdir(directory, { recursive: true, mode: 0o700 });
  if (await realpath(directory) !== directory) fail('UNEXPECTED_SWAP_DIRECTORY');
  const disk = await statfs(directory); if (Number(disk.bavail) * Number(disk.bsize) < 6 * 1024 ** 3) fail('INSUFFICIENT_BUILD_DISK');
  const file = path.join(directory, 'build-' + randomUUID() + '.swap');
  await writeFile(file, '', { flag: 'wx', mode: 0o600 });
  let enabled = false;
  try { run('fallocate', ['-l', '4G', file]); await chmod(file, 0o600); run('mkswap', [file]); run('swapon', [file]); enabled = true; }
  finally { if (!enabled) await unlink(file); }
  await writeFile('.env.audit/application-build-swap.json', JSON.stringify({ file, temporary: true, persistent: false }), { mode: 0o600 });
  console.log('Memoria de compilacion: swap temporal de 4 GiB, sin modificar fstab.');
  return async () => {
    const current = await readFile('/proc/meminfo', 'utf8'), swaps = await readFile('/proc/swaps', 'utf8');
    const free = Number(current.match(/^MemAvailable:\s+(\d+)/m)?.[1] || 0), row = swaps.split('\n').find(line => line.trim().split(/\s+/)[0] === file);
    if (!row) { console.log('Revisar swap temporal registrada antes de retirarla.'); return; }
    const used = Number(row.trim().split(/\s+/)[3]);
    if (!Number.isFinite(used)) return;
    if (free < used + 524288) { console.log('Swap temporal conservada activa para evitar presion de memoria; ruta registrada en .env.audit/application-build-swap.json.'); return; }
    try { run('swapoff', [file]); await unlink(file); await writeFile('.env.audit/application-build-swap.json', JSON.stringify({ released: true }), { mode: 0o600 }); }
    catch { console.log('Swap temporal conservada; la aplicacion continua en servicio.'); }
  };
}
async function atomicConfig(file, contents) {
  const info = await stat(file), temporary = path.join(path.dirname(file), '.gamehouse-data-' + randomUUID() + '.tmp');
  await writeFile(temporary, contents, { flag: 'wx', mode: info.mode & 0o777 }); await rename(temporary, file);
}
async function main(args) {
  if (process.platform !== 'linux' || args.length !== 1 || !['prepare', 'check', 'switch', 'status'].includes(args[0])) fail('INVALID_RELEASE_COMMAND');
  await mkdir('.env.audit', { recursive: true, mode: 0o700 });
  const [command] = args;
  if (command === 'prepare') {
    const processes = list(); if (processes.some(p => p.name === 'game-house-data')) fail('DATA_INSTANCE_ALREADY_EXISTS');
    const current = processes.find(p => p.name === 'game-house-green');
    const commit = run('git', ['rev-parse', '--short=12', 'HEAD']).trim(), build = '.next-release-data-' + commit + '-' + Date.now();
    const env = applicationReleaseEnvironment(current, build, process.cwd());
    const releaseMemory = await buildMemory();
    try { await compile(env); } finally { await releaseMemory(); }
    if (!(await readFile(path.join(build, 'BUILD_ID'), 'utf8')).trim()) fail('RELEASE_BUILD_NOT_READY');
    // Only initialize the authority marker after a successful build. It does
    // not alter business records, rules, the public process or public traffic.
    run(process.execPath, ['scripts/application-data.mjs', 'init', '--production'], env);
    const site = await realpath('/etc/nginx/sites-enabled/gamehouse');
    if (!site.startsWith('/etc/nginx/sites-available/')) fail('UNEXPECTED_NGINX_PATH');
    const original = await readFile(site, 'utf8'), candidate = applicationProxyConfig(original);
    const backup = '/var/backups/gamehouse-application/' + Date.now() + '-' + commit;
    await mkdir(backup, { recursive: true, mode: 0o700 }); await writeFile(path.join(backup, 'nginx.conf'), original, { flag: 'wx', mode: 0o600 });
    const plan = { phase: 'prepared', commit, build, site, backup, originalHash: hash(original), candidateHash: hash(candidate) };
    await writeFile(planFile, JSON.stringify(plan, null, 2), { mode: 0o600 });
    run('pm2', ['start', path.resolve('node_modules/next/dist/bin/next'), '--name', 'game-house-data', '--cwd', process.cwd(), '--interpreter', process.execPath, '--', 'start', '--hostname', '127.0.0.1', '--port', '3002'], env);
    let ready = false;
    for (let i = 0; i < 20; i++) { try { await health(3002, '/api/prices'); ready = true; break; } catch { await delay(1000); } }
    if (!ready) fail('DATA_INSTANCE_NOT_READY_PUBLIC_UNCHANGED');
    await check(); console.log(JSON.stringify({ ...plan, publicTrafficChanged: false, businessAuthority: 'firestore' })); return;
  }
  const plan = JSON.parse(await readFile(planFile, 'utf8'));
  if (plan.site !== await realpath('/etc/nginx/sites-enabled/gamehouse') || !plan.backup.startsWith('/var/backups/gamehouse-application/')) fail('RELEASE_PLAN_MISMATCH');
  const original = await readFile(path.join(plan.backup, 'nginx.conf'), 'utf8'), candidate = applicationProxyConfig(original);
  if (hash(original) !== plan.originalHash || hash(candidate) !== plan.candidateHash) fail('RELEASE_BACKUP_CHANGED');
  const site = await readFile(plan.site, 'utf8');
  if (command === 'status') {
    console.log(JSON.stringify({ phase: plan.phase, proxyMatches: hash(site) === (plan.phase === 'active-bridge' ? plan.candidateHash : plan.originalHash), processes: list().filter(p => ['game-house', 'game-house-green', 'game-house-data'].includes(p.name)).map(p => ({ name: p.name, status: p.pm2_env.status, backend: value(p, 'DOCUMENT_STORE_BACKEND') || 'firestore', build: value(p, 'NEXT_BUILD_DIRECTORY') })) })); return;
  }
  await check(); if (command === 'check') { console.log('Version interna verificada; el trafico publico no cambio.'); return; }
  if (plan.phase !== 'prepared' || hash(site) !== plan.originalHash) fail('RELEASE_NOT_PREPARED');
  const target = list().find(p => p.name === 'game-house-data');
  if (!target || target.pm2_env.status !== 'online' || value(target, 'DOCUMENT_STORE_BACKEND') !== 'bridge' || value(target, 'NEXT_BUILD_DIRECTORY') !== plan.build) fail('DATA_INSTANCE_MISMATCH');
  run('nginx', ['-t']);
  await atomicConfig(plan.site, candidate);
  try { run('nginx', ['-t']); run('systemctl', ['reload', 'nginx']); }
  catch { await atomicConfig(plan.site, original); run('nginx', ['-t']); run('systemctl', ['reload', 'nginx']); fail('NGINX_SWITCH_ROLLED_BACK'); }
  plan.phase = 'active-bridge'; await writeFile(planFile, JSON.stringify(plan, null, 2), { mode: 0o600 });
  run('pm2', ['save']);
  console.log(JSON.stringify({ phase: plan.phase, newPort: 3002, oldProcessesRestarted: false, businessAuthority: 'firestore', sqlSiteContent: true }));
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(cause => { console.error('Despliegue detenido (' + (cause.code && /^[A-Z_]+$/.test(cause.code) ? cause.code : /^[A-Z_]+$/.test(cause.message) ? cause.message : 'APPLICATION_RELEASE_FAILED') + ').'); process.exitCode = 1; });
}

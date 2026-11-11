import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, realpath, stat, rename, unlink, access } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkGreen } from './site-content-green.mjs';
import { setTimeout as delay } from 'node:timers/promises';

const planFile = '.env.audit/site-content-nginx-plan.json';
const siteLink = '/etc/nginx/sites-enabled/gamehouse';
const gateFile = '/etc/nginx/conf.d/gamehouse-site-content-cutover.conf';
const variable = '$gamehouse_site_content_write_pause';
const fail = code => { throw new Error(code); };
const digest = text => createHash('sha256').update(text).digest('hex');
const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
const exists = async file => { try { await access(file); return true; } catch (error) { if (error.code === 'ENOENT') return false; throw error; } };
export function renderConfigs(original) {
  const name = /^([ \t]*)server_name[ \t]+gamehouseba\.com[ \t]+www\.gamehouseba\.com[ \t]*;[^\n]*$/gm;
  const proxy = /^([ \t]*proxy_pass[ \t]+http:\/\/127\.0\.0\.1:)3000(;[^\n]*)$/gm;
  if ((original.match(name) || []).length !== 2 || (original.match(proxy) || []).length !== 1 || (original.match(/\bproxy_pass\b/g) || []).length !== 1 || original.includes(variable) || original.includes('gamehouse-site-content-cutover')) fail('UNEXPECTED_NGINX_CONFIG');
  const pausedBlue = original.replace(name, line => `${line}\n    # gamehouse-site-content-cutover: only configuration edits\n    if (${variable}) { return 503 '{"error":"Ediciones pausadas por migracion. Intenta en unos minutos."}'; }`);
  const changePort = (_line, prefix, suffix) => prefix + '3001' + suffix;
  const pausedGreen = pausedBlue.replace(proxy, changePort);
  const green = original.replace(proxy, changePort);
  const gate = `# Temporary gate; public reads, bookings and payments retain their locations.\nmap "$request_method:$uri" ${variable} {\n    default 0;\n    "PUT:/api/admin/prices" 1;\n    "PUT:/api/admin/popup" 1;\n}\n`;
  if (pausedGreen === pausedBlue || green === original) fail('NGINX_TARGET_NOT_CHANGED');
  return { original, pausedBlue, pausedGreen, green, gate };
}
export function phaseFiles(configs, phase) {
  switch (phase) {
    case 'prepared': case 'rolled-back': return { site: configs.original, gate: null };
    case 'paused-blue': return { site: configs.pausedBlue, gate: configs.gate };
    case 'paused-green': return { site: configs.pausedGreen, gate: configs.gate };
    case 'active-sql': return { site: configs.green, gate: null };
    default: fail('INVALID_PHASE');
  }
}
async function atomicFile(file, contents, metadata) {
  if (contents === null) { if (await exists(file)) await unlink(file); return; }
  const temp = path.join(path.dirname(file), `.gamehouse-cutover-${randomUUID()}.tmp`);
  try {
    await writeFile(temp, contents, { mode: metadata?.mode ?? 0o644, flag: 'wx' });
    if (metadata && (metadata.uid !== process.getuid() || metadata.gid !== process.getgid())) {
      const { chown } = await import('node:fs/promises'); await chown(temp, metadata.uid, metadata.gid);
    }
    await rename(temp, file);
  } finally { if (await exists(temp)) await unlink(temp); }
}
// A failed config test never reloads nginx. A failed reload restores and reloads
// the previous validated files. Existing nginx workers are never stopped.
export async function applyConfiguration({ before, after, put, test, reload }) {
  let reloadAttempted = false;
  try {
    await put(after); await test(); reloadAttempted = true; await reload();
  } catch (error) {
    try { await put(before); await test(); if (reloadAttempted) await reload(); }
    catch { fail('NGINX_RECOVERY_REQUIRES_ATTENTION'); }
    throw error;
  }
}
async function loadPlan() {
  const plan = JSON.parse(await readFile(planFile, 'utf8'));
  if (!plan.site?.startsWith('/etc/nginx/sites-available/') && plan.site !== siteLink) fail('INVALID_SITE_PATH');
  if (await realpath(siteLink) !== plan.site || !plan.backup?.startsWith('/var/backups/gamehouse-site-cutover/')) fail('NGINX_SITE_CHANGED');
  const original = await readFile(path.join(plan.backup, 'original.conf'), 'utf8');
  if (digest(original) !== plan.originalHash) fail('NGINX_BACKUP_CHANGED');
  const configs = renderConfigs(original), expected = phaseFiles(configs, plan.phase);
  const site = await readFile(plan.site, 'utf8'), gate = await exists(gateFile) ? await readFile(gateFile, 'utf8') : null;
  if (site !== expected.site || gate !== expected.gate) fail('NGINX_CONFIG_DRIFT');
  return { plan, configs, expected };
}
function protectDirectPort() {
  // The old Next server listens on *. Keep nginx/loopback access while closing
  // external access that would otherwise bypass the temporary HTTP write gate.
  // No firewall flush, default-policy change, SSH rule or global UFW activation.
  for (const binary of ['iptables', 'ip6tables']) {
    const rule = ['INPUT', '!', '-i', 'lo', '-p', 'tcp', '--dport', '3000', '-m', 'comment', '--comment', 'gamehouse-site-cutover', '-j', 'REJECT'];
    try { run(binary, ['-w', '-C', ...rule]); }
    catch { run(binary, ['-w', '-I', 'INPUT', '1', ...rule.slice(1)]); }
    run(binary, ['-w', '-C', ...rule]);
  }
}
async function pauseProbe(expected) {
  for (const route of ['/api/admin/prices', '/api/admin/popup']) {
    const response = await fetch(`http://127.0.0.1${route}`, { method: 'PUT', headers: { Host: 'gamehouseba.com', 'Content-Type': 'application/json' }, body: '{}', redirect: 'manual', signal: AbortSignal.timeout(10000) });
    // Port 80 is a Certbot redirect on this site; check TLS through nginx locally.
    if (response.status !== expected && response.status !== 301 && response.status !== 302) fail('NGINX_GATE_PROBE_FAILED');
    // curl's resolve preserves TLS SNI and avoids any CDN or external DNS cache.
    let matched = false;
    for (let attempt = 0; attempt < 10; attempt++) {
      const status = run('curl', ['--silent', '--show-error', '--noproxy', '*', '--resolve', 'gamehouseba.com:443:127.0.0.1', '--max-time', '5', '--output', '/dev/null', '--write-out', '%{http_code}', '--request', 'PUT', '--header', 'Content-Type: application/json', '--data', '{}', `https://gamehouseba.com${route}`]);
      if (Number(status) === expected) { matched = true; break; }
      await delay(500);
    }
    if (!matched) fail('NGINX_GATE_PROBE_FAILED');
  }
}
async function main(args) {
  if (process.platform !== 'linux' || process.getuid() !== 0) fail('LINUX_ROOT_REQUIRED');
  if (args.length !== 1 || !['prepare', 'pause', 'switch', 'resume', 'rollback', 'status'].includes(args[0])) fail('INVALID_ARGUMENTS');
  if (args[0] === 'prepare') {
    if (await exists(planFile) || await exists(gateFile)) fail('CUTOVER_ALREADY_PREPARED');
    run('nginx', ['-t']);
    const site = await realpath(siteLink);
    if (!site.startsWith('/etc/nginx/sites-available/') && site !== siteLink) fail('INVALID_SITE_PATH');
    const original = await readFile(site, 'utf8'), configs = renderConfigs(original), metadata = await stat(site);
    const backup = `/var/backups/gamehouse-site-cutover/${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID()}`;
    await mkdir(backup, { recursive: true, mode: 0o700 });
    for (const [name, contents] of Object.entries(configs)) await writeFile(path.join(backup, name === 'original' ? 'original.conf' : `${name}.conf`), contents, { mode: 0o600, flag: 'wx' });
    await mkdir('.env.audit', { recursive: true, mode: 0o700 });
    await writeFile(planFile, JSON.stringify({ phase: 'prepared', site, backup, originalHash: digest(original), mode: metadata.mode & 0o777, uid: metadata.uid, gid: metadata.gid, preparedAt: new Date().toISOString() }, null, 2), { mode: 0o600, flag: 'wx' });
    console.log(JSON.stringify({ phase: 'prepared', backup, changed: false })); return;
  }
  const { plan, configs, expected } = await loadPlan();
  if (args[0] === 'status') { console.log(JSON.stringify({ phase: plan.phase, configMatchesPlan: true, backup: plan.backup })); return; }
  const transitions = { pause: ['prepared', 'paused-blue'], switch: ['paused-blue', 'paused-green'], resume: ['paused-green', 'active-sql'] };
  let next;
  if (args[0] === 'rollback') {
    if (!['paused-blue', 'paused-green'].includes(plan.phase)) fail('ROLLBACK_REQUIRES_RECONCILIATION');
    next = 'rolled-back';
  } else {
    const transition = transitions[args[0]];
    if (plan.phase !== transition[0]) fail('INVALID_TRANSITION');
    next = transition[1];
  }
  if (args[0] === 'pause') { await checkGreen(); protectDirectPort(); }
  if (args[0] === 'switch' || args[0] === 'resume') {
    await checkGreen();
    const list = JSON.parse(run('pm2', ['jlist'])), green = list.find(p => p.name === 'game-house-green')?.pm2_env;
    const value = key => green?.[key] ?? green?.env?.[key];
    if (green?.status !== 'online' || value('SITE_CONTENT_MYSQL_ENABLED') !== 'true' || value('SITE_CONTENT_WRITES_PAUSED') !== 'false' || value('MYSQL_DATABASE') !== 'gamehouse_dashboard') fail('GREEN_SQL_NOT_READY');
  }
  const after = phaseFiles(configs, next);
  await applyConfiguration({ before: expected, after,
    put: async files => { await atomicFile(plan.site, files.site, plan); await atomicFile(gateFile, files.gate); },
    test: () => run('nginx', ['-t']), reload: () => run('nginx', ['-s', 'reload']),
  });
  // Save before probing: if a health check fails, status/rollback still knows
  // exactly which files were loaded, and the editing gate stays closed.
  plan.phase = next; plan.updatedAt = new Date().toISOString();
  await writeFile(planFile, JSON.stringify(plan, null, 2), { mode: 0o600 });
  await pauseProbe(['paused-blue', 'paused-green'].includes(next) ? 503 : 401);
  console.log(JSON.stringify({ phase: next, nginxValidated: true, writeGateVerified: true, oldProcessRestarted: false }));
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    console.error('Cambio de Nginx detenido (' + (/^[A-Z_]+$/.test(error.message) ? error.message : 'NGINX_FAILED') + ').');
    process.exitCode = 1;
  });
}

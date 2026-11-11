import { execFileSync } from 'node:child_process';
import { readFile, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const planFile = '.env.audit/site-content-blue-drain.json';
const monitorName = 'game-house-drain';
const fail = code => { throw new Error(code); };
const run = (name, args) => execFileSync(name, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
const processes = () => JSON.parse(run('pm2', ['jlist']));
const digest = value => createHash('sha256').update(value).digest('hex');

export function sameBlue(expected, actual) {
  return !!actual && actual.name === 'game-house' && actual.pm_id === expected.id && actual.pid === expected.pid &&
    actual.pm2_env.status === 'online' && actual.pm2_env.pm_uptime === expected.uptime &&
    (actual.pm2_env.SITE_CONTENT_MYSQL_ENABLED ?? actual.pm2_env.env?.SITE_CONTENT_MYSQL_ENABLED) === 'false';
}
export function safeToRetire({ oldWorkersPresent, blueConnections, idleSince, now }) {
  return !oldWorkersPresent && !blueConnections && Number.isFinite(idleSince) && now - idleSince >= 60000;
}
async function worker(pid) {
  try {
    const [command, raw] = await Promise.all([readFile(`/proc/${pid}/cmdline`, 'utf8'), readFile(`/proc/${pid}/stat`, 'utf8')]);
    const start = raw.slice(raw.lastIndexOf(')') + 2).split(' ')[19];
    return { pid, start, shuttingDown: command.replace(/\0/g, ' ').trim() === 'nginx: worker process is shutting down' };
  } catch (error) { if (error.code === 'ENOENT' || error.code === 'ESRCH') return null; throw error; }
}
async function context() {
  const nginx = JSON.parse(await readFile('.env.audit/site-content-nginx-plan.json', 'utf8'));
  if (nginx.phase !== 'active-sql') fail('SQL_NOT_ACTIVE');
  const text = await readFile(nginx.site, 'utf8');
  if ((text.match(/proxy_pass\s+http:\/\/127\.0\.0\.1:3001\s*;/g) || []).length !== 1 || /proxy_pass[^;]*:3000\b/.test(text)) fail('NGINX_NOT_ROUTING_TO_SQL');
  const list = processes(), blue = list.filter(p => p.name === 'game-house'), green = list.filter(p => p.name === 'game-house-green');
  if (blue.length !== 1 || green.length !== 1 || green[0].pm2_env.status !== 'online') fail('PROCESS_LAYOUT_CHANGED');
  const env = green[0].pm2_env, value = key => env[key] ?? env.env?.[key];
  if (value('SITE_CONTENT_MYSQL_ENABLED') !== 'true' || value('SITE_CONTENT_WRITES_PAUSED') !== 'false' || value('MYSQL_DATABASE') !== 'gamehouse_dashboard') fail('GREEN_SQL_NOT_READY');
  return { nginx, hash: digest(text), blue: blue[0], green: green[0] };
}
async function health() {
  for (const route of ['/api/prices', '/api/popup']) {
    const response = await fetch('http://127.0.0.1:3001' + route, { signal: AbortSignal.timeout(10000), cache: 'no-store' });
    await response.body?.cancel(); if (response.status !== 200) fail('GREEN_HEALTH_FAILED');
  }
}
async function main(args) {
  if (process.platform !== 'linux' || process.getuid() !== 0) fail('LINUX_ROOT_REQUIRED');
  if (args.length !== 1 || !['arm', 'run', 'status'].includes(args[0])) fail('INVALID_ARGUMENTS');
  if (args[0] === 'status') {
    const plan = JSON.parse(await readFile(planFile, 'utf8'));
    console.log(JSON.stringify({ phase: plan.phase, oldWorkers: plan.workers.map(w => w.pid), retiredAt: plan.retiredAt, pm2Saved: plan.pm2Saved })); return;
  }
  if (args[0] === 'arm') {
    try { await access(planFile); fail('DRAIN_ALREADY_PREPARED'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const current = await context(); await health();
    if (processes().some(p => p.name === monitorName)) fail('MONITOR_ALREADY_EXISTS');
    const old = run('ps', ['-eo', 'pid,args']).split('\n').flatMap(line => { const m = line.match(/^\s*(\d+)\s+nginx: worker process is shutting down\s*$/); return m ? [Number(m[1])] : []; });
    const workers = (await Promise.all(old.map(worker))).filter(Boolean);
    if (workers.some(w => !w.shuttingDown || !/^\d+$/.test(w.start))) fail('WORKER_CHANGED_DURING_PREPARE');
    const blue = { id: current.blue.pm_id, pid: current.blue.pid, uptime: current.blue.pm2_env.pm_uptime };
    if (!sameBlue(blue, current.blue)) fail('BLUE_PROCESS_CHANGED');
    // Retain the old process definition privately for recovery, including its
    // operational environment. Never print it or add it to source control.
    await writeFile(path.join(current.nginx.backup, 'pm2-blue-before-retirement.json'), JSON.stringify(current.blue, null, 2), { mode: 0o600, flag: 'wx' });
    await writeFile(planFile, JSON.stringify({ phase: 'waiting', blue, workers, configHash: current.hash, armedAt: new Date().toISOString() }, null, 2), { mode: 0o600, flag: 'wx' });
    run('pm2', ['start', path.resolve('scripts/site-content-drain.mjs'), '--name', monitorName, '--cwd', process.cwd(), '--interpreter', process.execPath, '--no-autorestart', '--', 'run']);
    // Persist only after successful retirement. Re-running pm2 save meanwhile
    // would intentionally retain both web processes, as before this helper.
    console.log(JSON.stringify({ phase: 'waiting', monitor: monitorName, oldWorkers: workers.map(w => w.pid), publicProcessRestarted: false })); return;
  }
  const plan = JSON.parse(await readFile(planFile, 'utf8'));
  if (plan.phase === 'retired') {
    if (!plan.pm2Saved) {
      if (processes().some(p => p.name === 'game-house')) fail('BLUE_RETIREMENT_UNVERIFIED');
      await health(); run('pm2', ['save']); plan.pm2Saved = true;
      await writeFile(planFile, JSON.stringify(plan, null, 2), { mode: 0o600 });
    }
    return;
  }
  if (plan.phase !== 'waiting') fail('INVALID_DRAIN_PHASE');
  let idleSince;
  while (true) {
    const current = await context();
    if (current.hash !== plan.configHash || !sameBlue(plan.blue, current.blue)) fail('DRAIN_CONTEXT_CHANGED');
    const present = (await Promise.all(plan.workers.map(async old => { const actual = await worker(old.pid); return actual && actual.start === old.start; }))).some(Boolean);
    const connections = run('ss', ['-Htn', '( sport = :3000 or dport = :3000 )']).trim().length > 0;
    if (present || connections) idleSince = undefined;
    else idleSince ??= Date.now();
    if (safeToRetire({ oldWorkersPresent: present, blueConnections: connections, idleSince, now: Date.now() })) {
      await health();
      // Recheck immediately before removing only the original process. The SQL
      // process, nginx workers, build directory and business data stay intact.
      const final = await context();
      if (final.hash !== plan.configHash || !sameBlue(plan.blue, final.blue)) fail('DRAIN_CONTEXT_CHANGED');
      run('pm2', ['delete', 'game-house']);
      if (processes().some(p => p.name === 'game-house')) fail('BLUE_RETIREMENT_UNVERIFIED');
      plan.phase = 'retired'; plan.retiredAt = new Date().toISOString(); plan.pm2Saved = false;
      await writeFile(planFile, JSON.stringify(plan, null, 2), { mode: 0o600 });
      run('pm2', ['save']);
      plan.pm2Saved = true;
      await writeFile(planFile, JSON.stringify(plan, null, 2), { mode: 0o600 });
      console.log(JSON.stringify({ phase: 'retired', activeProcess: 'game-house-green', pm2Saved: true })); return;
    }
    await delay(10000);
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    console.error('Retiro de instancia detenido (' + (/^[A-Z_]+$/.test(error.message) ? error.message : 'DRAIN_FAILED') + ').');
    process.exitCode = 1;
  });
}

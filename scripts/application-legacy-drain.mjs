import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { persistRuntimeBackend } from './application-runtime-env.mjs';

const file = '.env.audit/application-legacy-drain.json', monitor = 'game-house-data-drain';
const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
const fail = code => { throw Object.assign(Error(code), { code }); };
const processes = () => JSON.parse(run('pm2', ['jlist']));
const value = (entry, key) => entry.pm2_env[key] ?? entry.pm2_env.env?.[key];
const hash = text => createHash('sha256').update(text).digest('hex');
export function legacyConnections(text) {
  return text.split('\n').filter(line => /(?:\]|\b127\.0\.0\.1|\b0\.0\.0\.0|\*):(?:3000|3001)\b/.test(line)).length;
}
async function context() {
  const release = JSON.parse(await readFile('.env.audit/application-release.json', 'utf8'));
  if (release.phase !== 'active-bridge' || hash(await readFile(release.site, 'utf8')) !== release.candidateHash) fail('BRIDGE_NOT_PUBLIC');
  const list = processes(), current = list.find(p => p.name === 'game-house-data');
  if (!current || current.pm2_env.status !== 'online' || value(current, 'DOCUMENT_STORE_BACKEND') !== 'bridge' || value(current, 'NEXT_BUILD_DIRECTORY') !== release.build) fail('BRIDGE_PROCESS_MISMATCH');
  return { release, list };
}
async function main(args) {
  if (process.platform !== 'linux' || process.getuid() !== 0 || args.length !== 1 || !['arm', 'run', 'status'].includes(args[0])) fail('INVALID_DRAIN_COMMAND');
  const [command] = args;
  if (command === 'status') { const plan = JSON.parse(await readFile(file, 'utf8')); console.log(JSON.stringify({ phase: plan.phase, workers: plan.workers, connections: plan.connections, retiredAt: plan.retiredAt })); return; }
  if (command === 'arm') {
    const current = await context(); if (current.list.some(p => p.name === monitor)) fail('DRAIN_ALREADY_EXISTS');
    const legacy = current.list.filter(p => ['game-house', 'game-house-green'].includes(p.name)).map(p => ({ name: p.name, id: p.pm_id, pid: p.pid, uptime: p.pm2_env.pm_uptime }));
    // The private backup includes process environments for recovery, never stdout.
    await writeFile(path.join(current.release.backup, 'pm2-legacy-before-retirement.json'), JSON.stringify(current.list.filter(p => legacy.some(old => old.name === p.name)), null, 2), { flag: 'wx', mode: 0o600 });
    await persistRuntimeBackend('bridge', current.release.backup);
    await writeFile(file, JSON.stringify({ phase: 'waiting', legacy, workers: [], connections: null }, null, 2), { flag: 'wx', mode: 0o600 });
    run('pm2', ['start', path.resolve('scripts/application-legacy-drain.mjs'), '--name', monitor, '--cwd', process.cwd(), '--interpreter', process.execPath, '--no-autorestart', '--', 'run']);
    run('pm2', ['save']); console.log(JSON.stringify({ phase: 'waiting', monitor, runtimeBackend: 'bridge', publicProcessRestarted: false })); return;
  }
  const plan = JSON.parse(await readFile(file, 'utf8')); if (plan.phase === 'retired') return;
  let idleSince;
  for (;;) {
    const current = await context();
    const workers = run('ps', ['-eo', 'pid,args']).split('\n').flatMap(line => { const found = line.match(/^\s*(\d+)\s+nginx: worker process is shutting down\s*$/); return found ? [Number(found[1])] : []; });
    const connections = legacyConnections(run('ss', ['-Htn', 'state', 'established']));
    if (workers.length || connections) idleSince = undefined; else idleSince ??= Date.now();
    plan.workers = workers; plan.connections = connections; await writeFile(file, JSON.stringify(plan, null, 2), { mode: 0o600 });
    if (idleSince && Date.now() - idleSince >= 60000) {
      const response = await fetch('http://127.0.0.1:3002/api/prices', { signal: AbortSignal.timeout(10000), cache: 'no-store' }); await response.body?.cancel(); if (response.status !== 200) fail('PUBLIC_INSTANCE_UNHEALTHY');
      for (const old of plan.legacy) {
        const actual = current.list.find(p => p.name === old.name);
        if (!actual) continue;
        if (actual.pm_id !== old.id || actual.pid !== old.pid || actual.pm2_env.pm_uptime !== old.uptime) fail('LEGACY_PROCESS_CHANGED');
      }
      if (current.list.some(p => p.name === 'game-house-drain')) run('pm2', ['delete', 'game-house-drain']);
      for (const old of plan.legacy) if (current.list.some(p => p.name === old.name)) run('pm2', ['delete', old.name]);
      run('pm2', ['save']); plan.phase = 'retired'; plan.retiredAt = new Date().toISOString(); await writeFile(file, JSON.stringify(plan, null, 2), { mode: 0o600 });
      console.log(JSON.stringify({ phase: 'retired', publicProcessRestarted: false })); return;
    }
    await delay(10000);
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2)).catch(cause => { console.error('Drenaje detenido (' + (/^[A-Z_]+$/.test(cause.message) ? cause.message : 'LEGACY_DRAIN_FAILED') + ').'); process.exitCode = 1; });

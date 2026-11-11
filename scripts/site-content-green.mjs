import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const blueName = 'game-house', greenName = 'game-house-green';
const fail = code => { throw new Error(code); };
const pm2 = (args, env) => execFileSync('pm2', args, { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
const processes = () => JSON.parse(pm2(['jlist']));
export function greenEnvironment(blue, cwd, sql) {
  const original = blue?.pm2_env;
  if (!original || original.status !== 'online' || path.resolve(original.pm_cwd) !== path.resolve(cwd)) fail('BLUE_PROCESS_MISMATCH');
  const value = key => original[key] ?? original.env?.[key];
  const build = value('NEXT_BUILD_DIRECTORY');
  if (!/^\.next-release-[a-zA-Z0-9-]+$/.test(build || '') || value('SITE_CONTENT_MYSQL_ENABLED') !== 'false') fail('BLUE_ENVIRONMENT_MISMATCH');
  // PM2's nested env contains the actual process environment. Do not copy PM2
  // bookkeeping (pid, restart counters, log filenames) into the new process.
  const inherited = Object.fromEntries(Object.entries(original.env || {}).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => [k, String(v)]));
  return { ...process.env, ...inherited, NODE_ENV: 'production', NEXT_BUILD_DIRECTORY: build,
    NEXT_LOW_MEMORY_BUILD: 'true', MYSQL_DATABASE: 'gamehouse_dashboard',
    SITE_CONTENT_MYSQL_ENABLED: sql ? 'true' : 'false', SITE_CONTENT_WRITES_PAUSED: sql ? 'false' : 'true' };
}
async function publicData(port, route) {
  const response = await fetch(`http://127.0.0.1:${port}${route}?cutover=${Date.now()}`, { signal: AbortSignal.timeout(10000), cache: 'no-store' });
  if (response.status !== 200) fail('HEALTH_CHECK_FAILED');
  return response.json();
}
function stable(value) {
  if (Array.isArray(value)) return value.map(stable).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, stable(value[k])]));
  return value;
}
export async function checkGreen() {
  for (const route of ['/api/prices', '/api/popup']) {
    const [blue, green] = await Promise.all([publicData(3000, route), publicData(3001, route)]);
    if (JSON.stringify(stable(blue)) !== JSON.stringify(stable(green))) fail('PUBLIC_DATA_MISMATCH');
  }
  const response = await fetch('http://127.0.0.1:3001/api/admin/prices', { signal: AbortSignal.timeout(10000) });
  if (response.status !== 401) fail('ADMIN_AUTH_CHECK_FAILED');
  console.log('Instancias: precios y popup iguales; API administrativa protegida.');
}
async function main(args) {
  if (process.platform !== 'linux') fail('LINUX_ONLY');
  if (args.length !== 1 || !['start-firestore', 'start-sql', 'check', 'status'].includes(args[0])) fail('INVALID_ARGUMENTS');
  if (args[0] === 'check') return checkGreen();
  const list = processes(), blue = list.find(p => p.name === blueName), green = list.find(p => p.name === greenName);
  if (args[0] === 'status') {
    for (const p of [blue, green].filter(Boolean)) {
      const e = p.pm2_env, value = k => e[k] ?? e.env?.[k];
      console.log(JSON.stringify({ name: p.name, status: e.status, build: value('NEXT_BUILD_DIRECTORY'), sql: value('SITE_CONTENT_MYSQL_ENABLED'), paused: value('SITE_CONTENT_WRITES_PAUSED'), database: value('MYSQL_DATABASE') }));
    }
    return;
  }
  const sql = args[0] === 'start-sql', env = greenEnvironment(blue, process.cwd(), sql);
  if (!(await readFile(path.join(env.NEXT_BUILD_DIRECTORY, 'BUILD_ID'), 'utf8')).trim()) fail('BUILD_NOT_READY');
  if (!sql && green) fail('GREEN_ALREADY_EXISTS');
  if (sql) {
    // Restarting is allowed only while this instance has never received public
    // traffic. The nginx helper leaves this marker during prepare.
    const plan = JSON.parse(await readFile('.env.audit/site-content-nginx-plan.json', 'utf8'));
    if (plan.phase !== 'paused-blue' || !green || green.pm2_env.status !== 'online') fail('GREEN_NOT_ISOLATED');
    const e = green.pm2_env;
    if ((e.SITE_CONTENT_MYSQL_ENABLED ?? e.env?.SITE_CONTENT_MYSQL_ENABLED) !== 'false') fail('GREEN_ALREADY_SQL');
    pm2(['restart', greenName, '--update-env'], env);
  } else {
    // No npm wrapper and no public listener. Existing game-house is untouched.
    pm2(['start', path.resolve('node_modules/next/dist/bin/next'), '--name', greenName, '--cwd', process.cwd(), '--interpreter', process.execPath, '--', 'start', '--hostname', '127.0.0.1', '--port', '3001'], env);
  }
  let ready = false;
  for (let attempt = 0; attempt < 20; attempt++) {
    try { await publicData(3001, '/api/prices'); ready = true; break; } catch { await delay(1000); }
  }
  if (!ready) fail('GREEN_NOT_READY_BLUE_UNCHANGED');
  await checkGreen();
  console.log('Segunda instancia lista en 127.0.0.1:3001. No se cambio Nginx ni la instancia publica.');
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    // Never print subprocess stderr: PM2 can include the complete environment.
    console.error('Preparacion de instancia detenida (' + (/^[A-Z_]+$/.test(error.message) ? error.message : 'GREEN_FAILED') + ').');
    process.exitCode = 1;
  });
}

import { execFileSync } from 'node:child_process';
import { readFile, readdir, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { getSecurityRules } from 'firebase-admin/security-rules';
import { DATA_CONTROL_PATH } from '../app/lib/applicationDataModel.mjs';
import { legacyConnections } from './application-legacy-drain.mjs';

const fail = code => { throw Object.assign(Error(code), { code }); };
const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
const digest = content => createHash('sha256').update(content.replace(/\r/g, '').trim()).digest('hex');
export function assertFrozenRules(source, expected) {
  if (source.length !== 1 || source[0].name !== 'firestore.rules' || digest(source[0].content) !== digest(expected)) fail('CLIENT_RULES_NOT_LOCKED');
}
export async function sourceFencePreflight(app, native, { snapshotTime } = {}) {
  if (process.platform !== 'linux' || process.getuid() !== 0 || native.projectId !== 'game-house-5c6ee') fail('PRODUCTION_VPS_REQUIRED');
  const release = JSON.parse(await readFile('.env.audit/application-release.json', 'utf8'));
  if (release.phase !== 'active-bridge' || createHash('sha256').update(await readFile(release.site)).digest('hex') !== release.candidateHash) fail('BRIDGE_NOT_PUBLIC');
  const drain = JSON.parse(await readFile('.env.audit/application-legacy-drain.json', 'utf8'));
  if (drain.phase !== 'retired') fail('LEGACY_WRITERS_NOT_RETIRED');
  const list = JSON.parse(run('pm2', ['jlist'])), current = list.find(p => p.name === 'game-house-data');
  const value = key => current?.pm2_env[key] ?? current?.pm2_env.env?.[key];
  if (!current || current.pm2_env.status !== 'online' || value('DOCUMENT_STORE_BACKEND') !== 'bridge' || value('NEXT_BUILD_DIRECTORY') !== release.build || value('SITE_CONTENT_MYSQL_ENABLED') !== 'true' || list.some(p => ['game-house', 'game-house-green'].includes(p.name))) fail('APPLICATION_PROCESS_LAYOUT_CHANGED');
  if (/nginx: worker process is shutting down/.test(run('ps', ['-eo', 'args'])) || legacyConnections(run('ss', ['-Htn', 'state', 'established']))) fail('LEGACY_CONNECTIONS_REMAIN');
  const environment = await readFile('.env.production', 'utf8');
  if ((environment.match(/^DOCUMENT_STORE_BACKEND=bridge\s*$/gm) || []).length !== 1) fail('MAINTENANCE_BACKEND_NOT_PERSISTED');
  const expected = await readFile(new URL('../database/firestore-client-locked.rules', import.meta.url), 'utf8');
  assertFrozenRules((await getSecurityRules(app).getFirestoreRuleset()).source, expected);
  const control = await native.doc(DATA_CONTROL_PATH).get(), lockedAt = control.get('clientRulesLockedAt');
  if (control.get('authority') !== 'firestore' || control.get('clientRulesHash') !== digest(expected) || !lockedAt) fail('SOURCE_FENCE_NOT_RECORDED');
  const safeTime = lockedAt.toMillis() + 600000;
  if (control.readTime.toMillis() < safeTime) fail('CLIENT_RULES_PROPAGATION_PENDING');
  if (snapshotTime && (Date.parse(snapshotTime) < safeTime || Date.parse(snapshotTime) <= Date.parse(drain.retiredAt))) fail('SNAPSHOT_PREDATES_SOURCE_FENCE');
  return { release, rulesPropagationComplete: true, legacyRetiredAt: drain.retiredAt };
}
export async function verifyFreshMysqlBackup(importedAt) {
  const directory = '/var/backups/gamehouse-dashboard';
  const files = (await readdir(directory)).filter(name => /^dashboard-\d{8}T\d{6}-\d+\.sql\.gz$/.test(name)).sort().reverse();
  if (!files.length) fail('MYSQL_BACKUP_MISSING');
  const file = directory + '/' + files[0], info = await stat(file);
  if (!info.isFile() || !info.size || Date.now() - info.mtimeMs > 3600000 || info.mtimeMs < Date.parse(importedAt.replace(' ', 'T') + 'Z')) fail('MYSQL_BACKUP_NOT_FRESH');
  const expected = (await readFile(file + '.sha256', 'utf8')).split(/\s+/)[0];
  if (!/^[a-f0-9]{64}$/.test(expected)) fail('MYSQL_BACKUP_CHECKSUM_INVALID');
  const hash = createHash('sha256'); for await (const chunk of createReadStream(file)) hash.update(chunk);
  if (hash.digest('hex') !== expected) fail('MYSQL_BACKUP_CHECKSUM_MISMATCH');
  run('gzip', ['-t', file]); return { file, checksumVerified: true };
}

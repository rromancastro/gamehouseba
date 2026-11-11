import { readFile, writeFile, rename, stat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export function runtimeBackendContents(contents, backend) {
  if (!['firestore', 'bridge', 'mysql'].includes(backend)) throw Error('INVALID_RUNTIME_BACKEND');
  const expression = /^(?:export[ \t]+)?DOCUMENT_STORE_BACKEND[ \t]*=.*$/gm;
  if ((contents.match(expression) || []).length > 1) throw Error('DUPLICATE_BACKEND_SETTING');
  const line = 'DOCUMENT_STORE_BACKEND=' + backend;
  return expression.test(contents) ? contents.replace(expression, line) : contents.replace(/\s*$/, '') + '\n' + line + '\n';
}
export async function persistRuntimeBackend(backend, backup) {
  if (process.platform !== 'linux' || process.getuid() !== 0 || !backup.startsWith('/var/backups/gamehouse-application/')) throw Error('INVALID_RUNTIME_ENVIRONMENT');
  const file = path.resolve('.env.production');
  if (await realpath(file) !== file) throw Error('ENVIRONMENT_SYMLINK_NOT_ALLOWED');
  const [contents, info] = await Promise.all([readFile(file, 'utf8'), stat(file)]), next = runtimeBackendContents(contents, backend);
  if (next === contents) return;
  await writeFile(path.join(backup, 'production-before-' + backend + '-' + Date.now() + '.env'), contents, { flag: 'wx', mode: 0o600 });
  const temporary = path.join(path.dirname(file), '.env.data-' + randomUUID());
  await writeFile(temporary, next, { flag: 'wx', mode: info.mode & 0o777 }); await rename(temporary, file);
}

import { readFile, writeFile, mkdir, cp, lstat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';

const files = [
  'database/dashboard/013_expense_whatsapp_comments.sql',
  'package.json', 'package-lock.json',
  'app/[locale]/components/AdminComponent.jsx', 'app/[locale]/components/AdminExpenses.jsx', 'app/[locale]/components/AdminExpenses.module.css',
  'app/[locale]/components/ExpenseAttachment.jsx',
  'app/lib/adminPermissions.mjs', 'app/lib/bookeoRouteSecurity.js', 'app/lib/popupConfig.js', 'app/lib/siteContentModel.mjs',
  'app/lib/expenses/auth.js', 'app/lib/expenses/config.mjs', 'app/lib/expenses/files.mjs', 'app/lib/expenses/model.mjs', 'app/lib/expenses/notifications.mjs', 'app/lib/expenses/repository.mjs',
  'app/api/admin/access/route.js', 'app/api/admin/expenses/route.js', 'app/api/admin/expenses/[id]/route.js', 'app/api/admin/expenses/[id]/attachment/route.js',
  'app/api/admin/booking-phone/route.js', 'app/api/admin/booking-status/route.js', 'app/api/admin/gift-cards/route.js', 'app/api/admin/prices/route.js',
  'app/api/admin/whatsapp-confirmations/route.js', 'app/api/admin/whatsapp-messages/route.js', 'app/api/admin/whatsapp-photos/route.js', 'app/api/whatsapp-webhook/route.js',
  'database/dashboard/010_expense_requests.sql', 'database/dashboard/011_expense_numbers.sql', 'database/dashboard/012_expense_payment_notifications.sql', 'ecosystem.expenses.config.cjs', 'scripts/process-expense-notifications.mjs', 'scripts/deploy-expenses-vps.mjs', 'docs/solicitudes-de-gasto.md',
];
const normalize = contents => contents.replace(/\r\n/g, '\n');
const digest = contents => createHash('sha256').update(normalize(contents)).digest('hex');
try {
  const staging = path.resolve('.cache/expenses-package'), archive = path.resolve('.cache/gamehouse-expenses.tar.gz');
  await mkdir(staging, { recursive: true });
  const manifest = { kind: 'gamehouse-expenses-v1', generatedAt: new Date().toISOString(), files: [] };
  for (const file of files) {
    if (!(await lstat(file)).isFile()) throw Error('PACKAGE_REQUIRES_REGULAR_FILES');
    const contents = normalize(await readFile(file, 'utf8'));
    let before = null;
    // cat-file requires this exact blob; git show can interpret brackets as a
    // path pattern and print a commit instead of failing for a missing file.
    try { before = digest(execFileSync('git', ['cat-file', 'blob', 'HEAD:' + file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch {}
    const target = path.join(staging, file); await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, contents);
    manifest.files.push({ path: file, before, after: digest(contents) });
  }
  await writeFile(path.join(staging, 'expenses-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  const entries = [...files, 'expenses-manifest.json'];
  execFileSync('tar', ['-czf', archive, '-C', staging, ...entries], { stdio: ['ignore', 'pipe', 'pipe'] });
  const checksum = createHash('sha256').update(await readFile(archive)).digest('hex');
  await writeFile(archive + '.sha256', checksum + '  gamehouse-expenses.tar.gz\n');
  await cp(path.join(staging, 'expenses-manifest.json'), archive + '.manifest.json');
  console.log(JSON.stringify({ archive, files: files.length, bytes: (await lstat(archive)).size, checksum, containsCredentials: false, containsDatabaseCopy: false }));
} catch (error) { console.error('No se pudo preparar el paquete:', error.code || 'EXPENSE_PACKAGE_FAILED'); process.exitCode = 1; }

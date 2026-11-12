import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalOverrides, isOldDeploymentPath } from '../scripts/restore-traditional-deploy.mjs';
test('traditional checkout preserves live SQL, notifications and external uploads with only .next', () => {
  const base = { DOCUMENT_STORE_BACKEND: 'mysql', MYSQL_DATABASE: 'gamehouse_dashboard', SITE_CONTENT_MYSQL_ENABLED: 'true', EXPENSE_UPLOAD_DIR: '/var/lib/gamehouse/expense-attachments', EXPENSE_NOTIFICATIONS_ENABLED: 'true', EXPENSE_WHATSAPP_LANGUAGE: 'es_AR', EXPENSE_DANIELA_EMAIL: 'daniela@example.com', MYSQL_PASSWORD: 'must-not-be-rewritten', NEXT_BUILD_DIRECTORY: '.next-release-old' };
  const result = canonicalOverrides(base);
  assert.equal(result.NEXT_BUILD_DIRECTORY, '.next'); assert.equal(result.DOCUMENT_STORE_BACKEND, 'mysql'); assert.equal(result.EXPENSE_UPLOAD_DIR, base.EXPENSE_UPLOAD_DIR); assert.equal(result.EXPENSE_NOTIFICATIONS_ENABLED, 'true'); assert.equal(result.EXPENSE_DANIELA_EMAIL, base.EXPENSE_DANIELA_EMAIL); assert.equal(result.MYSQL_PASSWORD, undefined);
  for (const changes of [{ DOCUMENT_STORE_BACKEND: 'firestore' }, { LOCAL_SQL_MODE: 'true' }, { EXPENSE_UPLOAD_DIR: '/var/www/gamehouseba/public/uploads' }, { EXPENSE_UPLOAD_DIR: '../uploads' }]) assert.throws(() => canonicalOverrides({ ...base, ...changes }));
});
test('cleanup accepts only old release directories and its own uploaded package', () => {
  for (const target of ['/var/www/gamehouse-expenses-1794465611524-fe195ab1', '/var/www/gamehouseba/.next-release-expenses-1794465611524-fe195ab1', '/root/gamehouse-expenses-package', '/root/gamehouse-expenses.tar.gz']) assert.equal(isOldDeploymentPath(target), true, target);
  for (const target of ['/var/www/gamehouseba', '/var/www/gamehouseba/.next', '/var/www/gamehouseba/.data', '/var/lib/gamehouse/expense-attachments', '/var/backups/gamehouse-expenses', '/root/sql-recovery-20261111.tar.gz', '/var/www/gamehouse-expenses-1794465611524-fe195ab1/../gamehouseba']) assert.equal(isOldDeploymentPath(target), false, target);
});

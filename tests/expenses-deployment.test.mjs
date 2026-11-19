import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { expenseEnvironment, expensesProxyConfig, sourceDigest, verifySharpDependency, waitForPublicExpenses } from '../scripts/deploy-expenses-vps.mjs';
test('deployment verifies installed Sharp through its public entry point', () => {
  assert.doesNotThrow(() => verifySharpDependency(createRequire(import.meta.url)));
  assert.throws(() => verifySharpDependency(() => ({ versions: { sharp: '0.1.0' } })), /SHARP_DEPENDENCY_REQUIRES_INSTALL/);
});
test('public check tolerates the old nginx worker during reload and still requires an unauthenticated 401', async () => {
  const statuses = [404, 404, 401], reports = [], waits = [];
  await waitForPublicExpenses({ request: async (_url, options) => { assert.equal(options.redirect, 'manual'); assert.equal(options.headers.Connection, 'close'); return new Response('', { status: statuses.shift() }); }, pause: async milliseconds => waits.push(milliseconds), report: item => reports.push(JSON.parse(item)) });
  assert.equal(statuses.length, 0); assert.deepEqual(waits, [1000, 1000]); assert.deepEqual(reports.map(item => item.status), [404, 404]);
  let calls = 0;
  await assert.rejects(waitForPublicExpenses({ request: async () => { calls++; return new Response('private response body', { status: 404 }); }, pause: async () => {}, report: item => assert.doesNotMatch(item, /private response body/), attempts: 3 }), /PUBLIC_EXPENSE_ROUTE_CHECK_FAILED/);
  assert.equal(calls, 3);
});
test('expense release preserves SQL runtime and credentials and starts paused', () => {
  const base = { DOCUMENT_STORE_BACKEND: 'mysql', SITE_CONTENT_MYSQL_ENABLED: 'true', MYSQL_DATABASE: 'gamehouse_dashboard', WHATSAPP_ACCESS_TOKEN: 'existing', SMTP_PASS: 'existing-pass' };
  const env = expenseEnvironment(base, '.next-release-expenses-test', '/var/lib/gamehouse/expense-attachments');
  assert.equal(env.DOCUMENT_STORE_BACKEND, 'mysql'); assert.equal(env.WHATSAPP_ACCESS_TOKEN, base.WHATSAPP_ACCESS_TOKEN); assert.equal(env.SMTP_PASS, base.SMTP_PASS);
  assert.equal(env.EXPENSE_NOTIFICATIONS_ENABLED, 'false'); assert.equal(env.EXPENSE_WHATSAPP_LANGUAGE, 'es_AR');
  assert.equal(env.EXPENSE_WHATSAPP_COMMENTS_ENABLED, 'false');
  const comments = expenseEnvironment({ ...base, EXPENSE_WHATSAPP_COMMENTS_ENABLED: 'true', EXPENSE_WHATSAPP_TEMPLATE: 'gasto_v2', EXPENSE_WHATSAPP_IMAGE_TEMPLATE: 'imagen_v2', EXPENSE_WHATSAPP_DOCUMENT_TEMPLATE: 'pdf_v2' }, '.next-release-expenses-test', '/var/lib/gamehouse/expense-attachments');
  assert.equal(comments.EXPENSE_WHATSAPP_COMMENTS_ENABLED, 'true');
  assert.equal(comments.EXPENSE_WHATSAPP_TEMPLATE, 'gasto_v2'); assert.equal(comments.EXPENSE_WHATSAPP_IMAGE_TEMPLATE, 'imagen_v2'); assert.equal(comments.EXPENSE_WHATSAPP_DOCUMENT_TEMPLATE, 'pdf_v2');
  for (const changes of [{ DOCUMENT_STORE_BACKEND: 'firestore' }, { DOCUMENT_STORE_BACKEND: 'bridge' }, { MYSQL_DATABASE: 'gamehouse_local_sql' }, { LOCAL_SQL_MODE: 'true' }, { FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099' }]) assert.throws(() => expenseEnvironment({ ...base, ...changes }), /ACTIVE_SQL_RUNTIME_REQUIRED/);
});
test('proxy switch affects only expected upstream and sets attachment limit at serving location', () => {
  const before = 'server {\n server_name gamehouseba.com;\n location / {\n proxy_pass http://127.0.0.1:3002;\n }\n}';
  const after = expensesProxyConfig(before, 3002, 3004);
  assert.match(after, /127\.0\.0\.1:3004;/); assert.doesNotMatch(after, /127\.0\.0\.1:3002;/); assert.match(after, /location \/ \{\n\s*client_max_body_size 12m;/);
  assert.match(expensesProxyConfig(before.replace('proxy_pass', 'client_max_body_size 1m;\n proxy_pass'), 3002, 3004), /client_max_body_size 12m;/);
  assert.match(expensesProxyConfig(before.replace('proxy_pass', 'client_max_body_size 25m;\n proxy_pass'), 3002, 3004), /client_max_body_size 25m;/);
  assert.throws(() => expensesProxyConfig(before, 3001, 3004), /UNEXPECTED_EXPENSE_PROXY/);
  assert.throws(() => expensesProxyConfig(before.replace('proxy_pass', 'client_max_body_size $limit;\n proxy_pass'), 3002, 3004), /VARIABLE_BODY_LIMIT/);
  assert.equal(sourceDigest('line\r\n'), sourceDigest('line\n'));
});

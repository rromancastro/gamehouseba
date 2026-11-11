import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lowReadEnvironment, lowReadProxy } from '../scripts/deploy-read-reduction.mjs';
import { runtimeBackendContents } from '../scripts/application-runtime-env.mjs';

test('read reduction enforces native Firestore, disabled capture and SQL site content without changing the live process', () => {
  const current = { name: 'game-house-data', pm2_env: { status: 'online', pm_cwd: process.cwd(), env: { DOCUMENT_STORE_BACKEND: 'firestore', SITE_CONTENT_MYSQL_ENABLED: 'true', BOOKING_CHANGE_JOURNAL_ENABLED: 'false', FIRESTORE_EMULATOR_HOST: 'test-only:1', PRIVATE_TEST: 'preserved' } } };
  const before = JSON.stringify(current), env = lowReadEnvironment(current, '.next-release-data-abcdef123456-1234', process.cwd());
  assert.equal(env.DOCUMENT_STORE_BACKEND, 'firestore'); assert.equal(env.BOOKING_CHANGE_JOURNAL_ENABLED, 'false'); assert.equal(env.SITE_CONTENT_MYSQL_ENABLED, 'true'); assert.equal(env.FIRESTORE_EMULATOR_HOST, undefined); assert.equal(env.PRIVATE_TEST, 'preserved'); assert.equal(JSON.stringify(current), before);
  assert.throws(() => lowReadEnvironment({ ...current, name: 'another' }, '.next-release-data-abcdef-1234', process.cwd()));
  const bridge = structuredClone(current); bridge.pm2_env.env.DOCUMENT_STORE_BACKEND = 'bridge'; assert.throws(() => lowReadEnvironment(bridge, '.next-release-data-abcdef-1234', process.cwd()));
});
test('read reduction changes only the current upstream and persists native mode for maintenance commands', () => {
  const original = 'server {\nserver_name gamehouseba.com;\nlocation / {\n proxy_pass http://127.0.0.1:3002;\n proxy_read_timeout 86400;\n}\n}\n';
  assert.equal(lowReadProxy(original), original.replace(':3002;', ':3003;'));
  assert.throws(() => lowReadProxy(original + '\nproxy_pass http://other;'));
  const env = 'MYSQL_PASSWORD="test-only"\nDOCUMENT_STORE_BACKEND=bridge\n';
  assert.equal(runtimeBackendContents(env, 'firestore'), env.replace('=bridge', '=firestore'));
});

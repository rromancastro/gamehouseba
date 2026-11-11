import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applicationReleaseEnvironment, applicationProxyConfig } from '../scripts/application-release.mjs';

test('application release preserves SQL site content and keeps the existing process untouched', () => {
  const current = { name: 'game-house-green', pm2_env: { status: 'online', pm_cwd: process.cwd(), env: { SITE_CONTENT_MYSQL_ENABLED: 'true', SITE_CONTENT_WRITES_PAUSED: 'false', MYSQL_DATABASE: 'gamehouse_dashboard', PRIVATE_TEST: 'retained' } } };
  const before = JSON.stringify(current), env = applicationReleaseEnvironment(current, '.next-release-data-abcdef123456-1234', process.cwd());
  assert.equal(env.DOCUMENT_STORE_BACKEND, 'bridge'); assert.equal(env.SITE_CONTENT_MYSQL_ENABLED, 'true'); assert.equal(env.SITE_CONTENT_WRITES_PAUSED, 'false');
  assert.equal(env.PRIVATE_TEST, 'retained'); assert.equal(JSON.stringify(current), before);
  assert.throws(() => applicationReleaseEnvironment({ ...current, name: 'another' }, '.next-release-data-abcdef-1234', process.cwd()));
  assert.throws(() => applicationReleaseEnvironment(current, '../active-build', process.cwd()));
});
test('application proxy replacement targets only the known upstream', () => {
  const original = 'server {\nserver_name gamehouseba.com www.gamehouseba.com;\nlocation / {\n proxy_pass http://127.0.0.1:3001;\n proxy_read_timeout 86400;\n}\n listen 443 ssl;\n}\n';
  const candidate = applicationProxyConfig(original);
  assert.equal(candidate, original.replace(':3001;', ':3002;'));
  assert.throws(() => applicationProxyConfig(original + '\nproxy_pass http://other;'));
  assert.throws(() => applicationProxyConfig(original.replace(':3001;', ':3000;')));
});

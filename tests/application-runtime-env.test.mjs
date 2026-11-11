import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runtimeBackendContents } from '../scripts/application-runtime-env.mjs';
import { legacyConnections } from '../scripts/application-legacy-drain.mjs';

test('runtime backend changes preserve credentials and other settings without exposing them', () => {
  const original = 'MYSQL_PASSWORD="test-only-not-a-real-secret"\nSITE_CONTENT_MYSQL_ENABLED=true\n';
  const bridge = runtimeBackendContents(original, 'bridge'); assert.equal(bridge, original + 'DOCUMENT_STORE_BACKEND=bridge\n');
  const mysql = runtimeBackendContents(bridge, 'mysql'); assert.equal(mysql, original + 'DOCUMENT_STORE_BACKEND=mysql\n');
  assert.equal(runtimeBackendContents(mysql, 'mysql'), mysql);
  assert.throws(() => runtimeBackendContents('DOCUMENT_STORE_BACKEND=bridge\nDOCUMENT_STORE_BACKEND=mysql\n', 'mysql'));
  assert.throws(() => runtimeBackendContents(original, 'unexpected'));
});
test('legacy drain counts both sides of established loopback connections and ignores the new listener', () => {
  assert.equal(legacyConnections('0 0 127.0.0.1:3001 127.0.0.1:55660\n0 0 127.0.0.1:55660 127.0.0.1:3001\n0 0 127.0.0.1:3002 127.0.0.1:55555'), 2);
  assert.equal(legacyConnections('0 0 [::1]:3000 [::1]:55555\n'), 1);
  assert.equal(legacyConnections(''), 0);
});

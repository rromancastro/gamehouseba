import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFrozenRules } from '../scripts/application-data-preflight.mjs';

test('handoff accepts only the exact checked client rules, with harmless line-ending differences', () => {
  const expected = "rules_version = '2';\nservice cloud.firestore {\n match /databases/{database}/documents {\n  match /{document=**} { allow read, write: if false; }\n }\n}\n";
  assert.doesNotThrow(() => assertFrozenRules([{ name: 'firestore.rules', content: expected.replace(/\n/g, '\r\n') }], expected));
  assert.throws(() => assertFrozenRules([{ name: 'firestore.rules', content: expected.replace('false', 'true') }], expected), { code: 'CLIENT_RULES_NOT_LOCKED' });
  assert.throws(() => assertFrozenRules([{ name: 'firestore.rules', content: expected }, { name: 'other.rules', content: expected }], expected));
});

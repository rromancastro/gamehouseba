import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runConfirmationCron } from '../scripts/run-whatsapp-confirmation-cron.mjs';

test('checking cron configuration and disabled runs never call the sending endpoint', async () => {
  let calls = 0;
  const request = async () => { calls++; throw Error('UNEXPECTED_SEND'); };
  const checked = await runConfirmationCron({ env: { WHATSAPP_AUTOMATION_ENABLED: 'true', CRON_SECRET: 'test-secret' }, request });
  assert.equal(checked.requested, false);
  assert.equal(JSON.stringify(checked).includes('test-secret'), false);
  const disabled = await runConfirmationCron({ mode: '--run', env: { WHATSAPP_AUTOMATION_ENABLED: 'false', CRON_SECRET: 'test-secret' }, request });
  assert.equal(disabled.skipped, 'automation_disabled');
  assert.equal(calls, 0);
});

test('an enabled cron makes one authenticated request and reports partial failures', async () => {
  const calls = [];
  const result = await runConfirmationCron({ mode: '--run', env: { WHATSAPP_AUTOMATION_ENABLED: 'true', CRON_SECRET: 'test-secret' }, request: async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, json: async () => ({ enabled: true, matched: 3, processed: 2, results: [{ sent: true }, { error: 'rejected' }] }) };
  } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://gamehouseba.com/api/send-whatsapp-booking-confirmations');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-secret');
  assert.equal(calls[0].options.redirect, 'error');
  assert.equal(result.failed, 1);
  assert.equal(JSON.stringify(result).includes('test-secret'), false);
});

test('configuration and authorization failures stop without automatic retries', async () => {
  let calls = 0;
  const env = { WHATSAPP_AUTOMATION_ENABLED: 'true' };
  const request = async () => { calls++; return { ok: false, status: 401, json: async () => ({ error: 'unauthorized' }) }; };
  await assert.rejects(runConfirmationCron({ mode: '--run', env, request }), /CRON_SECRET_INVALID/);
  assert.equal(calls, 0);
  await assert.rejects(runConfirmationCron({ mode: '--run', env: { ...env, CRON_SECRET: 'test-secret' }, request }), /CONFIRMATION_CRON_HTTP_401/);
  assert.equal(calls, 1);
});

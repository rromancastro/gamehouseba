import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { scriptIsMain } from './script-main.mjs';

const endpoint = 'https://gamehouseba.com/api/send-whatsapp-booking-confirmations';

export async function runConfirmationCron({ mode = '--check', env = process.env, request = fetch } = {}) {
  if (!['--check', '--run'].includes(mode)) throw Error('INVALID_CRON_MODE');
  const enabled = String(env.WHATSAPP_AUTOMATION_ENABLED || '').trim().toLowerCase() === 'true';
  const secretConfigured = Boolean(env.CRON_SECRET?.trim());
  if (mode === '--check') return { mode, enabled, secretConfigured, endpoint, requested: false };
  if (!enabled) return { mode, enabled: false, skipped: 'automation_disabled', requested: false };
  if (!secretConfigured || /[\r\n]/.test(env.CRON_SECRET)) throw Error('CRON_SECRET_INVALID');

  const response = await request(endpoint, {
    method: 'GET', redirect: 'error',
    headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
    signal: AbortSignal.timeout(300_000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(`CONFIRMATION_CRON_HTTP_${response.status}`);
  if (result.enabled !== true) throw Error('CONFIRMATION_RUNTIME_DISABLED');
  return {
    mode, enabled: true, requested: true, status: response.status,
    matched: result.matched, processed: result.processed,
    failed: (result.results || []).filter(item => item.error).length,
  };
}

if (scriptIsMain(import.meta.url)) {
  try {
    if (process.argv.length > 3) throw Error('INVALID_CRON_ARGUMENTS');
    const require = createRequire(import.meta.url);
    require('@next/env').loadEnvConfig(fileURLToPath(new URL('../', import.meta.url)), false, { info() {}, error() {} });
    const report = await runConfirmationCron({ mode: process.argv[2] || '--check' });
    console.log(JSON.stringify({ at: new Date().toISOString(), ...report }));
    if (report.failed) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({ at: new Date().toISOString(), error: /^[A-Z_0-9]+$/.test(error.message) ? error.message : 'CONFIRMATION_CRON_FAILED' }));
    process.exitCode = 1;
  }
}

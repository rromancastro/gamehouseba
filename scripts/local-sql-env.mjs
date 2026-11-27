import { readFile } from 'node:fs/promises';

export async function localSqlEnvironment(base = process.env) {
  const config = JSON.parse(await readFile('.env.sql-local.json', 'utf8'));
  if (config.host !== '127.0.0.1' || config.port !== 3306 || config.database !== 'gamehouse_local_sql' || !/^gh_local_[a-f0-9]{8}$/.test(config.user)) throw Error('LOCAL_SQL_CONFIGURATION_REQUIRED');
  return { ...base, MYSQL_HOST: config.host, MYSQL_PORT: String(config.port), MYSQL_DATABASE: config.database, MYSQL_USER: config.user, MYSQL_PASSWORD: config.password,
    DOCUMENT_STORE_BACKEND: 'mysql', SITE_CONTENT_MYSQL_ENABLED: 'true', SITE_CONTENT_WRITES_PAUSED: 'false', BOOKING_CHANGE_JOURNAL_ENABLED: 'false',
    FIRESTORE_EMULATOR_HOST: '127.0.0.1:1', LOCAL_SQL_MODE: 'true', LOCAL_BOOKING_PAYMENT_TEST: 'false', NEXT_BUILD_DIRECTORY: '.next-sql-local', NEXT_LOW_MEMORY_BUILD: 'true',
    WHATSAPP_AUTOMATION_ENABLED: 'false', WHATSAPP_ACCESS_TOKEN: '', MP_ACCESS_TOKEN: '', MP_CHECKOUT_MODE: 'test', BOOKING_DEPOSIT_CHECKOUT_MODE: 'test', SMTP_HOST: '127.0.0.1', SMTP_PORT: '1', SMTP_SECURE: 'false', SMTP_USER: 'local-disabled', SMTP_PASS: 'local-disabled', DASHBOARD_SYNC_ENABLED: 'false' };
}

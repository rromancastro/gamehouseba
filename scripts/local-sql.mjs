import nextEnv from '@next/env';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { localSqlEnvironment } from './local-sql-env.mjs';
import { loadPaymentTestEnvironment } from './local-payment-test-env.mjs';

try {
  const [command, ...extra] = process.argv.slice(2);
  const paymentTest = extra.includes('--payments-test');
  if (paymentTest && command !== 'dev') throw Error('PAYMENT_TEST_REQUIRES_DEV');
  if (!['dev', 'build', 'start'].includes(command)) throw Error('INVALID_LOCAL_COMMAND');
  nextEnv.loadEnvConfig(process.cwd(), command === 'dev');
  let env = await localSqlEnvironment(); env.NODE_ENV = command === 'dev' ? 'development' : 'production';
  if (paymentTest) env = await loadPaymentTestEnvironment(env);
  if (command !== 'dev') env.NEXT_BUILD_DIRECTORY = '.next-sql-local-build';
  env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
  const guard = pathToFileURL(fileURLToPath(new URL('./local-sql-network-guard.mjs', import.meta.url))).href;
  env.NODE_OPTIONS = (env.NODE_OPTIONS || '') + ' --import=' + guard;
  const args = [fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url)), command, ...(command === 'build' ? ['--webpack'] : ['--hostname', '127.0.0.1']), ...extra.filter(arg => arg !== '--payments-test')];
  console.log('SQL local: 127.0.0.1:3306/gamehouse_local_sql. Firestore de produccion bloqueado. Envios y pagos reales desactivados.');
  if (paymentTest) console.log('Checkout de prueba de Mercado Pago habilitado. Bookeo simulado; no se crean reservas reales.');
  const child = spawn(process.execPath, args, { env, stdio: 'inherit', windowsHide: true });
  child.once('error', () => { console.error('No se pudo iniciar Next local.'); process.exitCode = 1; });
  child.once('exit', code => { process.exitCode = code ?? 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal));
} catch (cause) { console.error('Inicio SQL local detenido (' + (cause.message === 'MISSING_PAYMENT_TEST_CREDENTIALS' ? 'Completa MP_TEST_ACCESS_TOKEN en .env.payments-test.local' : cause.code === 'ENOENT' ? 'Ejecuta npm run db:local-setup primero' : /^[A-Z_]+$/.test(cause.message) ? cause.message : 'LOCAL_PROFILE_FAILED') + ').'); process.exitCode = 1; }

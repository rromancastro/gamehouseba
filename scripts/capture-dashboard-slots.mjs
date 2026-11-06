import nextEnv from '@next/env';
import { openDashboardDatabase } from '../app/lib/dashboard/database.mjs';
import { requestBookeo } from '../app/lib/bookeoClient.js';
import { captureDashboardSlots } from '../app/lib/dashboard/slotCapture.mjs';

nextEnv.loadEnvConfig(process.cwd());
let db;
try {
  db = await openDashboardDatabase();
  const result = await captureDashboardSlots({ db, request: requestBookeo });
  console.log(JSON.stringify(result));
  if (result.status === 'pending') process.exitCode = 1;
} catch (error) {
  console.error('Captura de ocupación detenida: ' + (error.status ? 'HTTP_' + error.status : error.code || error.message));
  process.exitCode = 1;
} finally {
  await db?.end();
}

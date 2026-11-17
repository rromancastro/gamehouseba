import nextEnv from '@next/env';
import { openDashboardDatabase } from '../app/lib/dashboard/database.mjs';
import { requestBookeo } from '../app/lib/bookeoClient.js';
import { refreshBookingCoverage } from '../app/lib/dashboard/bookingCoverage.mjs';

nextEnv.loadEnvConfig(process.cwd());
let db;
try {
  if (process.env.LOCAL_SQL_MODE === 'true') throw Error('PRODUCTION_COVERAGE_WORKER_ONLY');
  db = await openDashboardDatabase();
  const result = await refreshBookingCoverage({ db, request: requestBookeo });
  console.log(JSON.stringify(result));
  if (result.status === 'pending') process.exitCode = 1;
} catch (error) {
  console.error('Cobertura de reservas detenida: ' + (error.status ? 'HTTP_' + error.status : error.code || error.message));
  process.exitCode = 1;
} finally { await db?.end(); }

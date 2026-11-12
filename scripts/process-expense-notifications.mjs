import nextEnv from '@next/env';
import { processExpenseNotifications, notificationEnabled } from '../app/lib/expenses/notifications.mjs';
import { getDashboardDatabasePool } from '../app/lib/dashboard/database.mjs';
nextEnv.loadEnvConfig(process.cwd());
let stopping = false;
process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });
try {
  if (!notificationEnabled()) throw Error('EXPENSE_NOTIFICATIONS_DISABLED');
  do {
    try { await processExpenseNotifications(); }
    catch (error) { console.error('No se pudo procesar la cola de gastos:', /^[A-Z_]+$/.test(error.code || '') ? error.code : 'QUEUE_FAILED'); }
    if (process.argv.includes('--once') || stopping) break;
    // Short waits allow graceful PM2 shutdown without abandoning an active delivery.
    for (let tick = 0; tick < 15 && !stopping; tick++) await new Promise(resolve => setTimeout(resolve, 1000));
  } while (!stopping);
} catch (error) { console.error(error.message === 'EXPENSE_NOTIFICATIONS_DISABLED' ? error.message : 'EXPENSE_WORKER_FAILED'); process.exitCode = 1; }
finally { await getDashboardDatabasePool().end(); }

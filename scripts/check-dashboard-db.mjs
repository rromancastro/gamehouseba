import nextEnv from '@next/env';
import { openDashboardDatabase } from '../app/lib/dashboard/database.mjs';
nextEnv.loadEnvConfig(process.cwd());
let connection;
try {
  connection = await openDashboardDatabase();
  const [[row]] = await connection.execute('SELECT DATABASE() AS databaseName, VERSION() AS version');
  console.log('Conexion correcta a MySQL.');
  console.log('Base: ' + row.databaseName);
  console.log('Version: ' + row.version);
} catch (error) {
  console.error('No se pudo conectar a MySQL (' + (error.code || error.message) + ').');
  process.exitCode = 1;
} finally {
  if (connection) await connection.end();
}

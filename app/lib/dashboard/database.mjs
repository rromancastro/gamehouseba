import mysql from 'mysql2/promise';

export function getDashboardDatabaseConfig() {
  if (typeof window !== 'undefined') throw new Error('MySQL solo se utiliza desde el servidor.');
  const required = ['MYSQL_HOST', 'MYSQL_PORT', 'MYSQL_DATABASE', 'MYSQL_USER', 'MYSQL_PASSWORD'];
  const missing = required.filter(key => !process.env[key]);
  if (missing.length) throw new Error('Faltan variables: ' + missing.join(', '));
  const port = Number(process.env.MYSQL_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('MYSQL_PORT no es valido.');
  return {
    host: process.env.MYSQL_HOST, port,
    database: process.env.MYSQL_DATABASE,
    user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD,
    connectTimeout: 10000, multipleStatements: false,
    charset: 'utf8mb4', timezone: 'Z', dateStrings: true,
    supportBigNumbers: true, bigNumberStrings: true,
  };
}

export async function openDashboardDatabase() {
  const connection = await mysql.createConnection(getDashboardDatabaseConfig());
  try {
    await connection.query("SET time_zone = '+00:00'");
    return connection;
  } catch (error) { await connection.end(); throw error; }
}

export function getDashboardDatabasePool() {
  if (!globalThis.__GAMEHOUSE_DASHBOARD_MYSQL_POOL__) {
    const pool = mysql.createPool({
      ...getDashboardDatabaseConfig(), connectionLimit: 3, maxIdle: 1,
      idleTimeout: 60000, waitForConnections: true, queueLimit: 20,
    });
    // All date parameters must be normalized to UTC before persistence.
    globalThis.__GAMEHOUSE_DASHBOARD_MYSQL_POOL__ = pool;
  }
  return globalThis.__GAMEHOUSE_DASHBOARD_MYSQL_POOL__;
}

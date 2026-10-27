import nextEnv from '@next/env';
import {readdir,readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {openDashboardDatabase} from '../app/lib/dashboard/database.mjs';

nextEnv.loadEnvConfig(process.cwd());
const warnings=[];
let connection;
try {
  connection=await openDashboardDatabase();
  await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  await connection.beginTransaction();
  const [applied]=await connection.query('SELECT version,checksum FROM dashboard_schema_migrations');
  for(const name of (await readdir(new URL('../database/dashboard/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort()) {
    const checksum=createHash('sha256').update(await readFile(new URL('../database/dashboard/'+name,import.meta.url))).digest('hex');
    if(!applied.some(r=>r.version===name&&r.checksum===checksum))warnings.push('Migración pendiente o distinta: '+name);
  }
  const [[settings]]=await connection.query('SELECT monthly_room_target FROM dashboard_settings WHERE id=1');
  if(!settings?.monthly_room_target)warnings.push('Falta objetivo por sala.');
  const [[health]]=await connection.query(`SELECT COUNT(*) bookings,MAX(synced_at_utc) latest_sync_utc,
    SUM(start_time_utc IS NULL OR creation_time_utc IS NULL) missing_dates,
    SUM(total_gross IS NULL) missing_prices,
    SUM(currency IS NOT NULL AND currency<>'ARS') foreign_currency
    FROM dashboard_bookings`);
  if(Number(health.missing_dates)||Number(health.missing_prices)||Number(health.foreign_currency))warnings.push('Hay fechas, importes o monedas para revisar.');
  const [imports]=await connection.query("SELECT status,COUNT(*) total FROM dashboard_import_runs GROUP BY status");
  if(imports.some(r=>r.status!=='completed'))warnings.push('Hay importaciones incompletas; no repetirlas sin revisar su estado.');
  const [gaps]=await connection.query("SELECT state_value FROM dashboard_sync_state WHERE state_key='webhook_gap'");
  if(gaps.some(r=>{const v=typeof r.state_value==='string'?JSON.parse(r.state_value):r.state_value;return v?.requiresReview;}))warnings.push('Bookeo notificó un webhook perdido; requiere conciliación.');
  const [monthly]=await connection.query(`SELECT DATE_FORMAT(DATE_SUB(start_time_utc,INTERVAL 3 HOUR),'%Y-%m') month,
    COUNT(*) total,SUM(canceled=1) canceled,
    SUM(canceled=0 AND (accepted IS NULL OR accepted=1)) active,
    SUM(CASE WHEN canceled=0 AND (accepted IS NULL OR accepted=1) THEN total_gross ELSE 0 END) gross
    FROM dashboard_bookings GROUP BY month ORDER BY month DESC LIMIT 3`);
  await connection.commit();
  console.log(JSON.stringify({database:health,target:settings?.monthly_room_target,imports,monthly},null,2));
  if(process.env.DASHBOARD_SYNC_ENABLED!=='true')warnings.push('DASHBOARD_SYNC_ENABLED no está activado.');
  const directory=path.resolve(process.env.DASHBOARD_SYNC_DIR||'.data/dashboard-sync');
  let files=[];try{files=(await readdir(directory)).filter(n=>/^\d{16}-[a-f0-9]{64}\.json$/.test(n));}catch(e){if(e.code!=='ENOENT')throw e;}
  let failed=0,oldestAgeSeconds=0;
  for(const name of files){const file=path.join(directory,name);try{const job=JSON.parse(await readFile(file,'utf8'));if(job.errorCode)failed++;const info=await stat(file);oldestAgeSeconds=Math.max(oldestAgeSeconds,Math.round((Date.now()-info.birthtimeMs)/1000));}catch(e){if(e.code!=='ENOENT')throw e;}}
  if(failed||oldestAgeSeconds>300)warnings.push('La cola contiene errores o trabajos con más de 5 minutos.');
  console.log(JSON.stringify({queue:{pending:files.length,failed,oldestAgeSeconds},warnings},null,2));
  console.log('Auditoría de solo lectura: no consulta Bookeo ni modifica datos. No verifica backups ni configuración remota del proxy.');
  if(warnings.length)process.exitCode=1;
}catch(error){console.error('Auditoría incompleta: '+(error.code||'AUDIT_FAILED'));process.exitCode=1;}
finally{await connection?.end();}

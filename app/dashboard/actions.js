'use server';
import {getDashboardUser} from '@/app/lib/dashboardSession';
import {getDashboardDatabasePool} from '@/app/lib/dashboard/database.mjs';
import {bumpReportRevision} from '@/app/lib/dashboard/revision.mjs';

export async function setDashboardHoliday(date,enabled) {
  if (!await getDashboardUser()) return {error:'Volvé a iniciar sesión.'};
  if (typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||typeof enabled!=='boolean') return {error:'Fecha inválida.'};
  let connection;
  try {
    connection=await getDashboardDatabasePool().getConnection();
    await connection.beginTransaction();
    if(enabled) await connection.execute("INSERT INTO dashboard_sync_state (state_key,state_value,updated_at_utc) VALUES (?, 'true',UTC_TIMESTAMP(3)) AS incoming ON DUPLICATE KEY UPDATE state_value=incoming.state_value,updated_at_utc=incoming.updated_at_utc",['holiday:'+date]);
    else await connection.execute('DELETE FROM dashboard_sync_state WHERE state_key=?',['holiday:'+date]);
    await bumpReportRevision(connection);
    await connection.commit();
    return {saved:true};
  } catch {await connection?.rollback();return {error:'No se pudo guardar el feriado.'};}
  finally {connection?.release();}
}

export async function saveRoomTarget(target) {
  if (!await getDashboardUser()) return {error:'Volvé a iniciar sesión.'};
  if (!Number.isInteger(target) || target < 1 || target > 100000)
    return {error:'Ingresá un número entero entre 1 y 100.000.'};
  let connection;
  try {
    connection = await getDashboardDatabasePool().getConnection();
    await connection.beginTransaction();
    await connection.execute('UPDATE dashboard_settings SET monthly_room_target=?,updated_at_utc=UTC_TIMESTAMP(3) WHERE id=1',[target]);
    await bumpReportRevision(connection);
    await connection.commit();
    return {saved:true};
  } catch {
    await connection?.rollback();
    return {error:'No se pudo guardar el objetivo. Intentá nuevamente.'};
  } finally {connection?.release();}
}

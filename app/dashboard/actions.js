'use server';
import {getDashboardUser} from '@/app/lib/dashboardSession';
import {getDashboardDatabasePool} from '@/app/lib/dashboard/database.mjs';
import {bumpReportRevision} from '@/app/lib/dashboard/revision.mjs';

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

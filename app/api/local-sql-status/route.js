import { getAdminDb } from '@/app/lib/firebaseAdmin';
import { getDashboardDatabasePool } from '@/app/lib/dashboard/database.mjs';

export const runtime = 'nodejs';
export async function GET() {
  if (process.env.LOCAL_SQL_MODE !== 'true' || process.env.MYSQL_HOST !== '127.0.0.1' || process.env.MYSQL_DATABASE !== 'gamehouse_local_sql') return Response.json({ error: 'Not found' }, { status: 404 });
  try {
    const db = getAdminDb();
    if (db.kind !== 'mysql') throw Error('SQL_NOT_SELECTED');
    await db.collection('gift-cards').limit(1).get();
    const [[state]] = await getDashboardDatabasePool().query('SELECT authority_ready FROM app_data_state WHERE id=1');
    return Response.json({ backend: 'mysql', database: 'gamehouse_local_sql', ready: !!state?.authority_ready,
      firestoreProductionBlocked: process.env.FIRESTORE_EMULATOR_HOST === '127.0.0.1:1', realPaymentsAndMessagesDisabled: !process.env.MP_ACCESS_TOKEN && !process.env.WHATSAPP_ACCESS_TOKEN,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return Response.json({ error: 'La base SQL local no esta disponible.' }, { status: 503 }); }
}

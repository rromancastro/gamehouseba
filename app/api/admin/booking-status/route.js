import { hasAdminPermission } from '@/app/lib/adminPermissions.mjs';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '@/app/lib/firebaseAdmin';
import { validateBookingStatusUpdate } from '@/app/lib/bookingAdminStatus.mjs';
import { setBookingDocument } from '@/app/lib/bookingChangeJournal.mjs';
import { adminDataStream } from '@/app/lib/adminDataStream.mjs';

export const runtime = 'nodejs';
const respond = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(req) {
  const header = req.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ') || !header.slice(7).trim()) return respond({ error: 'No autorizado.' }, 401);
  try { const identity = await getAdminAuth().verifyIdToken(header.slice(7), true);
    if (!hasAdminPermission(identity.email, 'reservas')) return respond({ error: 'No autorizado.' }, 403); }
  catch { return respond({ error: 'Sesión inválida.' }, 401); }
  const url = new URL(req.url), start = url.searchParams.get('startTime'), end = url.searchParams.get('endTime');
  if (!start || !end || !Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end)) || Date.parse(end) <= Date.parse(start) || Date.parse(end) - Date.parse(start) > 32 * 86400000) return respond({ error: 'Rango de fechas inválido.' }, 400);
  try {
    const query = getAdminDb().collection('reservas-admin-status').where('startTime', '>=', start).where('startTime', '<', end);
    const items = snapshot => snapshot.docs.map(doc => ({ id: doc.id, estado: doc.data().estado || 'pendiente' }));
    return url.searchParams.get('stream') === 'true' ? adminDataStream(req, query, items, JSON.stringify(['booking-status', start, end])) : respond({ items: items(await query.get()) });
  } catch { return respond({ error: 'No se pudieron cargar los estados de las reservas.' }, 503); }
}

export async function PUT(req) {
  const header = req.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ') || !header.slice(7).trim()) return respond({ error: 'No autorizado.' }, 401);
  try {
    const identity = await getAdminAuth().verifyIdToken(header.slice(7), true);
    if (!hasAdminPermission(identity.email, 'reservas')) return respond({ error: 'No autorizado.' }, 403);
  } catch { return respond({ error: 'Sesión inválida.' }, 401); }

  let update;
  try { update = validateBookingStatusUpdate(await req.json()); }
  catch { return respond({ error: 'Los datos del estado de la reserva no son válidos.' }, 400); }
  const { id, ...fields } = update;
  try {
    const db = getAdminDb();
    await setBookingDocument(db, db.collection('reservas-admin-status').doc(id), {
      ...fields, updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true }, 'admin-booking-status');
    return respond(update);
  } catch (error) {
    console.error('No se pudo guardar el estado de la reserva.', error?.code || 'WRITE_FAILED');
    return respond({ error: 'No se pudo guardar el estado de la reserva. Intentá nuevamente.' }, 503);
  }
}

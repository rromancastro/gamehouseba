import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '@/app/lib/firebaseAdmin';
import { validateBookingStatusUpdate } from '@/app/lib/bookingAdminStatus.mjs';
import { setBookingDocument } from '@/app/lib/bookingChangeJournal.mjs';

export const runtime = 'nodejs';
const respond = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function PUT(req) {
  const header = req.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ') || !header.slice(7).trim()) return respond({ error: 'No autorizado.' }, 401);
  try {
    // The deployed reservas-admin-status rule permits every authenticated user.
    // Keep that policy here; price, popup and WhatsApp roles differ.
    await getAdminAuth().verifyIdToken(header.slice(7), true);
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

import {revalidateTag} from 'next/cache';
import {getAdminAuth} from '@/app/lib/firebaseAdmin';
import {canManageVenueHours, validateVenueHours} from '@/app/lib/venueHoursModel.mjs';
import {isSiteContentWritePaused} from '@/app/lib/siteContentModel.mjs';
import {readSiteVenueHours, saveSiteVenueHours} from '@/app/lib/venueHoursServer';
import {VENUE_HOURS_TAG} from '@/app/lib/publicVenueHours';

const respond = (body, status = 200) => Response.json(body, {status, headers: {'Cache-Control': 'private, no-store'}});
async function authorize(req) {
  const header = req.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) return respond({error: 'No autorizado.'}, 401);
  try {
    const user = await getAdminAuth().verifyIdToken(header.slice(7), true);
    return canManageVenueHours(user) ? user : respond({error: 'No tenés permisos para editar horarios.'}, 403);
  } catch { return respond({error: 'Sesión inválida.'}, 401); }
}
export async function GET(req) {
  const auth = await authorize(req);
  if (auth instanceof Response) return auth;
  try { return respond({hours: await readSiteVenueHours()}); }
  catch { return respond({error: 'No se pudieron cargar los horarios.'}, 503); }
}
export async function PUT(req) {
  const auth = await authorize(req);
  if (auth instanceof Response) return auth;
  if (isSiteContentWritePaused()) return respond({error: 'Estamos actualizando la configuración. Intentá nuevamente en un momento.'}, 503);
  let hours;
  try { hours = validateVenueHours(await req.json()); }
  catch { return respond({error: 'Completá los cuatro días de cada sede con horarios válidos. El último turno debe ser posterior al primero.'}, 400); }
  try {
    await saveSiteVenueHours(hours);
    revalidateTag(VENUE_HOURS_TAG, {expire: 0});
    return respond({hours});
  } catch { return respond({error: 'No se pudieron guardar los horarios.'}, 503); }
}

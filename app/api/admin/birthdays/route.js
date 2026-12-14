import {revalidateTag} from 'next/cache';
import {getAdminAuth} from '@/app/lib/firebaseAdmin';
import {hasAdminPermission} from '@/app/lib/adminPermissions.mjs';
import {isSiteContentWritePaused} from '@/app/lib/siteContentModel.mjs';
import {validateBirthdayConfig} from '@/app/lib/birthdayModel.mjs';
import {readBirthdays, birthdayHistory, saveBirthdays, BIRTHDAY_TAG} from '@/app/lib/birthdayServer';

const respond = (body, status = 200) => Response.json(body, {status, headers: {'Cache-Control': 'private, no-store'}});
async function authorize(request) {
  const header = request.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) return respond({error: 'No autorizado.'}, 401);
  try {
    const user = await getAdminAuth().verifyIdToken(header.slice(7), true);
    if (!hasAdminPermission(user.email, 'cumpleanios')) return respond({error: 'No tenés acceso a Cumpleaños.'}, 403);
    return user;
  } catch { return respond({error: 'Sesión inválida.'}, 401); }
}
export async function GET(request) {
  const user = await authorize(request);
  if (user instanceof Response) return user;
  try {
    const [state, history] = await Promise.all([readBirthdays(), birthdayHistory()]);
    return respond({...state, history});
  } catch { return respond({error: 'No se pudo cargar Cumpleaños.'}, 503); }
}
export async function PUT(request) {
  const user = await authorize(request);
  if (user instanceof Response) return user;
  if (isSiteContentWritePaused()) return respond({error: 'La configuración está en mantenimiento. Intentá más tarde.'}, 503);
  let config, version;
  try {
    const body = await request.json();
    config = validateBirthdayConfig(body.config);
    version = body.version;
    if (!Number.isSafeInteger(version) || version < 0) throw Error();
  } catch { return respond({error: 'Revisá los precios, el puntaje (0 a 5), la cantidad de opiniones, las fechas y los enlaces de Google Maps (máximo 12 reseñas).'}, 400); }
  try {
    const state = await saveBirthdays(config, version, {uid: user.uid, email: user.email});
    revalidateTag(BIRTHDAY_TAG, {expire: 0});
    return respond({...state, history: await birthdayHistory()});
  } catch (error) {
    if (error.code === 'BIRTHDAY_CONFLICT') return respond({error: error.message}, 409);
    return respond({error: 'No se pudo guardar. Tus cambios siguen en el formulario.'}, 503);
  }
}

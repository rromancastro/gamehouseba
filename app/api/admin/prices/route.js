import { revalidateTag } from 'next/cache';
import { getAdminAuth } from '@/app/lib/firebaseAdmin';
import { canManagePrices, validatePriceUpdate, isSiteContentWritePaused } from '@/app/lib/siteContentModel.mjs';
import { getSiteContentContext, readSitePrices, updateSitePrice } from '@/app/lib/siteContentServer';
import { PUBLIC_PRICES_TAG } from '@/app/lib/publicPrices';

const respond = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
async function authorize(req, write = false) {
  const header = req.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) return respond({ error: 'No autorizado.' }, 401);
  try {
    const token = await getAdminAuth().verifyIdToken(header.slice(7), true);
    if (write && !canManagePrices(token.email)) return respond({ error: 'No tenés permisos para editar precios.' }, 403);
    return token;
  } catch { return respond({ error: 'Sesión inválida.' }, 401); }
}
export async function GET(req) {
  const auth = await authorize(req);
  if (auth instanceof Response) return auth;
  try {
    const { backend } = await getSiteContentContext();
    return respond({ items: await readSitePrices(backend) });
  } catch (error) {
    console.error('No se pudieron leer los precios administrativos.', error?.code || 'READ_FAILED');
    return respond({ error: 'No se pudieron cargar los precios.' }, 503);
  }
}
export async function PUT(req) {
  const auth = await authorize(req, true);
  if (auth instanceof Response) return auth;
  if (isSiteContentWritePaused()) return respond({ error: 'Estamos actualizando la configuración. Intentá nuevamente en un momento.' }, 503);
  let price;
  try { price = validatePriceUpdate(await req.json()); }
  catch { return respond({ error: 'Indicá un precio válido, mayor a cero y con hasta dos decimales.' }, 400); }
  try {
    await updateSitePrice(price.id, price.precio);
    revalidateTag(PUBLIC_PRICES_TAG, { expire: 0 });
    return respond(price);
  } catch (error) {
    if (error?.code === 'PRICE_NOT_FOUND') return respond({ error: 'El precio ya no existe.' }, 404);
    console.error('No se pudo guardar el precio.', error?.code || 'WRITE_FAILED');
    return respond({ error: 'No se pudo guardar el precio.' }, 503);
  }
}

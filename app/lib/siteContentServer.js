import 'server-only';
import { getAdminDb } from '@/app/lib/firebaseAdmin';
import { FieldValue } from 'firebase-admin/firestore';
import { getDashboardDatabasePool } from './dashboard/database.mjs';
import { getSiteContentBackend, SiteContentError } from './siteContentModel.mjs';
import { getSqlSiteRevision, listSqlPrices, readSqlCashDiscount, readSqlPopup, updateSqlPrice, writeSqlPopup } from './siteContentRepository.mjs';

export async function getSiteContentContext() {
  const backend = getSiteContentBackend();
  const revision = backend === 'mysql' ? await getSqlSiteRevision(getDashboardDatabasePool()) : 'legacy';
  return { backend, revision };
}
export async function readSitePrices(backend = getSiteContentBackend()) {
  if (backend === 'mysql') return listSqlPrices(getDashboardDatabasePool());
  const snapshot = await getAdminDb().collection('precios').get();
  return snapshot.docs.map(document => ({ id: document.id, cantidad: document.data().cantidad ?? '', precio: document.data().precio ?? '' }));
}
export async function readSiteCashDiscount(backend = getSiteContentBackend()) {
  if (backend === 'mysql') return readSqlCashDiscount(getDashboardDatabasePool());
  const snapshot = await getAdminDb().collection('codigos_descuentos').where('codigo', '==', 'SOLO_EFECTIVO').limit(1).get();
  const data = snapshot.docs[0]?.data();
  const perPerson = data?.descuento_por_jugador;
  return data?.codigo === 'SOLO_EFECTIVO' && typeof perPerson === 'number' && Number.isFinite(perPerson) && perPerson > 0
    ? { code: 'SOLO_EFECTIVO', perPerson } : null;
}
export async function readSitePopup(backend = getSiteContentBackend()) {
  if (backend === 'mysql') return readSqlPopup(getDashboardDatabasePool());
  const snapshot = await getAdminDb().collection('site-settings').doc('editable-popup').get();
  return snapshot.exists ? snapshot.data() : null;
}
export async function updateSitePrice(id, precio) {
  if (getSiteContentBackend() === 'mysql') return updateSqlPrice(getDashboardDatabasePool(), id, precio);
  try {
    await getAdminDb().collection('precios').doc(id).update({ precio, updatedAt: FieldValue.serverTimestamp() });
  } catch (error) {
    if (error.code === 5 || error.code === 'not-found') throw new SiteContentError('PRICE_NOT_FOUND');
    throw error;
  }
}
export async function saveSitePopup(config) {
  if (getSiteContentBackend() === 'mysql') return writeSqlPopup(getDashboardDatabasePool(), config);
  await getAdminDb().collection('site-settings').doc('editable-popup').set(config);
}

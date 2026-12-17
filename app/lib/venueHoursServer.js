import 'server-only';
import {getAdminDb} from '@/app/lib/firebaseAdmin';
import {FieldValue} from 'firebase-admin/firestore';
import {getDashboardDatabasePool} from './dashboard/database.mjs';
import {getSiteContentBackend} from './siteContentModel.mjs';
import {readSqlVenueHours, writeSqlVenueHours} from './siteContentRepository.mjs';
import {DEFAULT_VENUE_HOURS, validateVenueHours} from './venueHoursModel.mjs';

export async function readSiteVenueHours(backend = getSiteContentBackend()) {
  let config;
  if (backend === 'mysql') config = await readSqlVenueHours(getDashboardDatabasePool());
  else {
    const snapshot = await getAdminDb().collection('site-settings').doc('venue-hours').get();
    config = snapshot.exists ? snapshot.data() : null;
  }
  return validateVenueHours(config ? config.hours : DEFAULT_VENUE_HOURS);
}
export async function saveSiteVenueHours(hours) {
  const config = {hours: validateVenueHours(hours)};
  if (getSiteContentBackend() === 'mysql') return writeSqlVenueHours(getDashboardDatabasePool(), config);
  await getAdminDb().collection('site-settings').doc('venue-hours').set({...config, updatedAt: FieldValue.serverTimestamp()});
}

import 'server-only';
import {unstable_cache} from 'next/cache';
import {cache} from 'react';
import {getSiteContentContext} from './siteContentServer';
import {readSiteVenueHours} from './venueHoursServer';
import {DEFAULT_VENUE_HOURS} from './venueHoursModel.mjs';

export const VENUE_HOURS_TAG = 'venue-hours';
const cachedHours = unstable_cache((backend, _revision) => readSiteVenueHours(backend), ['venue-hours-v1'], {
  revalidate: 43200, tags: [VENUE_HOURS_TAG],
});
export async function getCachedVenueHours() {
  const {backend, revision} = await getSiteContentContext();
  return cachedHours(backend, revision);
}
export const getVenueHoursForRender = cache(async () => {
  let timer;
  try {
    return await Promise.race([
      getCachedVenueHours().catch(() => DEFAULT_VENUE_HOURS),
      new Promise(resolve => { timer = setTimeout(() => resolve(DEFAULT_VENUE_HOURS), 2500); }),
    ]);
  } finally { clearTimeout(timer); }
});

import {hasAdminPermission} from './adminPermissions.mjs';

export const VENUE_KEYS = ['recoleta', 'palermo'];
export const HOURS_DAY_KEYS = ['monday-thursday', 'friday', 'saturday', 'sunday'];
export const DEFAULT_VENUE_HOURS = {
  recoleta: [['16:15', '22:30'], ['15:00', '23:45'], ['10:00', '23:45'], ['11:00', '22:30']],
  palermo: [['16:00', '22:00'], ['14:30', '23:30'], ['10:00', '23:30'], ['10:00', '22:00']],
};

export const canManageVenueHours = identity => typeof identity?.uid === 'string' && identity.uid.length > 0 && hasAdminPermission(identity.email, 'horarios');

export function validateVenueHours(value) {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== VENUE_KEYS.length ||
      VENUE_KEYS.some(venue => !Object.hasOwn(value, venue))) throw Error('INVALID_VENUE_HOURS');
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  return Object.fromEntries(VENUE_KEYS.map(venue => {
    const rows = value[venue];
    if (!Array.isArray(rows) || rows.length !== HOURS_DAY_KEYS.length || rows.some(row =>
      !Array.isArray(row) || row.length !== 2 || row.some(item => typeof item !== 'string' || !time.test(item)) || row[0] >= row[1]
    )) throw Error('INVALID_VENUE_HOURS');
    return [venue, rows.map(row => [...row])];
  }));
}

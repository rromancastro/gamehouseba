import { hasAdminPermission } from './adminPermissions.mjs';
export const getSiteContentBackend = () => process.env.SITE_CONTENT_MYSQL_ENABLED === 'true' ? 'mysql' : 'firestore';
export const isSiteContentWritePaused = () => process.env.SITE_CONTENT_WRITES_PAUSED === 'true';

// Menu and API share the same explicit price permissions.
export const canManagePrices = identity => typeof identity?.uid === 'string' && identity.uid.length > 0 && hasAdminPermission(identity.email, 'precios');

export class SiteContentError extends Error {
  constructor(code) { super(code); this.code = code; }
}
export const validContentId = id => typeof id === 'string' && id.length > 0 &&
  Buffer.byteLength(id, 'utf8') <= 1500 && !id.includes('/') && id !== '.' && id !== '..';

export function moneyDecimal(value, { allowZero = false } = {}) {
  if (!(typeof value === 'number' || typeof value === 'string')) throw new SiteContentError('INVALID_AMOUNT');
  const text = String(value);
  if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(text)) throw new SiteContentError('INVALID_AMOUNT');
  const [whole, fraction = ''] = text.split('.');
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if ((!allowZero && cents === 0n) || cents > 999999999999999n) throw new SiteContentError('INVALID_AMOUNT');
  return `${BigInt(whole)}.${fraction.padEnd(2, '0')}`;
}
export const moneyNumber = (value, options) => Number(moneyDecimal(value, options));

export function validatePriceUpdate(value) {
  if (!value || !validContentId(value.id) || Object.keys(value).some(key => !['id', 'precio'].includes(key))) {
    throw new SiteContentError('INVALID_PRICE');
  }
  return { id: value.id, precio: moneyNumber(value.precio) };
}

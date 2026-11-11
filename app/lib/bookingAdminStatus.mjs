const invalid = () => { throw new Error('INVALID_BOOKING_STATUS'); };
const shortText = (value, limit) => typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= limit;

// Match the fields written by the existing dashboard. Preserve their values and
// types: Firestore listeners and date-range queries still read these documents.
export function validateBookingStatusUpdate(value) {
  if (!value || Array.isArray(value) || typeof value !== 'object' ||
      Object.keys(value).some(key => !['id', 'estado', 'bookingNumber', 'productId', 'startTime'].includes(key))) invalid();
  const { id, estado, bookingNumber, productId, startTime } = value;
  if (!shortText(id, 1500) || !id || id.includes('/') || id === '.' || id === '..' || /^__.*__$/.test(id)) invalid();
  if (!['pendiente', 'confirmado', 'cancelado'].includes(estado)) invalid();
  for (const field of [bookingNumber, productId]) {
    if (!shortText(field, 1500) && !(typeof field === 'number' && Number.isFinite(field))) invalid();
  }
  if (!shortText(startTime, 120) || startTime !== '' && !Number.isFinite(Date.parse(startTime))) invalid();
  return { id, estado, bookingNumber, productId, startTime };
}

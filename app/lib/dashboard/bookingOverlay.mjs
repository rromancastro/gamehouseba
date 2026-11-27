// Merge an entire cached search before re-paginating: a reschedule may move a
// booking between pages, products or dates. Never overlay pages individually.
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const owns = (value, field) => isRecord(value) && Object.hasOwn(value, field);

function customerIdentityChanged(previous, booking) {
  const previousIds = [previous?.customerId, previous?.customer?.id]
    .filter(value => value !== undefined && value !== null).map(String);
  const incomingIds = [];
  if (owns(booking, 'customerId')) incomingIds.push(booking.customerId);
  if (owns(booking.customer, 'id')) incomingIds.push(booking.customer.id);
  return incomingIds.some(value => !previousIds.length || previousIds.some(id => id !== String(value)));
}

export function mergeBookeoBooking(previous, booking) {
  const merged = { ...previous, ...booking };
  if (isRecord(previous?.participants) && isRecord(booking.participants)) {
    merged.participants = { ...previous.participants, ...booking.participants };
  }
  const identityChanged = customerIdentityChanged(previous, booking);
  if (identityChanged || (owns(booking, 'customer') && booking.customer === null)) {
    // Customer reassignment/removal must not inherit the old contact through any of
    // the legacy fallbacks used by the admin panel.
    for (const field of ['customer', 'customerDetails', 'customerName', 'customerEmail', 'email',
      'customerPhone', 'phone', 'phoneNumber', 'mobilePhone', 'phoneNumbers']) {
      if (!owns(booking, field)) delete merged[field];
    }
    if (identityChanged && !owns(booking, 'customerId')) delete merged.customerId;
    if (isRecord(merged.participants) && !owns(booking.participants, 'customer')) {
      merged.participants = { ...merged.participants };
      delete merged.participants.customer;
    }
  } else if (isRecord(previous?.customer) && isRecord(booking.customer)) {
    // Webhooks/SQL rows can contain only changed customer fields. Keep the
    // expanded phone numbers, while honoring explicit null/empty replacements.
    merged.customer = { ...previous.customer, ...booking.customer };
  }
  return merged;
}

export function mergeBookingChanges(bookings, changes, query) {
  const from=Date.parse(query.startTime),to=Date.parse(query.endTime);
  if(!Number.isFinite(from)||!Number.isFinite(to)||from>to)throw Error('INVALID_BOOKING_OVERLAY_RANGE');
  const byId=new Map(bookings.map(b=>[String(b.bookingNumber),b]));
  for(const row of changes) {
    const booking=typeof row.raw_payload==='string'?JSON.parse(row.raw_payload):row.raw_payload;
    if(!booking?.bookingNumber)throw Error('INCOMPLETE_BOOKING_OVERLAY');
    const id=String(booking.bookingNumber);
    const merged=mergeBookeoBooking(byId.get(id),booking);
    const time=Date.parse(merged.startTime);
    if(!Number.isFinite(time))throw Error('INCOMPLETE_BOOKING_OVERLAY');
    if(time<from||time>to||(query.productId&&merged.productId!==query.productId)||(query.includeCanceled!=='true'&&merged.canceled))byId.delete(id);
    else byId.set(id,merged);
  }
  return [...byId.values()].sort((a,b)=>Date.parse(a.startTime)-Date.parse(b.startTime)||String(a.bookingNumber).localeCompare(String(b.bookingNumber)));
}

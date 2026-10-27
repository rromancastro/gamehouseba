// Merge an entire cached search before re-paginating: a reschedule may move a
// booking between pages, products or dates. Never overlay pages individually.
export function mergeBookingChanges(bookings, changes, query) {
  const from=Date.parse(query.startTime),to=Date.parse(query.endTime);
  if(!Number.isFinite(from)||!Number.isFinite(to)||from>to)throw Error('INVALID_BOOKING_OVERLAY_RANGE');
  const byId=new Map(bookings.map(b=>[String(b.bookingNumber),b]));
  for(const row of changes) {
    const booking=typeof row.raw_payload==='string'?JSON.parse(row.raw_payload):row.raw_payload;
    if(!booking?.bookingNumber)throw Error('INCOMPLETE_BOOKING_OVERLAY');
    const id=String(booking.bookingNumber);
    const merged={...byId.get(id),...booking};
    const time=Date.parse(merged.startTime);
    if(!Number.isFinite(time))throw Error('INCOMPLETE_BOOKING_OVERLAY');
    if(time<from||time>to||(query.productId&&merged.productId!==query.productId)||(query.includeCanceled!=='true'&&merged.canceled))byId.delete(id);
    else byId.set(id,merged);
  }
  return [...byId.values()].sort((a,b)=>Date.parse(a.startTime)-Date.parse(b.startTime)||String(a.bookingNumber).localeCompare(String(b.bookingNumber)));
}

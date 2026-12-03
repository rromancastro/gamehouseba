const cellKey = slot => {
  const time=Date.parse(slot?.startTime);
  return `${slot?.productId}-${Number.isFinite(time)?time:slot?.startTime}`;
};

// Public endpoints already return the whole booking window for every room.
// Keep that snapshot intact when a room/site filter is added or removed.
export async function loadPublicBookingAvailability(fetchPages, signal) {
  const [slots, occupied] = await Promise.all([
    fetchPages(new URLSearchParams({ action: 'publicSlots' }), signal),
    fetchPages(new URLSearchParams({ action: 'publicOccupiedSlots' }), signal),
  ]);
  return mergeSlotsWithOccupiedSlots(slots, occupied);
}

// Bookings received via webhook take precedence over a five-minute availability
// cache. A cancellation alone cannot prove a slot is free (it may be blocked).
export function mergeSlotsWithOccupiedSlots(slots=[],occupiedSlots=[]) {
  const cells=new Map();
  for(const slot of slots) {
    if(slot?.productId&&slot?.startTime)cells.set(cellKey(slot),slot);
  }
  for(const slot of occupiedSlots) {
    if(!slot?.productId||!slot?.startTime)continue;
    const key=cellKey(slot),existing=cells.get(key);
    cells.set(key,existing?{...existing,numSeatsAvailable:0}:{...slot,numSeatsAvailable:0,slotId:`occupied-${key}`});
  }
  return [...cells.values()];
}

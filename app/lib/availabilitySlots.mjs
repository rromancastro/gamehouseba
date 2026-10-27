const cellKey = slot => {
  const time=Date.parse(slot?.startTime);
  return `${slot?.productId}-${Number.isFinite(time)?time:slot?.startTime}`;
};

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

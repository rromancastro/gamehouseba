import {getDashboardDatabasePool} from './database.mjs';
import {drainSyncOutbox,syncEnabled} from './syncOutbox.mjs';
import {mergeBookingChanges} from './bookingOverlay.mjs';

export async function overlayBookingSearch(result,query) {
  if(!result.ok||!syncEnabled())return result;
  // Consume already received changes only. This operation never calls Bookeo.
  const drain=async()=>{
    try{return await drainSyncOutbox({limit:100});}
    catch{throw Error('BOOKING_SYNC_PENDING');}
  };
  let queue=await drain();
  for(let attempt=0;queue.busy&&attempt<20;attempt++) {
    await new Promise(resolve=>setTimeout(resolve,100));
    queue=await drain();
  }
  if(queue.failed||queue.pending||queue.busy)throw Error('BOOKING_SYNC_PENDING');
  const observed=result.requestedAt||result.observedAt;
  if(!Number.isFinite(observed))throw Error('BOOKING_CACHE_TIMESTAMP_MISSING');
  const since=new Date(observed).toISOString().slice(0,23).replace('T',' ');
  let changes;
  try {
    const pool=getDashboardDatabasePool();
    [changes]=await pool.execute('SELECT raw_payload FROM dashboard_bookings WHERE synced_at_utc >= ?',[since]);
  } catch {throw Error('BOOKING_LIVE_DATA_UNAVAILABLE');}
  const payload=result.payload;
  const items=Array.isArray(payload)?payload:Array.isArray(payload.data)?payload.data:payload.items||[];
  const merged=mergeBookingChanges(items,changes,query);
  return {...result,payload:Array.isArray(payload)?merged:{...payload,...(Array.isArray(payload.data)?{data:merged}:{items:merged}),info:{...payload.info,totalItems:merged.length,totalPages:1,currentPage:1}}};
}

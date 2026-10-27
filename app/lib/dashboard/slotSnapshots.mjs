import {createHash} from 'node:crypto';
import {utcDate} from './bookingImport.mjs';
import {bumpReportRevision} from './revision.mjs';
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function makeSlotPageJob(query,payload,capturedAt,{historical=false}={}) {
  // Never guess the date of an old cache entry, or the scope of a token-only page.
  if(!query?.startTime || !query?.endTime || !Number.isFinite(capturedAt) || capturedAt<=0)return null;
  const from=utcDate(query.startTime,true),to=utcDate(query.endTime,true);
  if(from>=to || Date.parse(query.endTime)-Date.parse(query.startTime)>31*86400000)throw Error('INVALID_SLOT_RANGE');
  if(!Array.isArray(payload?.data) || !payload.info)throw Error('INVALID_SLOT_PAGE');
  const info=payload.info;
  const totalPages=Math.max(1,Number(info.totalPages)),page=Number(info.currentPage||query.pageNumber||1);
  const totalItems=info.totalItems == null ? null : Number(info.totalItems);
  if(!Number.isInteger(totalPages)||totalPages>50||!Number.isInteger(page)||page<1||page>totalPages||totalItems!=null&&(!Number.isInteger(totalItems)||totalItems<0))throw Error('INVALID_SLOT_PAGINATION');
  if(query.pageNumber && Number(query.pageNumber)!==page)throw Error('MISMATCHED_SLOT_PAGE');
  const token=info.pageNavigationToken||query.pageNavigationToken;
  if(totalPages>1&&!token)throw Error('MISSING_SLOT_TOKEN');
  const scope={from,to,productId:String(query.productId||''),mode:String(query.mode||'frontend')};
  const snapshotId=hash({...scope,historical,generation:totalPages>1?token:capturedAt});
  const slots=payload.data.map(slot=>{
    if(!slot.productId || !slot.eventId)throw Error('INCOMPLETE_SLOT');
    const start=utcDate(slot.startTime,true),end=utcDate(slot.endTime,true);
    if(start<from||start>to||end<=start||scope.productId&&scope.productId!==String(slot.productId))throw Error('SLOT_OUTSIDE_RANGE');
    const seats=slot.numSeatsAvailable == null ? null : Number(slot.numSeatsAvailable);
    if(seats!=null&&(!Number.isInteger(seats)||seats<0))throw Error('INVALID_SLOT_SEATS');
    return {product_id:String(slot.productId),event_id:String(slot.eventId),start_time_utc:start,end_time_utc:end,seats,status:String(slot.status||slot.availabilityStatus||slot.state||'').toLowerCase()};
  });
  const dataHash=hash(slots);
  return {kind:'slots',revisionMs:capturedAt,capturedMs:capturedAt,key:hash([snapshotId,page,dataHash]),attempts:0,nextAttemptAt:0,
    slotPage:{...scope,historical,snapshotId,totalPages,totalItems,page,slots,dataHash}};
}

export async function saveSlotPage(connection,job) {
  const p=job.slotPage;
  await connection.beginTransaction();
  try {
    await connection.execute("INSERT INTO dashboard_slot_snapshots (snapshot_id,range_start_utc,range_end_utc,product_id,source_mode,captured_ms,total_pages,total_items,status,updated_at_utc) VALUES (?,?,?,?,?,?,?,?,'partial',UTC_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE snapshot_id=dashboard_slot_snapshots.snapshot_id",[p.snapshotId,p.from,p.to,p.productId,p.mode,job.capturedMs,p.totalPages,p.totalItems]);
    const [[snapshot]]=await connection.execute('SELECT status,total_pages,total_items FROM dashboard_slot_snapshots WHERE snapshot_id=? FOR UPDATE',[p.snapshotId]);
    if(Number(snapshot.total_pages)!==p.totalPages || (snapshot.total_items==null?null:Number(snapshot.total_items))!==p.totalItems)throw Error('SLOT_GENERATION_CHANGED');
    if(snapshot.status==='completed'){await connection.rollback();return 'stale';}
    const [[previous]]=await connection.execute('SELECT payload_sha256 FROM dashboard_slot_pages WHERE snapshot_id=? AND page_number=?',[p.snapshotId,p.page]);
    if(previous && previous.payload_sha256!==p.dataHash)throw Error('SLOT_PAGE_CHANGED');
    await connection.execute('INSERT INTO dashboard_slot_pages (snapshot_id,page_number,payload_sha256,data_json) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE snapshot_id=dashboard_slot_pages.snapshot_id',[p.snapshotId,p.page,p.dataHash,JSON.stringify(p.slots)]);
    const [pages]=await connection.execute('SELECT page_number,data_json FROM dashboard_slot_pages WHERE snapshot_id=? ORDER BY page_number',[p.snapshotId]);
    const complete=pages.length===p.totalPages && pages.every((page,i)=>Number(page.page_number)===i+1);
    if(complete){
      const slots=pages.flatMap(page=>typeof page.data_json==='string'?JSON.parse(page.data_json):page.data_json);
      if(p.totalItems!=null&&slots.length!==p.totalItems)throw Error('SLOT_COUNT_MISMATCH');
      if(new Set(slots.map(slot=>slot.product_id+':'+slot.event_id)).size!==slots.length)throw Error('DUPLICATE_SLOT_EVENT');
      await connection.execute("UPDATE dashboard_slot_snapshots SET status='completed',captured_ms=LEAST(captured_ms,?),updated_at_utc=UTC_TIMESTAMP(3) WHERE snapshot_id=?",[job.capturedMs,p.snapshotId]);
      if(p.historical)await connection.execute("INSERT INTO dashboard_slot_historical_imports (snapshot_id,imported_at_utc,basis) VALUES (?,UTC_TIMESTAMP(3),'backend retrospective calendar; unavailable without active booking excluded') ON DUPLICATE KEY UPDATE snapshot_id=dashboard_slot_historical_imports.snapshot_id",[p.snapshotId]);
      await bumpReportRevision(connection);
    } else {
      await connection.execute('UPDATE dashboard_slot_snapshots SET captured_ms=LEAST(captured_ms,?),updated_at_utc=UTC_TIMESTAMP(3) WHERE snapshot_id=?',[job.capturedMs,p.snapshotId]);
    }
    await connection.commit();return complete?'applied':'partial';
  } catch(error){await connection.rollback();throw error;}
}

export function hydrateSlotSnapshots(pages) {
  const snapshots=new Map();
  for(const page of pages){
    if(!snapshots.has(page.snapshot_id))snapshots.set(page.snapshot_id,{...page,slots:[]});
    const data=typeof page.data_json==='string'?JSON.parse(page.data_json):page.data_json;
    snapshots.get(page.snapshot_id).slots.push(...data);
  }
  return [...snapshots.values()].map(({data_json,page_number,...snapshot})=>snapshot);
}

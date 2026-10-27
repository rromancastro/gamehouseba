import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeSlotPageJob,saveSlotPage,hydrateSlotSnapshots} from '../app/lib/dashboard/slotSnapshots.mjs';
import {calculateOccupancy} from '../app/lib/dashboard/occupancy.mjs';
const query={startTime:'2026-10-26T00:00:00-03:00',endTime:'2026-10-26T23:59:59.999-03:00',mode:'backend'};
const raw=(id='one',start='11:00')=>({productId:'room',eventId:id,startTime:'2026-10-26T'+start+':00-03:00',endTime:'2026-10-26T'+start.slice(0,3)+'55:00-03:00',numSeatsAvailable:4});
const payload=(page,slots,total=2)=>({info:{totalPages:total,currentPage:page,totalItems:total,pageNavigationToken:'generation'},data:slots});
const time=Date.parse('2026-10-26T09:00:00-03:00');

test('slot captures retain original scope/time and distinguish pagination generations',()=>{
 const a=makeSlotPageJob(query,payload(1,[raw()]),time),b=makeSlotPageJob({...query,pageNumber:2,pageNavigationToken:'generation'},payload(2,[raw('two','12:00')]),time+100);
 assert.equal(a.slotPage.snapshotId,b.slotPage.snapshotId);assert.equal(a.slotPage.mode,'backend');
 assert.equal(a.slotPage.slots[0].start_time_utc,'2026-10-26 14:00:00.000');
 assert.equal(makeSlotPageJob({},payload(1,[]),time),null);assert.equal(makeSlotPageJob(query,payload(1,[]),undefined),null);
 assert.throws(()=>makeSlotPageJob(query,{info:{totalPages:2,totalItems:2},data:[]},time),/MISSING_SLOT_TOKEN/);
 assert.throws(()=>makeSlotPageJob(query,payload(1,[{...raw(),startTime:'2026-10-27T11:00:00-03:00'}]),time),/SLOT_OUTSIDE_RANGE/);
});
function database(){
 let header=null,pages=new Map(),revision=0,backup,historical=false;
 return {get header(){return header;},get revision(){return revision;},get pages(){return pages;},get historical(){return historical;},
  beginTransaction:async()=>{backup=structuredClone({header,pages,revision,historical});},commit:async()=>{},rollback:async()=>{({header,pages,revision,historical}=backup);},
  execute:async(sql,args)=>{
   if(sql.startsWith('INSERT INTO dashboard_slot_snapshots'))header ||= {status:'partial',total_pages:args[6],total_items:args[7]};
   if(sql.startsWith('SELECT status'))return [[header]];
   if(sql.startsWith('SELECT payload_sha256'))return [[pages.get(args[1])].filter(Boolean)];
   if(sql.startsWith('INSERT INTO dashboard_slot_pages'))pages.set(args[1],{page_number:args[1],payload_sha256:args[2],data_json:JSON.parse(args[3])});
   if(sql.startsWith('SELECT page_number'))return [[...pages.values()].sort((a,b)=>a.page_number-b.page_number)];
   if(sql.includes("SET status='completed'"))header.status='completed';
   if(sql.startsWith('UPDATE dashboard_report_revision'))revision++;
   if(sql.startsWith('INSERT INTO dashboard_slot_historical_imports'))historical=true;
   return [{}];
  }};
}
test('out-of-order pages publish atomically only once the entire search has arrived',async()=>{
 const db=database(),first=makeSlotPageJob(query,payload(1,[raw()]),time),last=makeSlotPageJob({...query,pageNumber:2},payload(2,[raw('two','12:00')]),time+1);
 assert.equal(await saveSlotPage(db,last),'partial');assert.equal(db.revision,0);
 assert.equal(await saveSlotPage(db,first),'applied');assert.equal(db.header.status,'completed');assert.equal(db.revision,1);
 assert.equal(await saveSlotPage(db,first),'stale');assert.equal(db.revision,1);
 const hydrated=hydrateSlotSnapshots([...db.pages.values()].map(p=>({...p,snapshot_id:'x'})));assert.equal(hydrated[0].slots.length,2);
});
test('incomplete counts roll back rather than publishing a partial denominator',async()=>{
 const db=database(),job=makeSlotPageJob(query,{info:{totalPages:1,totalItems:2},data:[raw()]},time);
 await assert.rejects(saveSlotPage(db,job),/SLOT_COUNT_MISMATCH/);assert.equal(db.header,null);assert.equal(db.revision,0);
});
const slot=(start,seats=4,status='')=>({product_id:'room',start_time_utc:'2026-10-26 '+start+':00.000',seats,status});
const snapshot=slots=>({source_mode:'backend',product_id:'',range_start_utc:'2026-10-26 03:00:00.000',range_end_utc:'2026-10-27 02:59:59.999',captured_ms:time,slots});
const options={productIds:['room'],from:'2026-10-26',to:'2026-10-26',nowUtc:'2026-10-26 20:00:00.000'};
test('occupancy counts unique played turns, not seats or duplicate bookings; full occupied slots remain capacity',()=>{
 const booked={...slot('14:00'),canceled:0,accepted:1,no_show:0};
 const result=calculateOccupancy({...options,snapshots:[snapshot([slot('14:00',0),slot('15:00',8)])],bookings:[booked,{...booked}]});
 assert.equal(result.rate,50);assert.equal(result.openSlots,2);assert.equal(result.playedSlots,1);
 const noShow=calculateOccupancy({...options,snapshots:[snapshot([slot('14:00',0),slot('15:00',8)])],bookings:[{...booked,no_show:1}]});assert.equal(noShow.rate,0);assert.equal(noShow.openSlots,2);
 const closed=calculateOccupancy({...options,snapshots:[snapshot([slot('14:00',0,'blocked'),slot('15:00',8)])],bookings:[booked]});assert.equal(closed.rate,0);assert.equal(closed.openSlots,1);assert.equal(closed.playedSlots,0);
});
test('explicit closures are excluded; ambiguous zero, late captures and coverage gaps remain unknown',()=>{
 const valid=snapshot([slot('14:00',4),slot('15:00',0,'blocked')]);
 assert.equal(calculateOccupancy({...options,snapshots:[valid],bookings:[]}).openSlots,1);
 const blocked=calculateOccupancy({...options,snapshots:[snapshot([slot('14:00',0),slot('15:00',4)])],bookings:[]});assert.equal(blocked.rate,0);assert.equal(blocked.openSlots,1);assert.equal(blocked.blockedSlots,1);
 const ambiguous=calculateOccupancy({...options,snapshots:[snapshot([slot('14:00',null)])],bookings:[]});assert.equal(ambiguous.rate,null);assert.equal(ambiguous.unknownSlots,1);
 assert.equal(calculateOccupancy({...options,snapshots:[{...valid,captured_ms:Date.parse('2026-10-26T16:00:00Z')}],bookings:[]}).rate,null);
 assert.equal(calculateOccupancy({...options,snapshots:[valid],bookings:[],from:'2026-10-25'}).rate,null);
 assert.equal(calculateOccupancy({...options,snapshots:[valid],bookings:[],bookingCovered:()=>false}).rate,null);
 assert.equal(calculateOccupancy({...options,snapshots:[{...valid,source_mode:'frontend'}],bookings:[]}).rate,null);
});

test('retrospective imports are explicitly marked; ordinary late live captures stay ineligible',async()=>{
 const late={...snapshot([slot('14:00',0),slot('15:00',4)]),captured_ms:Date.parse('2026-10-27T10:00:00Z')};
 const booking={...slot('14:00'),canceled:0,accepted:1,no_show:0};
 assert.equal(calculateOccupancy({...options,snapshots:[late],bookings:[booking]}).rate,null);
 const historical=calculateOccupancy({...options,snapshots:[{...late,historical:true}],bookings:[booking]});
 assert.equal(historical.rate,50);assert.equal(historical.historicalDays,1);assert.equal(historical.coveredDays,1);
 const live=makeSlotPageJob(query,{info:{totalPages:1,totalItems:1},data:[raw()]},time);
 const review=makeSlotPageJob(query,{info:{totalPages:1,totalItems:1},data:[raw()]},time,{historical:true});
 assert.notEqual(live.slotPage.snapshotId,review.slotPage.snapshotId);
 const db=database();await saveSlotPage(db,review);assert.equal(db.historical,true);assert.equal(db.revision,1);
});

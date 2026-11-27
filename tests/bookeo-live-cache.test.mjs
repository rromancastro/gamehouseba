import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SourceTextModule,SyntheticModule} from 'node:vm';
import {mergeBookingChanges} from '../app/lib/dashboard/bookingOverlay.mjs';
import {mergeSlotsWithOccupiedSlots} from '../app/lib/availabilitySlots.mjs';
import * as bookingJournal from '../app/lib/bookingChangeJournal.mjs';
import { sharedSnapshot } from '../app/lib/sharedSnapshot.mjs';

async function load(file,mocks) {
  const loadedModule=new SourceTextModule(await readFile(new URL(file,import.meta.url),'utf8'));
  await loadedModule.link(async name=>{
    const values=mocks[name];assert.ok(values,'Missing mock '+name);
    const mod=new SyntheticModule(Object.keys(values),function(){for(const [key,value] of Object.entries(values))this.setExport(key,value);});
    await mod.link(()=>{});await mod.evaluate();return mod;
  });await loadedModule.evaluate();return loadedModule.namespace;
}
const range={startTime:'2026-10-27T00:00:00-03:00',endTime:'2026-10-27T23:59:59-03:00',includeCanceled:'true'};
const booking=(id,extra={})=>({bookingNumber:id,productId:'a',startTime:'2026-10-27T18:00:00-03:00',canceled:false,...extra});
const change=b=>({raw_payload:JSON.stringify(b)});

test('whole-search overlay handles new bookings, cancellation, dates and room changes without duplicate pages',()=>{
 const original=[booking('1'),booking('2'),booking('3'),booking('4')];
 const changes=[change(booking('1',{canceled:true})),change(booking('2',{startTime:'2026-10-28T18:00:00-03:00'})),change(booking('3',{productId:'b'})),change(booking('5',{customer:{emailAddress:'private@example.com'}}))];
 const result=mergeBookingChanges(original,changes,range);
 assert.deepEqual(result.map(b=>b.bookingNumber),['1','3','4','5']);assert.equal(result[0].canceled,true);
 assert.deepEqual(mergeBookingChanges(original,changes,{...range,includeCanceled:'false',productId:'a'}).map(b=>b.bookingNumber),['4','5']);
 assert.equal(original[0].canceled,false);
 assert.throws(()=>mergeBookingChanges(original,[change({bookingNumber:'6'})],range),/INCOMPLETE/);
});

test('webhook invalidations preserve bookings for 30 minutes and availability for five minutes',async()=>{
 const old=process.env.DASHBOARD_SYNC_ENABLED;process.env.DASHBOARD_SYNC_ENABLED='true';
 const now=Date.now();let entry={createdAt:now-1000,expiresAt:now+1799000,result:{requestedAt:now-1500}},meta={bookingsInvalidatedAt:now,slotsInvalidatedAt:now};
 const db={collection:()=>({doc:()=>({get:async()=>({exists:true,data:()=>entry})})}),doc:()=>({get:async()=>({data:()=>meta})})};
 try {
  const cache=await load('../app/lib/bookeoCache.js',{'node:crypto':await import('node:crypto'),'./firebaseAdmin.js':{getAdminDb:()=>db},'./bookingChangeJournal.mjs':bookingJournal,'./sharedSnapshot.mjs':{sharedSnapshot}});
  assert.ok(await cache.readBookeoCache('/bookings',range,'bookings'));
  entry={...entry,expiresAt:now+299000};assert.ok(await cache.readBookeoCache('/availability/slots',range,'slots'));
  entry={...entry,expiresAt:now-1};assert.equal(await cache.readBookeoCache('/bookings',range,'bookings'),null);
  assert.equal(await cache.readBookeoCache('/availability/slots',range,'slots'),null);
  entry={...entry,expiresAt:now+1000,result:{}};assert.equal(await cache.readBookeoCache('/bookings',range,'bookings'),null);
 } finally {if(old===undefined)delete process.env.DASHBOARD_SYNC_ENABLED;else process.env.DASHBOARD_SYNC_ENABLED=old;}
});

test('live occupied slots override cached free slots; cancellations never reopen manual blocks by inference',()=>{
 const slot={productId:'a',startTime:'2026-10-27T18:00:00-03:00',eventId:'event',numSeatsAvailable:4};
 const blocked={...slot,productId:'b',numSeatsAvailable:0};
 const merged=mergeSlotsWithOccupiedSlots([slot,blocked],[{productId:'a',startTime:'2026-10-27T21:00:00Z'}]);
 assert.equal(merged.length,2);assert.equal(merged[0].numSeatsAvailable,0);assert.equal(merged[0].eventId,'event');
 assert.equal(slot.numSeatsAvailable,4);
 assert.equal(mergeSlotsWithOccupiedSlots([blocked],[])[0].numSeatsAvailable,0);
 assert.equal(mergeSlotsWithOccupiedSlots([],[slot])[0].numSeatsAvailable,0);
});

test('SQL overlay consumes durable changes without API calls, and refuses unavailable or incomplete sync',async()=>{
 let queue={processed:0,pending:0},fail=false,queries=0;
 const loadedModule=await load('../app/lib/dashboard/liveBookingSearch.mjs',{
  './database.mjs':{getDashboardDatabasePool:()=>({execute:async(sql,args)=>{queries++;assert.match(sql,/synced_at_utc >=/);assert.ok(args[0]);if(fail)throw Error('MYSQL_DOWN');return [[change(booking('2'))]];}})},
  './syncOutbox.mjs':{syncEnabled:()=>true,drainSyncOutbox:async()=>queue},
  './bookingOverlay.mjs':{mergeBookingChanges},
 });
 const result={ok:true,requestedAt:Date.now(),payload:{data:[booking('1')],info:{totalPages:1}}};
 assert.equal((await loadedModule.overlayBookingSearch(result,range)).payload.data.length,2);
 queue={pending:1};await assert.rejects(loadedModule.overlayBookingSearch(result,range),/PENDING/);assert.equal(queries,1);
 queue={pending:0};fail=true;await assert.rejects(loadedModule.overlayBookingSearch(result,range),/BOOKING_LIVE_DATA_UNAVAILABLE/);
});

test('admin re-reads after webhooks reuse all cached pages and overlay SQL changes, public output stays private',async()=>{
 const oldFetch=globalThis.fetch,oldKey=process.env.BOOKEO_API_KEY,oldSecret=process.env.BOOKEO_SECRET_KEY;
 process.env.BOOKEO_API_KEY='test';process.env.BOOKEO_SECRET_KEY='test';
 globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();
 const shared=new Map();let calls=0,changed=false,leaseFailure=false,authorized=true;
 globalThis.fetch=async url=>{calls++;const params=new URL(url).searchParams;const second=params.has('pageNumber');return Response.json({data:[booking(second?'2':'1')],info:{totalPages:2,currentPage:second?2:1,pageNavigationToken:'opaque-'+params.get('includeCanceled')}});};
 const key=(p,q)=>p+JSON.stringify(q);
 try {
  const route=await load('../app/api/bookeo/route.js',{
   '@/app/lib/dashboard/syncOutbox.mjs':{captureBookeoResponse:async()=>0,captureSlotResponse:async()=>0},
   '@/app/lib/dashboard/scheduleSync':{scheduleDashboardSync:()=>{}},
   '@/app/lib/dashboard/liveBookingSearch.mjs':{overlayBookingSearch:async(result,query)=>{if(!result.ok||!changed)return result;const startTime=query.startTime.slice(0,10)+'T18:00:00-03:00';const items=mergeBookingChanges(result.payload.data,[change(booking('1',{canceled:true,startTime})),change(booking('3',{startTime,customer:{emailAddress:'private@example.com'}}))],query);return {...result,payload:{data:items,info:{totalPages:1,totalItems:items.length}}};}},
   '@/app/lib/bookeoCache':{claimBookeoCacheRefresh:async()=>{if(leaseFailure)throw Error('lease unavailable');return true;},ensureBookeoCacheRevisionListener:()=>{},invalidateBookeoCache:async()=>{},readBookeoCache:async(p,q)=>shared.get(key(p,q)),releaseBookeoCacheRefresh:async()=>{},writeBookeoCache:async(p,q,namespace,result,ttl,stale)=>shared.set(key(p,q),{result,expiresAt:Date.now()+ttl,staleUntil:Date.now()+stale})},
   '@/app/lib/bookeoBookingSnapshots':{saveBookeoBookingSnapshot:async()=>{}},
   '@/app/lib/bookeoApiLogger':{logBookeoApiCall:()=>{}},
   '@/app/lib/bookeoRouteSecurity':{authenticateBookeoAdmin:async()=>authorized?{}:null,checkBookeoRateLimit:()=>({allowed:true}),checkSharedBookeoRateLimit:async()=>({allowed:true}),rateLimitResponse:()=>Response.json({},{status:429})},
   'next/server':{after:fn=>{void fn();}},
   '@/app/lib/bookingPhone':{getBookingPhoneError:()=>'',normalizeBookingPhone:v=>v},
   '@/app/lib/bookingDeposits':{createBookingDeposit:async()=>{throw Error('Unexpected checkout');},resolvePublicBookingStart:async()=>{throw Error('Unexpected booking');}},
   '@/app/lib/bookingDepositPolicy.mjs':await import('../app/lib/bookingDepositPolicy.mjs'),
  });
  const req=()=>new Request('https://gamehouseba.com/api/bookeo?'+new URLSearchParams({action:'bookings',...range,itemsPerPage:'100'}));
  const initial=await (await route.GET(req())).json();assert.equal(initial.data.length,2);assert.equal(initial.info.totalPages,1);assert.equal(calls,2);
  changed=true;globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__.clear();
  const updated=await (await route.GET(req())).json();assert.equal(updated.data.length,3);assert.equal(updated.data[0].canceled,true);assert.equal(calls,2);
  const publicResult=await (await route.GET(new Request('https://gamehouseba.com/api/bookeo?action=publicOccupiedSlots'))).json();
  assert.equal(publicResult.data.length,2);assert.equal(JSON.stringify(publicResult).includes('private@example.com'),false);assert.equal(JSON.stringify(publicResult).includes('bookingNumber'),false);assert.equal(calls,4);
  authorized=false;assert.equal((await route.GET(req())).status,401);assert.equal(calls,4);
  authorized=true;shared.clear();globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__.clear();leaseFailure=true;
  assert.equal((await route.GET(req())).status,503);assert.equal(calls,4);
 } finally {globalThis.fetch=oldFetch;globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();if(oldKey===undefined)delete process.env.BOOKEO_API_KEY;else process.env.BOOKEO_API_KEY=oldKey;if(oldSecret===undefined)delete process.env.BOOKEO_SECRET_KEY;else process.env.BOOKEO_SECRET_KEY=oldSecret;}
});

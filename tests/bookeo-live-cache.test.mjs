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

test('partial customer updates retain expanded phones without mutating the cached booking',()=>{
 const original=booking('phone',{customerId:'customer-a',customer:{id:'customer-a',firstName:'Ana',phoneNumbers:[{number:'+5491112345678',type:'mobile'}]},participants:{numbers:[{number:2}]}});
 const unchanged=structuredClone(original);
 const [updated]=mergeBookingChanges([original],[change({bookingNumber:'phone',canceled:true,customer:{id:'customer-a',firstName:'Ana actualizada'}})],range);
 assert.equal(updated.canceled,true);assert.equal(updated.customer.firstName,'Ana actualizada');
 assert.deepEqual(updated.customer.phoneNumbers,original.customer.phoneNumbers);
 assert.notEqual(updated.customer,original.customer);assert.deepEqual(original,unchanged);
 const [statusOnly]=mergeBookingChanges([original],[change({bookingNumber:'phone',accepted:true})],range);
 assert.deepEqual(statusOnly.customer.phoneNumbers,original.customer.phoneNumbers);
});

test('customer overlays honor explicit phone clears and complete customer removal',()=>{
 const original=booking('phone',{customerId:'customer-a',customer:{id:'customer-a',phoneNumbers:[{number:'+5491112345678'}]}});
 for(const phoneNumbers of [[],null]) {
  const [updated]=mergeBookingChanges([original],[change({bookingNumber:'phone',customer:{id:'customer-a',phoneNumbers}})],range);
  assert.deepEqual(updated.customer.phoneNumbers,phoneNumbers);
 }
 const [removed]=mergeBookingChanges([original],[change({bookingNumber:'phone',customer:null})],range);
 assert.equal(removed.customer,null);assert.equal(original.customer.phoneNumbers.length,1);
});

test('customer reassignment never inherits the previous customer phone or legacy contact fallbacks',()=>{
 const original=booking('phone',{customerId:'customer-a',customer:{id:'customer-a',phoneNumbers:[{number:'+5491112345678'}]},
  customerPhone:'+5491112345678',phoneNumbers:[{number:'+5491112345678'}],customerDetails:{phone:'+5491112345678'},
  participants:{numbers:[{number:2}],customer:{phone:'+5491112345678'}}});
 const unchanged=structuredClone(original);
 for(const changedCustomer of [{customerId:'customer-b'},{customer:{id:'customer-b',firstName:'Beto'}},{customerId:'customer-b',customer:{firstName:'Beto'}},{customerId:null}]) {
  const [updated]=mergeBookingChanges([original],[change({bookingNumber:'phone',...changedCustomer})],range);
  assert.equal(updated.customer?.phoneNumbers,undefined);assert.equal(updated.customerPhone,undefined);
  assert.equal(updated.phoneNumbers,undefined);assert.equal(updated.customerDetails,undefined);assert.equal(updated.participants.customer,undefined);
  if(!Object.hasOwn(changedCustomer,'customerId'))assert.equal(updated.customerId,undefined);
  assert.deepEqual(updated.participants.numbers,original.participants.numbers);
 }
 const [reassigned]=mergeBookingChanges([original],[change({bookingNumber:'phone',customerId:'customer-b',customer:{id:'customer-b',phoneNumbers:[{number:'+5491187654321'}]}})],range);
 assert.equal(reassigned.customer.phoneNumbers[0].number,'+5491187654321');assert.deepEqual(original,unchanged);
});

test('explicit customer removal clears all inherited phone fallbacks while retaining explicit replacements',()=>{
 const original=booking('phone',{customerId:'customer-a',customer:{id:'customer-a',phoneNumbers:[{number:'+5491112345678'}]},
  customerPhone:'+5491112345678',phone:'+5491112345678',phoneNumber:'+5491112345678',mobilePhone:'+5491112345678',
  phoneNumbers:[{number:'+5491112345678'}],customerDetails:{phone:'+5491112345678'},
  participants:{numbers:[{number:2}],customer:{phone:'+5491112345678'}}});
 const unchanged=structuredClone(original);
 const [removed]=mergeBookingChanges([original],[change({bookingNumber:'phone',customer:null})],range);
 assert.equal(removed.customer,null);assert.equal(removed.customerId,'customer-a');
 for(const field of ['customerDetails','customerPhone','phone','phoneNumber','mobilePhone','phoneNumbers'])assert.equal(removed[field],undefined);
 assert.equal(removed.participants.customer,undefined);assert.deepEqual(removed.participants.numbers,original.participants.numbers);
 const [replaced]=mergeBookingChanges([original],[change({bookingNumber:'phone',customer:null,customerPhone:'+5491187654321'})],range);
 assert.equal(replaced.customer,null);assert.equal(replaced.customerPhone,'+5491187654321');assert.equal(replaced.phone,undefined);
 const [partialParticipants]=mergeBookingChanges([original],[change({bookingNumber:'phone',customer:null,participants:{participants:[{name:'Beto'}]}})],range);
 assert.deepEqual(partialParticipants.participants.numbers,original.participants.numbers);assert.equal(partialParticipants.participants.customer,undefined);
 assert.deepEqual(original,unchanged);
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
 globalThis.fetch=async url=>{calls++;const params=new URL(url).searchParams;const second=params.has('pageNumber');return Response.json({data:[booking(second?'2':'1',{customerId:'customer-a',customer:{id:'customer-a',firstName:'Ana',phoneNumbers:[{number:'+5491112345678'}]}})],info:{totalPages:2,currentPage:second?2:1,pageNavigationToken:'opaque-'+params.get('includeCanceled')}});};
 const key=(p,q)=>p+JSON.stringify(q);
 try {
  const route=await load('../app/api/bookeo/route.js',{
   '@/app/lib/dashboard/syncOutbox.mjs':{captureBookeoResponse:async()=>0,captureSlotResponse:async()=>0},
   '@/app/lib/dashboard/scheduleSync':{scheduleDashboardSync:()=>{}},
   '@/app/lib/dashboard/liveBookingSearch.mjs':{overlayBookingSearch:async(result,query)=>{if(!result.ok||!changed)return result;const startTime=query.startTime.slice(0,10)+'T18:00:00-03:00';const items=mergeBookingChanges(result.payload.data,[change(booking('1',{canceled:true,startTime,customer:{firstName:'Ana actualizada'}})),change(booking('3',{startTime,customer:{emailAddress:'private@example.com'}}))],query);return {...result,payload:{data:items,info:{totalPages:1,totalItems:items.length}}};}},
   '@/app/lib/bookeoCache':{claimBookeoCacheRefresh:async()=>{if(leaseFailure)throw Error('lease unavailable');return true;},ensureBookeoCacheRevisionListener:()=>{},invalidateBookeoCache:async()=>{},readBookeoCache:async(p,q)=>shared.get(key(p,q)),releaseBookeoCacheRefresh:async()=>{},writeBookeoCache:async(p,q,namespace,result,ttl,stale)=>shared.set(key(p,q),{result,expiresAt:Date.now()+ttl,staleUntil:Date.now()+stale})},
   '@/app/lib/bookeoBookingSnapshots':{saveBookeoBookingSnapshot:async()=>{}},
   '@/app/lib/bookeoApiLogger':{logBookeoApiCall:()=>{}},
   '@/app/lib/bookeoRouteSecurity':{authenticateBookeoAdmin:async()=>authorized?{}:null,checkBookeoRateLimit:()=>({allowed:true}),checkSharedBookeoRateLimit:async()=>({allowed:true}),rateLimitResponse:()=>Response.json({},{status:429})},
   'next/server':{after:fn=>{void fn();}},
   '@/app/lib/bookingPhone':{getBookingPhoneError:()=>'',normalizeBookingPhone:v=>v},
   '@/app/lib/bookingDeposits':{createBookingDeposit:async()=>{throw Error('Unexpected checkout');},resolvePublicBookingStart:async()=>{throw Error('Unexpected booking');}},
   '@/app/lib/bookingDepositPolicy.mjs':await import('../app/lib/bookingDepositPolicy.mjs'),
   '@/app/lib/bookingDepositConfig.mjs':await import('../app/lib/bookingDepositConfig.mjs'),
  });
  const req=()=>new Request('https://gamehouseba.com/api/bookeo?'+new URLSearchParams({action:'bookings',...range,itemsPerPage:'100'}));
  const initial=await (await route.GET(req())).json();assert.equal(initial.data.length,2);assert.equal(initial.info.totalPages,1);assert.equal(calls,2);
  changed=true;globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__.clear();
  const updated=await (await route.GET(req())).json();assert.equal(updated.data.length,3);assert.equal(updated.data[0].canceled,true);assert.equal(calls,2);
  assert.equal(updated.data[0].customer.firstName,'Ana actualizada');assert.equal(updated.data[0].customer.phoneNumbers[0].number,'+5491112345678');
  const publicResult=await (await route.GET(new Request('https://gamehouseba.com/api/bookeo?action=publicOccupiedSlots'))).json();
  assert.equal(publicResult.data.length,2);assert.equal(JSON.stringify(publicResult).includes('private@example.com'),false);assert.equal(JSON.stringify(publicResult).includes('bookingNumber'),false);assert.equal(JSON.stringify(publicResult).includes('+5491112345678'),false);assert.equal(calls,4);
  authorized=false;assert.equal((await route.GET(req())).status,401);assert.equal(calls,4);
  authorized=true;shared.clear();globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__.clear();leaseFailure=true;
  assert.equal((await route.GET(req())).status,503);assert.equal(calls,4);
 } finally {globalThis.fetch=oldFetch;globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();if(oldKey===undefined)delete process.env.BOOKEO_API_KEY;else process.env.BOOKEO_API_KEY=oldKey;if(oldSecret===undefined)delete process.env.BOOKEO_SECRET_KEY;else process.env.BOOKEO_SECRET_KEY=oldSecret;}
});

async function paginationFixture(t, respond) {
 const oldFetch=globalThis.fetch, oldKey=process.env.BOOKEO_API_KEY, oldSecret=process.env.BOOKEO_SECRET_KEY;
 process.env.BOOKEO_API_KEY='test';process.env.BOOKEO_SECRET_KEY='test';
 globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();
 globalThis.__GAMEHOUSE_BOOKEO_THROTTLE__={blockedUntil:0};
 const shared=new Map(), calls=[], backgrounds=[];
 let overlayFailure;
 globalThis.fetch=async url=>{const params=new URL(url).searchParams;calls.push(Object.fromEntries(params));return respond(params);};
 t.after(()=>{
  globalThis.fetch=oldFetch;globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();globalThis.__GAMEHOUSE_BOOKEO_THROTTLE__.blockedUntil=0;
  if(oldKey===undefined)delete process.env.BOOKEO_API_KEY;else process.env.BOOKEO_API_KEY=oldKey;
  if(oldSecret===undefined)delete process.env.BOOKEO_SECRET_KEY;else process.env.BOOKEO_SECRET_KEY=oldSecret;
 });
 const key=(p,q)=>p+JSON.stringify(q);
 const route=await load('../app/api/bookeo/route.js',{
  '@/app/lib/dashboard/syncOutbox.mjs':{captureBookeoResponse:async()=>0,captureSlotResponse:async()=>0},
  '@/app/lib/dashboard/scheduleSync':{scheduleDashboardSync:()=>{}},
  '@/app/lib/dashboard/liveBookingSearch.mjs':{overlayBookingSearch:async result=>{if(overlayFailure)throw overlayFailure;return result;}},
  '@/app/lib/bookeoCache':{claimBookeoCacheRefresh:async()=>true,ensureBookeoCacheRevisionListener:()=>{},invalidateBookeoCache:async()=>{},readBookeoCache:async(p,q)=>shared.get(key(p,q)),releaseBookeoCacheRefresh:async()=>{},writeBookeoCache:async(p,q,namespace,result,ttl,stale)=>shared.set(key(p,q),{result,expiresAt:Date.now()+ttl,staleUntil:Date.now()+stale})},
  '@/app/lib/bookeoBookingSnapshots':{saveBookeoBookingSnapshot:async()=>{}},
  '@/app/lib/bookeoApiLogger':{logBookeoApiCall:()=>{}},
  '@/app/lib/bookeoRouteSecurity':{authenticateBookeoAdmin:async()=>null,checkBookeoRateLimit:()=>({allowed:true}),checkSharedBookeoRateLimit:async()=>({allowed:true}),rateLimitResponse:()=>Response.json({},{status:429})},
  'next/server':{after:fn=>backgrounds.push(fn())},
  '@/app/lib/bookingPhone':{getBookingPhoneError:()=>'',normalizeBookingPhone:v=>v},
  '@/app/lib/bookingDeposits':{createBookingDeposit:async()=>{},resolvePublicBookingStart:async()=>{}},
  '@/app/lib/bookingDepositPolicy.mjs':await import('../app/lib/bookingDepositPolicy.mjs'),
  '@/app/lib/bookingDepositConfig.mjs':await import('../app/lib/bookingDepositConfig.mjs'),
 });
 const request=()=>route.GET(new Request('https://gamehouseba.com/api/bookeo?action=publicOccupiedSlots'));
 return {shared,calls,backgrounds,request,setOverlayFailure:error=>{overlayFailure=error;}};
}

const bookingPage=(params,token='fresh')=>Response.json({data:[booking(params.has('pageNumber')?'2':'1')],info:{totalPages:2,currentPage:params.has('pageNumber')?2:1,pageNavigationToken:token}});

test('public occupied slots recover from a failed SQL sync with fresh complete Bookeo data and reuse recovery cache',async t=>{
 let generation=0;
 const app=await paginationFixture(t,params=>{
  if(!params.has('pageNumber'))generation++;
  return Response.json({data:[booking('private',{productId:generation===1?'old-room':'currently-occupied',customer:{phoneNumbers:[{number:'private-phone'}]}})],
   info:{totalPages:2,currentPage:params.has('pageNumber')?2:1,pageNavigationToken:'generation-'+generation}});
 });
 assert.equal((await app.request()).status,200);assert.equal(app.calls.length,2);
 for(const reason of ['BOOKING_SYNC_PENDING','BOOKING_LIVE_DATA_UNAVAILABLE','BOOKING_CACHE_TIMESTAMP_MISSING','INCOMPLETE_BOOKING_OVERLAY','Unexpected corrupt sync data']) {
  app.setOverlayFailure(Error(reason));
  const response=await app.request();assert.equal(response.status,200);
  const payload=await response.json();assert.equal(payload.data.length,2);
  assert.ok(payload.data.every(item=>item.productId==='currently-occupied'));
  assert.equal(JSON.stringify(payload).includes('private-phone'),false);
  assert.equal(JSON.stringify(payload).includes('bookingNumber'),false);
 }
 assert.equal(app.calls.length,4,'one complete recovery search shared across subsequent visitors');
 const slot={productId:'currently-occupied',startTime:booking('x').startTime,numSeatsAvailable:4};
 const occupied=(await (await app.request()).json()).data;
 assert.equal(mergeSlotsWithOccupiedSlots([slot],occupied)[0].numSeatsAvailable,0);
});

test('public sync recovery retains Bookeo throttling rather than returning empty or invented availability',async t=>{
 let throttled=false;
 const app=await paginationFixture(t,params=>throttled
  ?Response.json({message:'Traffic limit'},{status:429,headers:{'Retry-After':'120'}}):bookingPage(params));
 assert.equal((await app.request()).status,200);
 app.setOverlayFailure(Error('BOOKING_SYNC_PENDING'));throttled=true;
 const response=await app.request();assert.equal(response.status,429);assert.equal(response.headers.get('Retry-After'),'120');
 assert.equal((await app.request()).status,429);assert.equal(app.calls.length,3);
});

test('public availability ignores legacy cached pagination tokens and stores a complete search',async t=>{
 const app=await paginationFixture(t,params=>{
  assert.notEqual(params.get('pageNavigationToken'),'expired');
  assert.equal(params.has('__completeSearch'),false);
  return bookingPage(params);
 });
 // Reproduce a first page retained from before API key rotation.
 const argentinaNow=new Date(Date.now()-3*3600000);
 const startTime=new Date(Date.UTC(argentinaNow.getUTCFullYear(),argentinaNow.getUTCMonth(),argentinaNow.getUTCDate(),3)).toISOString();
 const endTime=new Date(Date.UTC(argentinaNow.getUTCFullYear(),argentinaNow.getUTCMonth(),argentinaNow.getUTCDate()+16,5)).toISOString();
 app.shared.set('/bookings'+JSON.stringify({startTime,endTime,itemsPerPage:'100',includeCanceled:'false'}),{
  result:{ok:true,status:200,payload:{data:[booking('old')],info:{totalPages:2,pageNavigationToken:'expired'}}},expiresAt:Date.now()+60000,
 });
 const response=await app.request();assert.equal(response.status,200);
 assert.equal((await response.json()).data.length,2);assert.equal(app.calls.length,2);
 const complete=[...app.shared.values()].find(entry=>entry.result.payload.info.totalPages===1);
 assert.equal(complete.result.payload.data.length,2);assert.equal(complete.result.payload.info.pageNavigationToken,undefined);
 globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__.clear();
 assert.equal((await app.request()).status,200);assert.equal(app.calls.length,2);
});

test('a failed later page never persists a partial search; retry starts with a new first page',async t=>{
 let failSecond=true,generation=0;
 const app=await paginationFixture(t,params=>{
  if(!params.has('pageNumber'))generation++;
  if(params.has('pageNumber')&&failSecond)return Response.json({message:'Possibly expired'},{status:404});
  return bookingPage(params,'generation-'+generation);
 });
 assert.equal((await app.request()).status,404);assert.equal(app.shared.size,0);
 failSecond=false;
 assert.equal((await app.request()).status,200);assert.equal(app.calls.length,4);
 assert.equal(app.calls[2].pageNavigationToken,undefined);assert.equal(app.calls[3].pageNavigationToken,'generation-2');
});

test('a throttled refresh retains the entire previous search without fetching more pages',async t=>{
 let throttled=false;
 const app=await paginationFixture(t,params=>throttled?Response.json({message:'Pause'},{status:429,headers:{'Retry-After':'90'}}):bookingPage(params));
 assert.equal((await app.request()).status,200);
 const entry=[...app.shared.values()][0];entry.expiresAt=Date.now()-1;
 globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__.clear();throttled=true;
 const response=await app.request();assert.equal(response.status,200);assert.equal((await response.json()).data.length,2);
 await Promise.all(app.backgrounds);
 assert.equal(app.calls.length,3);assert.equal([...app.shared.values()][0].result.payload.data.length,2);
 assert.equal((await app.request()).status,200);assert.equal(app.calls.length,3);
 await Promise.all(app.backgrounds);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resetBookeoAvailabilityCache, cacheResetErrorMessage } from '../scripts/reset-bookeo-availability-cache.mjs';
import { compileQuery } from '../app/lib/sqlDocumentQuery.mjs';

function fixture(entries) {
 const removed=[],queries=[];
 const documents=entries.map((entry,index)=>({id:String(index).padStart(4,'0'),exists:true,data:()=>entry,updateTime:index,
  ref:{parent:{path:'bookeo-api-cache'},delete:async condition=>{assert.equal(condition.lastUpdateTime,index);if(entry.failure)throw Object.assign(Error('changed'),{code:entry.failure});removed.push(index);}},
 }));
 const query=(filters=[],orders=[],cursor=null,maximum=null)=>({
  where:(field,op,value)=>query([...filters,{field,op,value}],orders,cursor,maximum),
  orderBy:(field,direction='asc')=>query(filters,[...orders,{field,direction}],cursor,maximum),
  limit:count=>query(filters,orders,cursor,count),startAfter:document=>query(filters,orders,document,maximum),
  get:async()=>{
   const descriptor={path:'bookeo-api-cache',filters,orders,cursor,maximum};
   // Use the real SQL compiler, which rejects the old namespace query.
   compileQuery(descriptor,{});queries.push(descriptor);
   const docs=documents.filter(document=>document.id>(cursor?.id||'')).slice(0,maximum??documents.length);
   return {docs,empty:!docs.length,size:docs.length};
  },
 });
 const db={collection:name=>{assert.equal(name,'bookeo-api-cache');return query();}};
 return {db,removed,queries};
}

test('cache reset is read-only by default and excludes settings and business records',async()=>{
 const app=fixture([{namespace:'slots'},{namespace:'bookings'},{namespace:'products'},{namespace:'booking-deposits'}]);
 assert.deepEqual(await resetBookeoAvailabilityCache(app.db),{dryRun:true,matched:2,deleted:0,skipped:0});
 assert.deepEqual(app.removed,[]);
});

test('cache reset deletes all matching pages and preserves refreshed or leased entries',async()=>{
 const entries=Array.from({length:105},()=>({namespace:'slots',createdAt:1}));
 entries.push({namespace:'bookings',createdAt:1},{namespace:'bookings',createdAt:101},{namespace:'slots',refreshLeaseUntil:101},{namespace:'products'});
 const app=fixture(entries);
 assert.deepEqual(await resetBookeoAvailabilityCache(app.db,{apply:true,now:100}),{dryRun:false,matched:108,deleted:106,skipped:2});
 assert.equal(app.removed.length,106);assert.equal(app.removed.includes(108),false);
});

test('cache reset skips concurrent changes but propagates database failures',async()=>{
 const app=fixture([{namespace:'bookings',failure:9},{namespace:'slots',failure:5}]);
 assert.equal((await resetBookeoAvailabilityCache(app.db,{apply:true})).skipped,2);
 await assert.rejects(resetBookeoAvailabilityCache(fixture([{namespace:'slots',failure:'ECONNREFUSED'}]).db,{apply:true}),{code:'ECONNREFUSED'});
});

test('cache reset scans mixed namespaces with queries supported by the real SQL compiler',async()=>{
 const entries=[...Array.from({length:140},()=>({namespace:'products'})),
  {namespace:'slots'},{namespace:'slots'},{namespace:'slots'},
  ...Array.from({length:80},()=>({namespace:'peopleCategories'})),{namespace:'bookings'}];
 const app=fixture(entries);
 assert.deepEqual(await resetBookeoAvailabilityCache(app.db,{apply:true}),{dryRun:false,matched:4,deleted:4,skipped:0});
 assert.deepEqual(app.removed,[140,141,142,223]);
 assert.equal(app.queries.length,3);
 assert.ok(app.queries.every(query=>query.filters.length===0));
});

test('cleanup diagnostics preserve the actual error while redacting secrets and bounding output',()=>{
 assert.equal(cacheResetErrorMessage(Error('UNINDEXED_DATA_FIELD'),{}),'UNINDEXED_DATA_FIELD');
 const message=cacheResetErrorMessage(Object.assign(Error('connection with password=private-password and token=private-token\n'+'.'.repeat(400)),{code:'SQL_FAILURE'}),{
  MYSQL_PASSWORD:'private-password',MP_ACCESS_TOKEN:'private-token',DOCUMENT_STORE_BACKEND:'mysql',
 });
 assert.match(message,/^SQL_FAILURE:/);assert.ok(message.length<=300);assert.equal(message.includes('\n'),false);
 assert.equal(message.includes('private-password'),false);assert.equal(message.includes('private-token'),false);
});

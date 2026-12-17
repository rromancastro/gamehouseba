import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SourceTextModule,SyntheticModule} from 'node:vm';
import {createRevisionMonitor, bumpReportRevision, readReportRevision} from '../app/lib/dashboard/revision.mjs';

test('revision reads are shared and SQL failures back off without Bookeo calls',async()=>{
  let calls=0,finish;
  const monitor=createRevisionMonitor(()=>{calls++;return new Promise(resolve=>{finish=resolve;});});
  const a=monitor.current(),b=monitor.current();
  await Promise.resolve();finish('9007199254740993');
  assert.deepEqual(await Promise.all([a,b]),['9007199254740993','9007199254740993']);
  assert.equal(await monitor.current(),'9007199254740993');assert.equal(calls,1);
  let failures=0;
  const broken=createRevisionMonitor(async()=>{failures++;throw Error('SQL_DOWN');});
  await assert.rejects(broken.current());await assert.rejects(broken.current(),/REVISION_UNAVAILABLE/);
  assert.equal(failures,1);
});

test('many subscriptions share one indexed read and stop polling after disconnect',async()=>{
  let calls=0;
  const monitor=createRevisionMonitor(async()=>{calls++;return String(calls);},{intervalMs:10});
  const seenA=[],seenB=[];
  const stopA=monitor.subscribe(v=>seenA.push(v)),stopB=monitor.subscribe(v=>seenB.push(v));
  await new Promise(resolve=>setTimeout(resolve,35));
  assert.ok(seenA.length);assert.ok(seenB.length);assert.equal(seenA[0],seenB[0]);
  stopA();stopB();await new Promise(resolve=>setTimeout(resolve,10));const stoppedAt=calls;
  await new Promise(resolve=>setTimeout(resolve,25));assert.equal(calls,stoppedAt);
});

test('revision uses a single primary-key row and never scans booking payloads',async()=>{
 const statements=[];
 const db={execute:async sql=>{statements.push(sql);return [[{revision:'12'}]];}};
 assert.equal(await readReportRevision(db),'12');await bumpReportRevision(db);
 assert.ok(statements.every(sql=>sql.includes('dashboard_report_revision') && sql.includes('id=1')));
});

async function routeSetup(user) {
 let onRevision,onError,subscriptions=0,closed=0;
 const values={
  '@/app/lib/dashboardSession':{getDashboardUser:async()=>user},
  '@/app/lib/dashboard/realtime':{getRevisionMonitor:()=>({subscribe:(rev,error)=>{subscriptions++;onRevision=rev;onError=error;return()=>{closed++;};}})},
 };
 const targetModule=new SourceTextModule(await readFile(new URL('../app/api/admin/dashboard-events/route.js',import.meta.url),'utf8'));
 await targetModule.link(async name=>{
  assert.ok(values[name],name);
  const mock=new SyntheticModule(Object.keys(values[name]),function(){for(const [key,value] of Object.entries(values[name]))this.setExport(key,value);});
  await mock.link(()=>{});await mock.evaluate();return mock;
 });
 await targetModule.evaluate();
 return {GET:targetModule.namespace.GET,revision:v=>onRevision(v),error:()=>onError(),get subscriptions(){return subscriptions;},get closed(){return closed;}};
}

test('SSE rejects missing sessions before subscribing, never discloses bookings',async()=>{
 const denied=await routeSetup(null);
 const response=await denied.GET(new Request('https://local/api/admin/dashboard-events'));
 assert.equal(response.status,401);assert.equal(denied.subscriptions,0);
 const allowed=await routeSetup({email:'gamehouse@admin.com'}),abort=new AbortController();
 const stream=await allowed.GET(new Request('https://local/api/admin/dashboard-events',{signal:abort.signal}));
 assert.equal(stream.headers.get('content-type'),'text/event-stream; charset=utf-8');
 assert.equal(stream.headers.get('x-accel-buffering'),'no');
 const reader=stream.body.getReader(),decode=new TextDecoder();
 assert.match(decode.decode((await reader.read()).value),/retry: 5000/);
 allowed.revision('12');assert.equal(decode.decode((await reader.read()).value),'event: revision\nid: 12\ndata: {"revision":"12"}\n\n');
 allowed.revision('12');allowed.revision('13');assert.match(decode.decode((await reader.read()).value),/"revision":"13"/);
 allowed.error();assert.match(decode.decode((await reader.read()).value),/event: unavailable/);
 abort.abort();assert.equal(allowed.closed,1);assert.equal((await reader.read()).done,true);
});

test('an already-aborted stream allocates no monitor or timers',async()=>{
 const route=await routeSetup({email:'gamehouse@admin.com'}),abort=new AbortController();abort.abort();
 const result=await route.GET(new Request('https://local/api/admin/dashboard-events',{signal:abort.signal}));
 assert.equal((await result.body.getReader().read()).done,true);assert.equal(route.subscriptions,0);
});

test('client coalesces revisions, ignores older events and closes hidden tabs',async()=>{
 const effects=[],timers=new Map(),visibility=new Set(),sources=[];let refreshes=0,nextTimer=0;
 const router={refresh:()=>{refreshes++;}};
 class Source {
  handlers={};closed=false;
  constructor(url){assert.equal(url,'/api/admin/dashboard-events');sources.push(this);}
  addEventListener(name,callback){this.handlers[name]=callback;}
  close(){this.closed=true;}
  emit(revision){this.handlers.revision({data:JSON.stringify({revision})});}
 }
 const document={hidden:false,addEventListener:(name,fn)=>visibility.add(fn),removeEventListener:(name,fn)=>visibility.delete(fn)};
 const targetModule=new SourceTextModule(await readFile(new URL('../app/dashboard/useDashboardRealtime.js',import.meta.url),'utf8'),{
  context:(await import('node:vm')).createContext({document,EventSource:Source,setTimeout:fn=>{const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id)}),
 });
 const mocks={react:{useEffect:fn=>effects.push(fn),useRef:value=>({current:value})},'next/navigation':{useRouter:()=>router}};
 await targetModule.link(async name=>{
  const mock=new SyntheticModule(Object.keys(mocks[name]),function(){for(const [key,value] of Object.entries(mocks[name]))this.setExport(key,value);},{context:targetModule.context});
  await mock.link(()=>{});await mock.evaluate();return mock;
 });
 await targetModule.evaluate();targetModule.namespace.useDashboardRealtime('10');
 const cleanups=effects.map(fn=>fn());
 const source=sources[0];source.emit('9');source.emit('10');assert.equal(timers.size,0);
 source.emit('11');source.emit('12');assert.equal(timers.size,1);
 const run=[...timers.values()][0];timers.clear();run();assert.equal(refreshes,1);
 source.emit('12');assert.equal(timers.size,0);
 document.hidden=true;for(const fn of visibility)fn();assert.equal(source.closed,true);
 document.hidden=false;for(const fn of visibility)fn();assert.equal(sources.length,2);
 for(const cleanup of cleanups)cleanup?.();assert.equal(sources[1].closed,true);assert.equal(visibility.size,0);
});

test('a committed revision invalidates the report cache immediately and concurrent refreshes share data',async()=>{
 let revision='1',reads=0,commits=0,releases=0;
 const db={query:async()=>{},beginTransaction:async()=>{},commit:async()=>{commits++;},rollback:async()=>{},release:()=>{releases++;},execute:async sql=>{
  if(sql.includes('FROM dashboard_report_revision'))return [[{revision}]];
  if(sql.includes('MAX(synced_at_utc)'))return [[{latest:'2026-10-27 15:00:00.000'}]];
  if(sql.includes('FROM dashboard_settings'))return [[{monthly_room_target:200}]];
  if(sql.includes("state_key LIKE 'holiday:%'"))return [[{state_key:'holiday:2026-10-12'}]];
  if(sql.includes('FROM dashboard_bookings')){reads++;return [[{currency:'ARS'}]];}
  return [[]];
 }};
 const mocks={
  'server-only':{},
  'next/server':{after:()=>{}},
  '../bookeoClient.js':{requestBookeo:async()=>{throw Error('UNEXPECTED_BOOKEO_CALL');}},
  './paymentSync.mjs':{attachBookingPayments:rows=>rows,refreshBookingPayments:async()=>{}},
  './database.mjs':{getDashboardDatabasePool:()=>({getConnection:async()=>db})},
  './report.mjs':{buildDashboardReport:({rows,query})=>({rows:rows.length,query})},
  './realtime':{getRevisionMonitor:()=>({current:async()=>revision})},
  './revision.mjs':{readReportRevision},
  './cancellationFields.mjs':{CANCELLATION_FIELDS_SQL:'NULL AS canceled_at_utc'},
  './slotSnapshots.mjs':{hydrateSlotSnapshots:()=>[]},
 };
 const targetModule=new SourceTextModule(await readFile(new URL('../app/lib/dashboard/loadReport.js',import.meta.url),'utf8'));
 await targetModule.link(async name=>{
  assert.ok(mocks[name],name);
  const mock=new SyntheticModule(Object.keys(mocks[name]),function(){for(const [key,value] of Object.entries(mocks[name]))this.setExport(key,value);});
  await mock.link(()=>{});await mock.evaluate();return mock;
 });
 await targetModule.evaluate();const load=targetModule.namespace.loadDashboardReport;
 assert.equal((await load({month:'2026-10'})).revision,'1');assert.equal(reads,1);
 await load({month:'2025-10'});assert.equal(reads,1);
 revision='2';const results=await Promise.all([load({}),load({})]);
 assert.ok(results.every(r=>r.revision==='2'));assert.equal(reads,2);assert.equal(commits,2);assert.equal(releases,2);
});

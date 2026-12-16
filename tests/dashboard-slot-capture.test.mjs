import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSlotCaptures, captureDashboardSlots } from '../app/lib/dashboard/slotCapture.mjs';

const NOW = Date.parse('2026-11-06T06:00:00Z');
const snapshot = (from='2026-10-01', through='2026-11-06', extra={}) => ({
  range_start_utc: from+' 03:00:00.000',
  range_end_utc: new Date(Date.parse(through+'T00:00:00-03:00')+86400000-1).toISOString().replace('T',' ').slice(0,-1),
  source_mode:'backend', product_id:'', historical:1, ...extra,
});
function database(snapshots=[snapshot()], acquired=1) {
  const state = new Map(), calls=[];
  return { state, calls,
    query: async sql => {
      calls.push(sql);
      if (sql.includes('GET_LOCK')) return [[{acquired}]];
      if (sql.includes('schema_migrations')) return [[{version:'006_slot_historical_imports.sql'}]];
      if (sql.startsWith('SELECT s.range')) return [snapshots];
      return [[]];
    },
    execute: async (sql,args) => {
      if (sql.startsWith('SELECT state_value')) return [[state.has(args[0])?{state_value:state.get(args[0])}:undefined].filter(Boolean)];
      if (sql.startsWith('INSERT INTO dashboard_sync_state')) state.set(args[0],JSON.parse(args[1]));
      return [{}];
    },
  };
}

test('planner recovers missing dates and captures the remaining month using Buenos Aires days', () => {
  const tasks = planSlotCaptures([snapshot('2026-10-01','2026-10-31')],NOW);
  assert.deepEqual(tasks,[{from:'2026-11-01',through:'2026-11-06',historical:true},{from:'2026-11-06',through:'2026-11-30',historical:false}]);
  assert.equal(planSlotCaptures([snapshot()],NOW).length,1);
  const late = snapshot('2026-11-01','2026-11-06',{historical:0,captured_ms:NOW});
  assert.equal(planSlotCaptures([snapshot('2026-10-01','2026-10-31'),late],NOW)[0].from,'2026-11-01');
  assert.ok(planSlotCaptures([snapshot('2026-10-01','2026-11-06',{source_mode:'frontend'})],NOW).some(t=>t.historical));
  const boundary = planSlotCaptures([],Date.parse('2026-12-01T01:00:00Z'));
  assert.equal(boundary.at(-1).from,'2026-11-30');
  assert.equal(boundary.at(-1).through,'2026-12-01');
  assert.ok(boundary.filter(t=>t.historical).every(t=>Date.parse(t.through)-Date.parse(t.from)<7*86400000));
});

test('worker paginates once, publishes a complete capture, throttles and skips a completed day',async()=>{
  const db=database(),requests=[],jobs=[],sleeps=[];
  let clock=NOW;
  const options={db,now:()=>clock,sleep:async ms=>{sleeps.push(ms);clock+=ms;},save:async(_,job)=>{jobs.push(job);return job.slotPage.page===2?'applied':'partial';},request:async(path,options)=>{
    requests.push({path,...options});const page=options.query.pageNumber||1;
    return {info:{totalPages:2,totalItems:2,currentPage:page,pageNavigationToken:'test-token'},data:[{productId:'room',eventId:'event-'+page,startTime:`2026-11-0${5+page}T12:00:00-03:00`,endTime:`2026-11-0${5+page}T13:00:00-03:00`,numSeatsAvailable:4}]};
  }};
  const result=await captureDashboardSlots(options);
  assert.equal(result.calls,2);assert.equal(result.completed,1);
  assert.deepEqual(sleeps,[20000]);
  assert.equal(requests[0].query.mode,'backend');
  assert.equal(requests[0].query.startTime,'2026-11-06T03:00:00.000Z');
  assert.deepEqual(requests[1].query,{pageNavigationToken:'test-token',pageNumber:2});
  assert.equal(jobs[0].slotPage.snapshotId,jobs[1].slotPage.snapshotId);
  assert.equal(jobs[0].slotPage.historical,false);
  const again=await captureDashboardSlots(options);
  assert.equal(again.calls,0);assert.equal(requests.length,2);
  assert.ok(db.calls.at(-1).includes('RELEASE_LOCK'));
});

test('worker respects the shared import lock and 429 backoff without retrying or claiming success',async()=>{
  const busy=await captureDashboardSlots({db:database([],0),request:()=>assert.fail('Must not call Bookeo')});
  assert.equal(busy.status,'busy');
  const db=database();let calls=0;
  const options={db,now:()=>NOW,request:async()=>{calls++;throw Object.assign(Error('rate limit'),{status:429,retryAfter:7200});}};
  await assert.rejects(captureDashboardSlots(options),/rate limit/);
  assert.equal(calls,1);
  assert.equal(db.state.get('slot-capture:live:2026-11-06:2026-11-30').status,'failed');
  assert.equal(db.state.get('slot-capture:throttle').nextAllowedAt,NOW+7200000);
  const again=await captureDashboardSlots(options);
  assert.equal(again.calls,0);assert.equal(again.status,'pending');
  assert.equal(calls,1);
  assert.ok(db.calls.at(-1).includes('RELEASE_LOCK'));
});

test('failure on a later page never records a completed daily capture',async()=>{
  const db=database();let clock=NOW,calls=0;
  await assert.rejects(captureDashboardSlots({db,now:()=>clock,sleep:async ms=>{clock+=ms;},save:async()=> 'partial',request:async()=>{
    if(++calls===2)throw Error('PAGE_FAILED');
    return {info:{totalPages:2,totalItems:2,currentPage:1,pageNavigationToken:'token'},data:[{productId:'room',eventId:'one',startTime:'2026-11-06T12:00:00-03:00',endTime:'2026-11-06T13:00:00-03:00',numSeatsAvailable:4}]};
  }}),/PAGE_FAILED/);
  assert.equal(db.state.get('slot-capture:live:2026-11-06:2026-11-30').status,'failed');
  assert.equal(db.state.get('slot-capture:health').status,'failed');
});

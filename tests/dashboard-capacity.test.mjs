import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculateOccupancy,createOccupancyCalculator} from '../app/lib/dashboard/occupancy.mjs';
import {buildCapacity} from '../app/lib/dashboard/capacity.mjs';
const time='2026-10-01 12:00:00.000';
const slot=(day,hour,status='',seats=4)=>({product_id:'a',start_time_utc:`2026-10-${day} ${hour}:00:00.000`,status,seats});
const slots=[slot('01','22','closed',0),slot('01','23'),slot('02','22','closed',0)];
const snapshots=[{source_mode:'backend',historical:true,captured_ms:Date.parse('2026-10-03T10:00:00Z'),range_start_utc:'2026-10-01 03:00:00.000',range_end_utc:'2026-10-03 02:59:59.999',slots}];
const options={snapshots,bookings:[],productIds:['a'],from:'2026-10-01',to:'2026-10-31',nowUtc:time,includeWholeDay:true};
test('includes evening blocks today but excludes tomorrow and counts full closed months',()=>{
  const today=calculateOccupancy(options);
  assert.equal(today.blockedSlots,1);assert.equal(today.openSlots,1);assert.equal(today.totalSlots,2);
  const closed=calculateOccupancy({...options,to:'2026-10-02',nowUtc:'2026-11-01 12:00:00.000'});
  assert.equal(closed.blockedSlots,2);assert.equal(closed.totalSlots,3);
});
test('monthly overview includes future reservations and capacity while the until-today analysis does not',()=>{
  const bookings=[{...slots[0],accepted:1},{...slots[2],accepted:1}];
  const data=buildCapacity({rooms:[{id:'a',name:'Room'}],calculate:createOccupancyCalculator({snapshots,bookings}),from:'2026-10-01',to:'2026-10-02',nowUtc:time,bookingCovered:()=>true,target:143});
  assert.equal(data.monthly.complete,true);assert.equal(data.monthly.to,'2026-10-02');
  assert.equal(data.monthly.totals.total,3);assert.equal(data.monthly.totals.reserved,2);assert.equal(data.monthly.totals.blocked,0);assert.equal(data.monthly.totals.rate,66.7);
  assert.equal(data.totals.total,2);assert.equal(data.totals.reserved,1);assert.equal(data.totals.rate,50);
  assert.equal(data.to,'2026-10-01');
});
test('missing future coverage leaves the monthly card pending without hiding a valid until-today percentage',()=>{
  const data=buildCapacity({rooms:[{id:'a',name:'Room'}],calculate:createOccupancyCalculator({snapshots,bookings:[]}),from:'2026-10-01',to:'2026-10-31',nowUtc:time,bookingCovered:()=>true,target:143});
  assert.equal(data.complete,true);assert.equal(data.totals.rate,0);
  assert.equal(data.monthly.complete,false);assert.equal(data.monthly.totals.rate,null);assert.equal(data.monthly.totals.total,null);
});
test('active no-shows consume capacity once; canceled bookings do not',()=>{
  const bookings=[{...slots[0],accepted:1,no_show:1},{...slots[1],accepted:1,canceled:1}];
  const result=calculateOccupancy({...options,bookings});
  assert.equal(result.reservedSlots,1);assert.equal(result.playedSlots,0);assert.equal(result.blockedSlots,0);
  assert.equal(result.openSlots,2);assert.equal(result.freeSlots,1);assert.equal(result.rate,50);
});
test('MySQL dates without milliseconds match snapshot dates with milliseconds or timezone offsets',()=>{
  for(const start_time_utc of ['2026-10-01 22:00:00','2026-10-01 22:00:00.000','2026-10-01T22:00:00Z','2026-10-01T19:00:00-03:00']){
    const result=calculateOccupancy({...options,bookings:[{product_id:'a',start_time_utc,accepted:1}]});
    assert.equal(result.blockedSlots,0);assert.equal(result.reservedSlots,1);assert.equal(result.totalSlots,2);assert.equal(result.openSlots,2);assert.equal(result.rate,50);
  }
});
test('weekday and overall totals reconcile; sparse bands do not produce advice',()=>{
  const data=buildCapacity({rooms:[{id:'a',name:'Room'}],calculate:createOccupancyCalculator({snapshots,bookings:[]}),from:options.from,to:options.to,nowUtc:time,bookingCovered:()=>true,target:143});
  assert.equal(data.totals.total,2);assert.equal(data.totals.blocked,1);
  assert.equal(data.weekdays.reduce((sum,b)=>sum+b.open,0),data.totals.open);
  assert.equal(data.rooms[0].best,null);assert.match(data.rooms[0].advice,/4 turnos/);
});
test('missing coverage never reports zero occupancy as complete',()=>{
  const data=buildCapacity({rooms:[{id:'a',name:'Room'}],calculate:createOccupancyCalculator({snapshots:[],bookings:[]}),from:options.from,to:options.to,nowUtc:time,bookingCovered:()=>true,target:143});
  assert.equal(data.complete,false);assert.equal(data.totals.rate,null);assert.equal(data.rooms[0].best,null);
});
test('ranks rooms and bands by occupancy and identifies blocked capacity in a strong band',()=>{
  const cells=['14:00','14:30','15:00','15:30','16:00'].map((hour,i)=>({product_id:'a',start_time_utc:`2026-10-01 ${hour}:00.000`,seats:i===4?0:4}));
  const bookings=cells.slice(0,3).map(r=>({...r,accepted:1}));
  const data=buildCapacity({rooms:[{id:'b',name:'B'},{id:'a',name:'A'}],calculate:createOccupancyCalculator({snapshots:[{...snapshots[0],slots:[...cells,...cells.map(r=>({...r,product_id:'b',seats:4}))]}],bookings}),from:options.from,to:options.to,nowUtc:time,bookingCovered:()=>true,target:143});
  assert.equal(data.rooms[0].id,'a');assert.equal(data.rooms[0].rate,75);
  assert.equal(data.rooms[0].best.open,4);assert.equal(data.rooms[0].best.blocked,1);
  assert.match(data.rooms[0].advice,/abrir más turnos/);
  assert.equal(data.totals.reserved,3);assert.equal(data.totals.open,9);
});

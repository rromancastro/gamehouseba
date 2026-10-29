import {test} from 'node:test';
import assert from 'node:assert/strict';
import {weeklySales} from '../app/lib/dashboard/weeklySales.mjs';

const record=date=>({date,created:date,creation_time_utc:date+' 12:00:00.000',canceled:0,accepted:1});
const input={year:2026,month:9,today:'2026-10-29',nowUtc:'2026-10-29 15:00:00.000'};

test('Monday-Sunday weeks include neighboring-month days and scheduled future slots in the current week',()=>{
 const records=Array.from({length:35},(_,i)=>record(new Date(Date.UTC(2026,8,28+i)).toISOString().slice(0,10)));
 const weeks=weeklySales({...input,records});
 assert.equal(weeks.length,5);
 assert.equal(new Date(weeks[0].start).toISOString().slice(0,10),'2026-09-28');
 assert.equal(new Date(weeks[0].end).toISOString().slice(0,10),'2026-10-04');
 assert.deepEqual(weeks.map(w=>w.sales),[7,7,7,7,4]);
 assert.deepEqual(weeks.map(w=>w.salesChange),[null,0,0,0,-43]);
 assert.deepEqual(weeks.map(w=>w.reservations),[7,7,7,7,7]);
 assert.deepEqual(weeks.map(w=>w.partial),[false,false,false,false,true]);
 assert.equal(weeks.at(-1).inProgress,true);
 assert.equal(weeks.reduce((s,w)=>s+w.sales,0),32);
 assert.equal(weeks.reduce((s,w)=>s+w.reservations,0),35);
});
test('coverage gaps remain unknown, closed boundary weeks are complete, and future months stay empty',()=>{
 const weeks=weeklySales({...input,today:'2026-11-02',nowUtc:'2026-11-02 15:00:00.000',records:[],coveredDate:date=>date!=='2026-10-06'});
 assert.equal(weeks[0].sales,0);assert.equal(weeks[1].sales,null);assert.equal(weeks[1].partial,true);
 assert.equal(weeks.at(-1).inProgress,false);assert.equal(weeks.at(-1).partial,false);
 assert.deepEqual(weeklySales({...input,month:10,records:[]}),[]);
});

test('cross-month week totals exclude canceled or rejected bookings',()=>{
 const weeks=weeklySales({...input,records:[record('2026-09-30'),{...record('2026-11-01'),created:'2026-10-27',creation_time_utc:'2026-10-27 12:00:00.000'},{...record('2026-09-30'),canceled:1},{...record('2026-09-30'),accepted:0}]});
 assert.equal(weeks[0].sales,1);assert.equal(weeks[0].reservations,1);
 assert.equal(weeks[4].sales,1);assert.equal(weeks[4].reservations,1);
});

test('week one compares with the preceding full week outside the displayed chart',()=>{
 const prior=Array.from({length:7},(_,i)=>record(new Date(Date.UTC(2026,8,21+i)).toISOString().slice(0,10)));
 const current=Array.from({length:7},(_,i)=>record(new Date(Date.UTC(2026,8,28+i)).toISOString().slice(0,10)));
 const weeks=weeklySales({...input,records:[...prior,...prior,...current]});
 assert.equal(weeks[0].sales,7);assert.equal(weeks[0].salesChange,-50);
 assert.equal(weeks.reduce((sum,w)=>sum+w.sales,0),7);
 const missing=weeklySales({...input,records:[...prior,...current],coveredDate:d=>d!=='2026-09-21'});
 assert.equal(missing[0].salesChange,null);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {weeklySales} from '../app/lib/dashboard/weeklySales.mjs';

test('Monday-Sunday weeks count only selected-month days through today and preserve totals',()=>{
 const weeks=weeklySales({year:2026,month:9,sales:Array(29).fill(2),reservations:Array(29).fill(3)});
 assert.equal(weeks.length,5);
 assert.equal(new Date(weeks[0].start).toISOString().slice(0,10),'2026-09-28');
 assert.equal(new Date(weeks[0].end).toISOString().slice(0,10),'2026-10-04');
 assert.deepEqual(weeks.map(w=>w.sales),[8,14,14,14,8]);
 assert.deepEqual(weeks.map(w=>w.partial),[true,false,false,false,true]);
 assert.equal(weeks.at(-1).inProgress,true);
 assert.equal(weeks.reduce((s,w)=>s+w.sales,0),58);
 assert.equal(weeks.reduce((s,w)=>s+w.reservations,0),87);
});
test('unknown values remain unknown while zero and closed month boundaries stay distinct',()=>{
 const sales=Array(31).fill(0);sales[5]=null;
 const weeks=weeklySales({year:2026,month:9,sales,reservations:Array(31).fill(0)});
 assert.equal(weeks[0].sales,0);assert.equal(weeks[1].sales,null);assert.equal(weeks[1].partial,true);
 assert.equal(weeks.at(-1).inProgress,false);assert.equal(weeks.at(-1).partial,true);
 assert.deepEqual(weeklySales({year:2026,month:9,sales:[],reservations:[]}),[]);
});

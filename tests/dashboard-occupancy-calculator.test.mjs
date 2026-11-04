import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculateOccupancy,createOccupancyCalculator} from '../app/lib/dashboard/occupancy.mjs';

test('shared calculator preserves results across days, rooms, coverage and capture modes',()=>{
  const bookings=[
    {product_id:'a',start_time_utc:'2026-10-01 15:00:00.000',accepted:1},
    {product_id:'b',start_time_utc:'2026-10-02 15:00:00.000',accepted:1,no_show:1},
  ];
  const snapshots=['backend','frontend'].flatMap(source_mode=>[false,true].map(historical=>({
    source_mode,historical,captured_ms:Date.parse('2026-10-02T12:00:00Z'),
    range_start_utc:'2026-10-01 03:00:00.000',range_end_utc:'2026-10-03 03:00:00.000',
    slots:bookings.map((r,i)=>({...r,seats:i?0:4,status:i?'closed':''})),
  })));
  const shared=createOccupancyCalculator({bookings,snapshots});
  for(const productIds of [['a'],['b'],['a','b'],[]]){
    for(const from of ['2026-10-01','2026-10-02','2026-10-04']){
      for(const complete of [false,true]){
        const options={productIds,from,to:'2026-10-03',nowUtc:'2026-10-03 20:00:00.000',bookingCovered:()=>complete};
        assert.deepEqual(shared(options),calculateOccupancy({...options,bookings,snapshots}));
      }
    }
  }
});

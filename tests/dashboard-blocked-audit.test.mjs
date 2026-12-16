import {test} from 'node:test';
import assert from 'node:assert/strict';
import {explainBlocked} from '../scripts/audit-dashboard-blocked.mjs';
test('separates explicit closures, inferred unavailability and canceled matches without counting tomorrow',()=>{
  const slot=(hour,status='',day='01')=>({product_id:'a',start_time_utc:`2026-12-${day} ${hour}:00:00.000`,seats:0,status});
  const slots=[slot('14','blocked'),slot('15','closed'),slot('16','unavailable'),slot('17'),slot('18'),slot('14','blocked','02')];
  const result=explainBlocked({products:[{product_id:'a',product_name:'Sala A'}],bookings:[{...slots[3],canceled:1},{...slots[4],accepted:1}],snapshots:[{source_mode:'backend',historical:true,captured_ms:Date.parse('2026-12-03T12:00:00Z'),range_start_utc:'2026-12-01 03:00:00.000',range_end_utc:'2026-12-03 03:00:00.000',slots}],from:'2026-12-01',to:'2026-12-31',now:Date.parse('2026-12-01T12:00:00Z')});
  assert.equal(result.total.blocked,4);assert.equal(result.total.explicitBlocked,1);assert.equal(result.total.explicitClosed,1);assert.equal(result.total.explicitUnavailable,1);assert.equal(result.total.zeroSeatsWithoutStatus,1);assert.equal(result.total.withCanceledBooking,1);assert.equal(result.byDay.length,1);assert.equal(result.to,'2026-12-01');assert.equal(result.reconciles,true);
});

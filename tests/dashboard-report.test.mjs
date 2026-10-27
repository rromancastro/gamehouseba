import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildDashboardReport,productVenue} from '../app/lib/dashboard/report.mjs';
const runs=[{range_start_utc:'2026-10-01 03:00:00.000',range_end_utc:'2026-10-16 02:59:59.999',finished_at_utc:'2026-10-23 12:00:00.000'}];
const products=[{product_id:'a',product_name:'EL OTRO LADO',venue_id:null},{product_id:'b',product_name:'THE BARBER SHOP',venue_id:null}];
const base={product_id:'a',product_name:'EL OTRO LADO',creation_time_utc:'2026-09-30 23:00:00.000',start_time_utc:'2026-10-01 22:00:00.000',participants_count:4,canceled:0,accepted:1,no_show:0,is_event:0,adapted_for_children:0,experience:'PRIMERA VEZ',promotion_name:null,currency:'ARS',total_gross:'100.10',total_paid:'20.00'};
const rows=[base,{...base,total_gross:'200.20',canceled:1},{...base,product_id:'b',product_name:'THE BARBER SHOP',no_show:1,is_event:1,total_gross:'50.20',adapted_for_children:1}];
const report=(query={},list=rows)=>buildDashboardReport({rows:list,runs,products,query,now:new Date('2026-10-23T15:00:00Z')});

test('billing and its averages use only played bookings consistently across summary, rooms and venues',()=>{
 const r=report({},[
  {...base,promotion_name:'PUERTA',total_gross:'121.00',participants_count:2},
  {...base,total_gross:'242.00',participants_count:4},
  {...base,start_time_utc:'2026-10-27 20:00:00.000',promotion_name:'PUERTA',total_gross:'999.00'},
  {...base,no_show:1,total_gross:'999.00'},
  {...base,canceled:1,total_gross:'999.00'},
  {...base,accepted:0,total_gross:'999.00'},
 ]);
 assert.equal(r.summary.played,2);assert.equal(r.summary.reservations,4);
 assert.equal(r.summary.revenue,363);assert.equal(r.summary.cash,121);assert.equal(r.summary.fiscal,242);assert.equal(r.summary.vat,42);
 assert.equal(r.summary.ticket,181.5);assert.equal(r.summary.perPerson,60.5);assert.equal(r.summary.pax,3);
 assert.equal(r.rooms.reduce((s,b)=>s+b.revenue,0),363);
 assert.equal(r.sitesReport.reduce((s,b)=>s+b.revenue,0),363);
});

test('summary daily reservations include later slots and subtract cancellations with site filtering',()=>{
 const make=(time,extra={})=>({...base,start_time_utc:`2026-10-27 ${time}:00.000`,...extra});
 const input={rows:[make('12:00'),make('23:00'),make('22:00',{canceled:1}),make('21:00',{accepted:0}),make('20:00',{product_id:'b',product_name:'THE BARBER SHOP'})],products,runs:[{range_start_utc:'2026-10-27 03:00:00.000',range_end_utc:'2026-10-28 02:59:59.999'}],now:new Date('2026-10-27T15:00:00Z')};
 const result=buildDashboardReport(input);
 assert.equal(result.summary.todayReservations,3);
 assert.equal(result.summary.today,1);
 assert.equal(buildDashboardReport({...input,query:{site:'Recoleta'}}).summary.todayReservations,2);
 assert.equal(buildDashboardReport({...input,runs:[]}).summary.todayReservations,null);
});
test('separates cancellations, active bookings, attendance and exact monetary sums',()=>{const r=report();assert.equal(r.summary.total,3);assert.equal(r.summary.reservations,2);assert.equal(r.summary.canceled,1);assert.equal(r.summary.played,1);assert.equal(r.summary.revenue,100.1);assert.equal(r.summary.paid,20);assert.equal(r.summary.events,1);assert.equal(r.summary.today,null);assert.equal(r.coverage.days,15);assert.equal(r.coverage.complete,false);assert.equal(r.charts.daily[0],1);assert.equal(r.charts.daily[15],null);assert.equal(r.annual[0].hasData,false);assert.equal(r.annual[9].reservations,2);});
test('site and period filters preserve totals and do not invent history',()=>{const all=report(),a=report({site:'Recoleta'}),b=report({site:'Palermo'});assert.equal(a.summary.reservations+b.summary.reservations,all.summary.reservations);assert.equal(a.summary.total,2);assert.equal(b.summary.total,1);assert.equal(report({roomPeriod:'A\u00f1o'}).periodRooms.reduce((n,r)=>n+r.reservations,0),2);assert.equal(productVenue('UNKNOWN ROOM'),'Sin asignar');});
test('empty filters avoid NaN, unknown amounts stay unknown and declined bookings are excluded',()=>{const empty=report({},[]);assert.equal(empty.summary.ticket,null);assert.equal(empty.summary.cancelRate,null);assert.ok(!JSON.stringify(empty).includes('NaN'));assert.equal(report({},[{...base,total_gross:null}]).summary.revenue,null);assert.equal(report({},[{...base,accepted:0}]).summary.reservations,0);});
test('creation dates use Buenos Aires and missing contacts are not inferred from experience',()=>{const r=report();assert.equal(r.clients.groups[3][1][0].label,'Sin contacto');assert.equal(r.clients.groups[3][1][0].value,100);assert.equal(r.charts.sold.reduce((n,v)=>n+(v||0),0),0);const serialized=JSON.stringify(r);assert.equal(serialized.includes('customer_id'),false);assert.equal(serialized.includes('booking_number'),false);assert.equal(serialized.includes('raw_payload'),false);});

test('historical imports feed year comparisons and exclude exclusive range boundaries',()=>{
 const history=[
  {range_start_utc:'2025-01-01 03:00:00.000',range_end_utc:'2026-01-01 03:00:00.000'},
  {range_start_utc:'2026-01-01 03:00:00.000',range_end_utc:'2026-10-24 03:00:00.000'},
 ];
 const make=(date,extra={})=>({...base,start_time_utc:date+' 22:00:00.000',creation_time_utc:date+' 12:00:00.000',...extra});
 const r=buildDashboardReport({rows:[make('2025-10-01',{is_event:1}),make('2025-10-24'),make('2026-10-01',{is_event:1}),make('2026-09-01')],runs:history,products,now:new Date('2026-10-26T15:00:00Z')});
 assert.equal(r.filters.month,'2026-10');assert.equal(r.coverage.days,23);assert.equal(r.cutoffDay,23);
 assert.equal(r.charts.previous[0],1);assert.equal(r.charts.previous[23],1);assert.equal(r.charts.daily[23],null);
 assert.equal(r.summary.yearAgo,1);assert.equal(r.summary.yearAgoFull,2);assert.equal(r.summary.yearAgoVariation,0);
 assert.equal(r.previousAnnual[9].played,2);assert.equal(r.previousAnnual[9].comparedPlayed,1);assert.equal(r.previousAnnual[9].events,1);
 assert.equal(r.yearPrevious,1);assert.equal(r.yearSummary.played,2);assert.equal(r.eventsPrevious,1);
 assert.equal(r.summary.sold,1);assert.equal(r.charts.sold.reduce((a,b)=>a+(b||0),0),1);assert.equal(r.charts.soldWeekdays.reduce((a,b)=>a+b,0),1);
 assert.equal(r.months.includes('2026-11'),false);
 const old=buildDashboardReport({rows:[make('2025-10-01'),make('2026-10-01')],runs:history,products,query:{month:'2025-10'},now:new Date('2026-10-26T15:00:00Z')});
 assert.equal(old.year,2025);assert.equal(old.coverage.complete,true);assert.equal(old.summary.yearAgo,null);assert.equal(old.previousAnnual[9].played,null);
 assert.equal(old.yearSummary.played,1);
});

test('billing includes PUERTA with cash promotions and extracts VAT from the remaining fiscal gross',()=>{
 const r=report({},[
  {...base,promotion_name:'PROMO EFECTIVO',total_gross:'121.00'},
  {...base,promotion_name:'SOLO EFECTIVO',total_gross:'121.00'},
  {...base,promotion_name:'PUERTA',total_gross:'121.00'},
  {...base,promotion_name:null,total_gross:'121.00'},
  {...base,promotion_name:'PROMO EFECTIVO',total_gross:'999.00',canceled:1},
  {...base,promotion_name:'PROMO EFECTIVO',total_gross:'999.00',accepted:0},
 ]);
 assert.equal(r.summary.revenue,484);assert.equal(r.summary.cash,363);assert.equal(r.summary.fiscal,121);
 assert.equal(r.summary.cashRate,75);assert.equal(r.summary.fiscalRate,25);assert.equal(r.summary.vat,21);
 const unknown=report({},[{...base,total_gross:null,promotion_name:'PROMO EFECTIVO'}]).summary;
 assert.equal(unknown.cash,null);assert.equal(unknown.fiscal,null);assert.equal(unknown.vat,null);
 const empty=report({},[]).summary;assert.equal(empty.cash,0);assert.equal(empty.fiscal,0);assert.equal(empty.cashRate,null);assert.equal(empty.vat,0);
});

test('projections use complete covered days, include known future bookings and apply the confirmed goal',()=>{
 const history=[{range_start_utc:'2026-09-01 03:00:00.000',range_end_utc:'2026-10-27 03:00:00.000'}];
 const make=(day,extra={})=>({...base,start_time_utc:day+' 22:00:00.000',creation_time_utc:day+' 12:00:00.000',total_gross:'100.00',...extra});
 const r=buildDashboardReport({rows:[make('2026-09-01'),make('2026-10-01'),make('2026-10-25'),make('2026-10-26')],runs:history,products,query:{month:'2026-10'},now:new Date('2026-10-26T15:00:00Z')});
 assert.equal(r.summary.dailyAverage,2/25);assert.equal(r.summary.played,2);assert.equal(r.summary.futureReserved,1);
 assert.equal(r.summary.projection,3);assert.equal(r.summary.projectionRevenue,300);assert.equal(r.summary.revenueChange,200);
 assert.equal(r.summary.projectionGrowth,200);assert.equal(r.summary.target,143);assert.equal(r.summary.perRoom,2);
 assert.equal(r.summary.targetRemaining,141);assert.equal(r.rooms[0].growth,100);assert.equal(r.sitesReport[0].projection,3);
 const gap=buildDashboardReport({rows:[make('2026-10-03')],runs:[{range_start_utc:'2026-10-03 03:00:00.000',range_end_utc:'2026-10-04 03:00:00.000'}],products,query:{month:'2026-10'},now:new Date('2026-10-26T15:00:00Z')});
 assert.equal(gap.summary.projection,null);assert.equal(gap.summary.dailyAverage,null);
 const old=buildDashboardReport({rows:[make('2026-09-01')],runs:history,products,query:{month:'2026-09'},now:new Date('2026-10-26T15:00:00Z')});
 assert.equal(old.summary.projection,1);assert.equal(old.summary.projectionRevenue,100);
});

test('observed prices exclude promotions, cancellations, events and other sites',()=>{
 const make=(price,extra={})=>({...base,participants_count:4,total_gross:price,promotion_name:null,...extra});
 const r=report({},[make('120000.00'),make('120000.00'),make('128000.00'),make('40000.00',{promotion_name:'PROMO EFECTIVO'}),make('40000.00',{canceled:1}),make('40000.00',{is_event:1})]);
 assert.equal(r.prices.months[9].values[2],30000);assert.equal(r.prices.months[9].values[0],null);
 const palermo=report({site:'Palermo'},[make('120000.00'),make('160000.00',{product_id:'b',product_name:'THE BARBER SHOP'})]);
 assert.equal(palermo.prices.months[9].values[2],40000);
});

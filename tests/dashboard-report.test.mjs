import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildDashboardReport,productVenue} from '../app/lib/dashboard/report.mjs';
const runs=[{range_start_utc:'2026-10-01 03:00:00.000',range_end_utc:'2026-10-16 02:59:59.999',finished_at_utc:'2026-10-23 12:00:00.000'}];
const products=[{product_id:'a',product_name:'EL OTRO LADO',venue_id:null},{product_id:'b',product_name:'THE BARBER SHOP',venue_id:null}];
const base={product_id:'a',product_name:'EL OTRO LADO',creation_time_utc:'2026-09-30 23:00:00.000',start_time_utc:'2026-10-01 22:00:00.000',participants_count:4,canceled:0,accepted:1,no_show:0,is_event:0,adapted_for_children:0,experience:'PRIMERA VEZ',promotion_name:null,currency:'ARS',total_gross:'100.10',total_paid:'0.00'};
const rows=[{...base,total_paid:'20.00'},{...base,total_gross:'200.20',canceled:1},{...base,product_id:'b',product_name:'THE BARBER SHOP',no_show:1,is_event:1,total_gross:'50.20',adapted_for_children:1}];
const report=(query={},list=rows)=>buildDashboardReport({rows:list,runs,products,query,now:new Date('2026-10-23T15:00:00Z')});

test('sales totals and projections use creation dates even when bookings play in another month',()=>{
 const make=(created,extra={})=>({...base,creation_time_utc:created,start_time_utc:'2026-12-25 20:00:00.000',...extra});
 const r=buildDashboardReport({rows:[...Array.from({length:28},(_,i)=>make('2026-10-01 12:00:00.000',{booking_number:String(i)})),make('2026-10-29 12:00:00.000'),make('2026-10-29 12:00:00.000',{canceled:1}),make('2026-10-29 12:00:00.000',{accepted:0}),make('2026-09-05 12:00:00.000')],runs:[{range_start_utc:'2026-09-01 03:00:00.000',range_end_utc:'2026-11-01 03:00:00.000'}],products,query:{month:'2026-10'},now:new Date('2026-10-29T15:00:00Z')});
 assert.equal(r.summary.played,0);assert.equal(r.summary.soldToday,1);assert.equal(r.summary.sold,29);assert.equal(r.summary.soldAverage,1);assert.equal(r.summary.soldProjection,31);
 assert.equal(r.summary.previousSold,1);assert.equal(r.summary.previousSoldFull,1);
 assert.equal(r.charts.sold.reduce((s,v)=>s+(v||0),0),29);
 const day=r.dailySummaries[28];
 assert.equal(day.rooms.find(room=>room.id==='a').sold,1);
 assert.equal(day.rooms.find(room=>room.id==='b')?.sold??0,0);
 assert.equal(day.rooms.reduce((sum,room)=>sum+room.sold,0),day.soldToday);
});

test('daily summaries follow month and site and include scheduled reservations in daily billing',()=>{
 const make=(id,date,extra={})=>({...base,booking_number:id,start_time_utc:date+' 20:00:00.000',...extra});
 const input={rows:[make('1','2026-10-01'),make('2','2026-10-01',{canceled:1}),make('3','2026-10-02'),make('4','2026-10-01',{product_id:'b',product_name:'THE BARBER SHOP'}),make('5','2026-10-27')],products,runs,now:new Date('2026-10-23T15:00:00Z')};
 const r=buildDashboardReport(input),first=r.dailySummaries[0];
 assert.equal(r.dailySummaries.length,31);assert.equal(r.defaultSummaryDay,'2026-10-23');
 assert.equal(first.reservations,2);assert.equal(first.played,2);assert.equal(first.canceled,1);assert.equal(first.revenue,200.2);
 assert.equal(first.cash,0);assert.equal(first.fiscal,200.2);
 assert.equal(first.perRoom,1);assert.equal(first.target,143/31);
 assert.equal(first.cancellations.noShow+first.cancellations.early+first.cancellations.rescheduled+first.cancellations.unknown,1);
 assert.equal(first.clients.groups[3][1].reduce((s,x)=>s+x.count,0),2);
 assert.equal(first.rooms.reduce((s,x)=>s+x.played,0),first.played);
 assert.equal(r.dailySummaries[26].reservations,1);assert.equal(r.dailySummaries[26].revenue,100.1);assert.equal(r.dailySummaries[26].hasData,false);
 assert.equal(buildDashboardReport({...input,query:{site:'Palermo'}}).dailySummaries[0].played,1);
 const historical=buildDashboardReport({...input,query:{month:'2026-10'},now:new Date('2026-11-01T15:00:00Z')});assert.equal(historical.defaultSummaryDay,'2026-10-01');
});

test('daily chart includes known future reservations without complete import coverage',()=>{
 const make=(date,extra={})=>({...base,start_time_utc:date+' 20:00:00.000',...extra});
 const input={rows:[make('2026-10-27'),make('2026-10-27',{product_id:'b',product_name:'THE BARBER SHOP'}),make('2026-10-27',{canceled:1}),make('2026-10-27',{accepted:0}),make('2026-10-20'),make('2026-11-01')],products,runs,now:new Date('2026-10-23T15:00:00Z')};
 const r=buildDashboardReport(input);
 assert.equal(r.charts.reservations.length,31);
 assert.equal(r.charts.reservations[26],2);
 assert.equal(r.charts.reservations[0],0);
 assert.equal(r.charts.reservations[19],null);
 assert.equal(r.charts.reservations[27],null);
 assert.equal(r.charts.elapsedDays,23);
 assert.equal(r.charts.sold[26],null);
 assert.equal(buildDashboardReport({...input,query:{site:'Recoleta'}}).charts.reservations[26],1);
});

test('daily and monthly billing include scheduled games but no-shows without retained deposits contribute zero',()=>{
 const future={...base,start_time_utc:'2026-10-10 22:00:00.000',total_gross:'121.00',promotion_name:'PUERTA'};
 const r=buildDashboardReport({rows:[future,{...future,total_gross:'242.00',promotion_name:null,no_show:1},{...future,canceled:1,total_gross:'999.00'},{...future,accepted:0,total_gross:'999.00'}],runs,products,now:new Date('2026-10-10T15:00:00Z')});
 const day=r.dailySummaries[9];
 assert.equal(day.reservations,2);assert.equal(day.revenue,121);assert.equal(day.cash,121);assert.equal(day.fiscal,0);assert.equal(day.ticket,121);
 assert.equal(day.rooms.reduce((s,room)=>s+room.reservations,0),2);
 assert.equal(day.rooms.reduce((s,room)=>s+room.revenue,0),121);
 assert.equal(r.summary.revenue,121);assert.equal(r.summary.played,0);
});

test('monthly billing includes future games while room and venue played totals exclude them; unpaid no-shows contribute zero',()=>{
 const r=report({},[
  {...base,promotion_name:'PUERTA',total_gross:'121.00',participants_count:2},
  {...base,total_gross:'242.00',participants_count:4},
  {...base,start_time_utc:'2026-10-27 20:00:00.000',promotion_name:'PUERTA',total_gross:'999.00'},
  {...base,no_show:1,total_gross:'999.00'},
  {...base,canceled:1,total_gross:'999.00'},
  {...base,accepted:0,total_gross:'999.00'},
 ]);
 assert.equal(r.summary.played,2);assert.equal(r.summary.reservations,4);
 assert.equal(r.summary.revenue,1362);assert.equal(r.summary.cash,1120);assert.equal(r.summary.fiscal,242);assert.equal(r.summary.vat,42);
 assert.equal(r.summary.ticket,454);assert.equal(r.summary.perPerson,136.2);assert.equal(r.summary.pax,10/3);
 assert.equal(r.rooms.reduce((s,b)=>s+b.revenue,0),363);
 assert.equal(r.sitesReport.reduce((s,b)=>s+b.revenue,0),363);
});

test('summary daily reservations include later slots and subtract cancellations with site filtering',()=>{
 const make=(time,extra={})=>({...base,start_time_utc:`2026-10-27 ${time}:00.000`,...extra});
 const input={rows:[make('12:00'),make('23:00'),make('22:00',{canceled:1}),make('21:00',{accepted:0}),make('20:00',{product_id:'b',product_name:'THE BARBER SHOP'})],products,runs:[{range_start_utc:'2026-10-27 03:00:00.000',range_end_utc:'2026-10-28 02:59:59.999'}],now:new Date('2026-10-27T15:00:00Z')};
 const result=buildDashboardReport(input);
 assert.equal(result.summary.todayReservations,3);
 assert.equal(result.charts.weekdays.reduce((sum,value)=>sum+value,0),3);
 const withTomorrow=buildDashboardReport({...input,rows:[...input.rows,{...base,start_time_utc:'2026-10-28 20:00:00.000'}]});
 assert.equal(withTomorrow.charts.weekdays.reduce((sum,value)=>sum+value,0),4);
 assert.equal(result.summary.reservationsThroughToday,3);
 assert.equal(result.venueReservationsThroughToday.find(r=>r.name==='Recoleta').reservations,2);
 assert.equal(result.venueReservationsThroughToday.find(r=>r.name==='Palermo').reservations,1);
 assert.equal(result.venueReservationsThroughToday.reduce((s,r)=>s+r.reservations,0),result.summary.reservationsThroughToday);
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

test('billing includes every promotion code as cash and extracts VAT from the remaining fiscal gross',()=>{
 const r=report({},[
  {...base,promotion_name:'PROMO EFECTIVO',total_gross:'121.00'},
  {...base,promotion_name:'SOLO EFECTIVO',total_gross:'121.00'},
  {...base,promotion_name:'PUERTA',total_gross:'121.00'},
  {...base,promotion_name:'SOLO_EFECTIVO',total_gross:'121.00'},
  {...base,promotion_name:'PROMO MARTES',total_gross:'121.00'},
  {...base,promotion_name:'NUEVO_CODIGO',total_gross:'121.00'},
  {...base,promotion_name:null,total_gross:'121.00'},
  {...base,promotion_name:'PROMO EFECTIVO',total_gross:'999.00',canceled:1},
  {...base,promotion_name:'PROMO EFECTIVO',total_gross:'999.00',accepted:0},
 ]);
 assert.equal(r.summary.revenue,847);assert.equal(r.summary.cash,726);assert.equal(r.summary.fiscal,121);
 assert.equal(r.summary.cashRate,86);assert.equal(r.summary.fiscalRate,14);assert.equal(r.summary.vat,21);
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

test('historical adult confirmations enter no-adaptation percentages without guessing missing answers',()=>{
 const options=[{name:'Confirmo que somos todos mayores de 14 a\u00f1os',value:'SI'}];
 const r=report({},[
 {...base,adapted_for_children:1},
 {...base,product_name:'LA GRAN ESTAFA',adapted_for_children:null,booking_options:JSON.stringify(options)},
 {...base,product_name:'LA GRAN ESTAFA',adapted_for_children:null,booking_options:[]},
 ]);
 const groups=r.clients.groups[7][1];
 assert.equal(groups.find(x=>x.label==='Sin informar').count,1);
 assert.equal(groups.find(x=>x.label==='Sin adaptaci\u00f3n').count,1);
 assert.equal(groups.find(x=>x.label==='Con adaptaci\u00f3n').count,1);
});

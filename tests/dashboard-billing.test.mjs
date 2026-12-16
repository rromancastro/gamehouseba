import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookingCashCents, moneyCents} from '../app/lib/dashboard/billing.mjs';
import {attachBookingPayments, paymentSignature, refreshBookingPayments} from '../app/lib/dashboard/paymentSync.mjs';
import {buildDashboardReport} from '../app/lib/dashboard/report.mjs';

const payment = (amount, paymentMethod, paymentMethodOther) => ({amount:{amount:String(amount),currency:'ARS'},paymentMethod,paymentMethodOther});
const booking = (payments, extra={}) => ({booking_number:'123',product_id:'a',product_name:'EL OTRO LADO',
  creation_time_utc:'2026-12-01 15:00:00.000',start_time_utc:'2026-12-04 23:00:00.000',
  source_updated_at_utc:'2026-12-04 22:00:00.000',participants_count:4,canceled:0,accepted:1,no_show:0,
  promotion_name:'CUALQUIER_CODIGO',total_gross:'120000.00',total_paid:String(payments.reduce((sum,p)=>sum+Number(p.amount.amount),0)),
  booking_payments:payments,...extra});
const report = rows => buildDashboardReport({rows,runs:[],products:[{product_id:'a',product_name:'EL OTRO LADO'}],
  query:{month:'2026-12'},now:new Date('2026-12-11T15:00:00Z')});

test('promotions classify the booking as cash except for recorded Mercado Pago deposits',()=>{
  for (const [payments, cash] of [
    [[],120000],
    [[payment(30000,'other','Mercado Pago')],90000],
    [[payment(30000,'other','Mercado Pago'),payment(90000,'cash')],90000],
    [[payment(30000,'other','Mercado Pago'),payment(90000,'bankTransfer')],90000],
    [[payment(120000,'creditCard')],120000],
    [[payment(120000,'cash')],120000],
    [[payment(120000,'other','Efectivo')],120000],
  ]) {
    const r=report([booking(payments)]);
    const expectedCash=cash;
    assert.equal(r.summary.revenue,120000);
    assert.equal(r.summary.cash,expectedCash);
    assert.equal(r.summary.fiscal,120000-expectedCash);
    assert.equal(r.summary.billingPending,0);
    assert.equal(r.dailySummaries[3].cash,expectedCash);
    assert.equal(r.summary.vat,Math.round((120000-expectedCash)*100*21/121)/100);
  }
});

test('actual cash overrides missing codes; refunds, overpayments and exclusions preserve totals',()=>{
  assert.equal(report([booking([payment(120000,'cash')],{promotion_name:null})]).summary.cash,120000);
  assert.equal(report([booking([payment(120000,'creditCard'),payment(-30000,'creditCard')],{promotion_name:null})]).summary.cash,0);
  assert.equal(report([booking([payment(150000,'creditCard')],{promotion_name:null})]).summary.fiscal,120000);
  assert.equal(report([booking([payment(30000,'creditCard')],{canceled:1})]).summary.revenue,0);
  assert.equal(report([booking([payment(30000,'other','Mercado Pago')],{no_show:1})]).summary.revenue,30000);
});

test('missing or partial payment data stays pending instead of inventing a payment method',()=>{
  for (const row of [booking([],{total_paid:'30000',booking_payments:null}),
    booking([payment(30000,'cash')],{total_paid:'120000'}),booking([payment(30000,'unknown')])]) {
    const summary=report([{...row,promotion_name:null}]).summary;
    assert.equal(summary.revenue,120000);assert.equal(summary.cash,null);assert.equal(summary.fiscal,null);
    assert.equal(summary.vat,null);assert.equal(summary.billingPending,1);
  }
  assert.equal(moneyCents('30000.15'),3000015);
  assert.equal(bookingCashCents({gross:null,paid:0,promotion_name:'PROMO'}),null);
});
test('20000 deposit remains fiscal with any promotion and historical amounts are not replaced',()=>{
  for(const promotion_name of ['SOLO_EFECTIVO','PUERTA','CUALQUIER_PROMO',null]){
    const r=report([booking([payment(20000,'other','Mercado Pago'),payment(100000,'cash')],{promotion_name})]);
    assert.equal(r.summary.revenue,120000);assert.equal(r.summary.cash,100000);assert.equal(r.summary.fiscal,20000);
    assert.equal(r.dailySummaries[3].fiscal,20000);assert.equal(r.summary.vat,3471.07);
  }
  for(const amount of [3,20000,30000]){
    const r=report([booking([payment(amount,'other','Mercado Pago')])]);
    assert.equal(r.summary.fiscal,amount);assert.equal(r.summary.cash,120000-amount);
  }
});
test('promotions cannot hide incomplete deposits; refunds reduce the net fiscal deposit',()=>{
  for(const row of [booking([],{total_paid:'20000',booking_payments:null}),booking([payment(20000,'other','Mercado Pago')],{total_paid:'120000'})]){
    const r=report([row]);assert.equal(r.summary.cash,null);assert.equal(r.summary.fiscal,null);assert.equal(r.summary.billingPending,1);
  }
  const refunded=report([booking([payment(20000,'other','Mercado Pago'),payment(-5000,'other','Mercado Pago')])]);
  assert.equal(refunded.summary.fiscal,15000);assert.equal(refunded.summary.cash,105000);
  const full=report([booking([payment(150000,'other','Mercado Pago')])]);
  assert.equal(full.summary.fiscal,120000);assert.equal(full.summary.cash,0);
  const spelling=report([booking([payment(20000,'other',' MERCADOPAGO ')])]);
  assert.equal(spelling.summary.fiscal,20000);
});
test('no-shows recognize only the retained deposit as fiscal across summaries, rooms and venues',()=>{
  for(const promotion_name of ['SOLO_EFECTIVO',null]){
    const r=report([booking([payment(20000,'other','Mercado Pago')],{no_show:1,promotion_name})]);
    for(const value of [r.summary,r.dailySummaries[3],r.rooms[0],r.sitesReport[0]]){
      assert.equal(value.revenue,20000);assert.equal(value.cash,0);assert.equal(value.fiscal,20000);assert.equal(value.vat,3471.07);assert.equal(value.played,0);
    }
    assert.equal(r.summary.ticket,null);assert.equal(r.summary.pax,null);
  }
  const refunded=report([booking([payment(20000,'other','Mercado Pago'),payment(-5000,'other','Mercado Pago')],{no_show:1})]);
  assert.equal(refunded.summary.revenue,15000);assert.equal(refunded.summary.fiscal,15000);
  const mixed=report([booking([payment(20000,'other','Mercado Pago'),payment(100000,'cash')],{no_show:1})]);
  assert.equal(mixed.summary.revenue,20000);assert.equal(mixed.summary.cash,0);
  const unpaid=report([booking([],{no_show:1})]);
  assert.equal(unpaid.summary.revenue,0);assert.equal(unpaid.summary.cash,0);assert.equal(unpaid.summary.fiscal,0);
  const returned=report([booking([payment(20000,'other','Mercado Pago'),payment(-20000,'other','Mercado Pago')],{no_show:1})]);
  assert.equal(returned.summary.revenue,0);
});
test('a no-show with unverified deposit keeps revenue pending instead of billing the full reservation',()=>{
  const r=report([booking([],{no_show:1,total_paid:'20000',booking_payments:null})]);
  assert.equal(r.summary.revenue,null);assert.equal(r.summary.fiscal,null);assert.equal(r.summary.billingPending,1);
});

test('November reference totals classify all seven promotions as cash',()=>{
  const groups=[['PROMO EFECTIVO',204,29410000],['PUERTA',83,11558000],['XXL25',12,1210500],
    ['PROMO DOMINGO',9,936000],['Feliz domingo',4,477700],['BLACK FRIDAY',4,354200],['VIERNER',1,127500],[null,261,38688000]];
  const rows=groups.flatMap(([promotion_name,count,total])=>Array.from({length:count},(_,i)=>{
    const cents=Math.floor(total*100/count)+(i<total*100%count?1:0);
    return booking([],{booking_number:String(promotion_name)+'-'+i,promotion_name,total_gross:(cents/100).toFixed(2),
      start_time_utc:'2026-11-15 20:00:00.000',creation_time_utc:'2026-11-01 15:00:00.000'});
  }));
  const result=buildDashboardReport({rows,runs:[],products:[{product_id:'a',product_name:'EL OTRO LADO'}],
    query:{month:'2026-11'},now:new Date('2026-12-11T15:00:00Z')});
  assert.equal(rows.length,578);
  assert.equal(rows.filter(row=>row.promotion_name).length,317);
  assert.equal(result.summary.revenue,82761900);
  assert.equal(result.summary.cash,44073900);
  assert.equal(result.summary.fiscal,38688000);
});

function database() {
  const states=[];let revision=0;
  const connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release:()=>{},
    execute:async(sql,args)=>{
      if(sql.startsWith('INSERT INTO dashboard_sync_state'))states.push({state_key:args[0],state_value:args[1]});
      if(sql.startsWith('UPDATE dashboard_report_revision'))revision++;
      return [{}];
    }};
  return {pool:{getConnection:async()=>connection},states,get revision(){return revision;}};
}

test('payment sync paginates, persists methods, bumps revision and reuses only matching snapshots',async()=>{
  const db=database(),row=booking([],{total_paid:'120000',booking_payments:null}),calls=[];
  await refreshBookingPayments(db.pool,[row],async(path,options)=>{
    calls.push({path,...options.query});
    return {info:{totalPages:2,pageNavigationToken:'next'},data:[options.query.pageNumber===1?payment(30000,'other','Mercado Pago'):payment(90000,'bankTransfer')]};
  });
  assert.equal(calls.length,2);assert.equal(calls[1].pageNavigationToken,'next');
  assert.equal(calls[0].path,'/bookings/123/payments');assert.equal(db.revision,1);
  const [attached]=attachBookingPayments([row],db.states);
  assert.equal(report([attached]).summary.cash,90000);
  await refreshBookingPayments(db.pool,[attached],()=>{throw Error('CACHE_MISS');});
  assert.equal(db.states.length,1);
  assert.equal(attachBookingPayments([{...row,total_paid:'30000'}],db.states)[0].booking_payments,null);
  assert.equal(attachBookingPayments([{...row,source_updated_at_utc:'2026-12-05 15:00:00.000'}],db.states)[0].booking_payments,null);
});

test('sync limits batches and backs off on errors or incomplete payment permissions',async()=>{
  const row=booking([],{total_paid:'30000',booking_payments:null});
  for(const request of [async()=>{throw Error('RATE_LIMIT');},async()=>({info:{totalPages:1},data:[]})]) {
    const db=database();let calls=0;
    await refreshBookingPayments(db.pool,[row,{...row,booking_number:'456'}],async(...args)=>{calls++;return request(...args);},{now:1000});
    assert.equal(calls,1);assert.equal(db.states.length,1);
    const [pending]=attachBookingPayments([row],db.states);
    assert.equal(pending.booking_payments,undefined);assert.equal(pending.payment_retry_at,301000);
    assert.equal(JSON.parse(db.states[0].state_value).signature,paymentSignature(row));
    await refreshBookingPayments(db.pool,[pending],()=>{throw Error('UNEXPECTED_RETRY');},{now:2000});
    assert.equal(db.states.length,1);
  }
  const db=database();let calls=0;
  await refreshBookingPayments(db.pool,[row,{...row,booking_number:'456'}],async()=>{calls++;return {info:{totalPages:1},data:[payment(30000,'cash')]};},{limit:1});
  assert.equal(calls,1);
});

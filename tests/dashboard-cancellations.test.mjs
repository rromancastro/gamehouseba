import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyCancellations,cancellationContactKeys,cancellationTotals,cancellationPhoneKey,recoveredSlots} from '../app/lib/dashboard/cancellations.mjs';
import {buildDashboardReport} from '../app/lib/dashboard/report.mjs';
const row=(id,extra={})=>({booking_number:id,product_id:'a',product_name:'EL OTRO LADO',start_time_utc:'2026-10-10 20:00:00.000',creation_time_utc:'2026-10-01 12:00:00.000',canceled_at_utc:'2026-10-09T20:00:00Z',canceled:1,accepted:1,no_show:0,contact_email:'test@example.com',participants_count:4,total_gross:'100.00',total_paid:'0.00',...extra});
const category=rows=>classifyCancellations(rows,()=>true).get(rows[0].booking_number)?.category;

test('recovery requires the same room and instant, with an active booking created after cancellation',()=>{
 const original=row('a');
 const active=row('b',{canceled:0,creation_time_utc:'2026-10-09 20:00:00.001',contact_email:'other@example.com'});
 const get=(rows)=>cancellationTotals(rows,classifyCancellations(rows,()=>true),recoveredSlots(rows));
 assert.equal(get([original,active]).recovered,1);
 assert.equal(get([original,{...active,start_time_utc:'2026-10-10T17:00:00-03:00'}]).recovered,1);
 for(const change of [{canceled:1},{accepted:0},{product_id:'b'},{start_time_utc:'2026-10-10 21:00:00.000'},{creation_time_utc:'2026-10-09 20:00:00.000'},{creation_time_utc:'2026-10-08 20:00:00.000'}])assert.equal(get([original,{...active,...change}]).recovered,0);
 const dedup=get([original,row('c'),active]);assert.equal(dedup.recovered,1);assert.equal(dedup.early,2);
 const missing=get([{...original,canceled_at_utc:null},active]);assert.equal(missing.recovered,0);assert.equal(missing.recoveryUnverified,1);
});

test('recovered slots appear in the report alongside the original cancellation classification',()=>{
 const rows=[row('a'),row('b',{canceled:0,creation_time_utc:'2026-10-10 12:00:00.000',contact_email:'other@example.com'})];
 const report=buildDashboardReport({rows,products:[{product_id:'a',product_name:'EL OTRO LADO'}],runs:[{range_start_utc:'2026-09-01 03:00:00.000',range_end_utc:'2026-11-01 03:00:00.000'}],query:{month:'2026-10'},now:new Date('2026-10-27T15:00:00Z')});
 assert.equal(report.summary.cancellations.recovered,1);assert.equal(report.summary.cancellations.early,1);
 assert.equal(report.summary.cancellations.byDay[0].date,'2026-10-10');
 assert.equal(report.summary.cancellations.byDay[0].recovered,1);
 assert.equal(JSON.stringify(report).includes('other@example.com'),false);
});

test('daily breakdown uses the canceled slot date in Buenos Aires and preserves category totals',()=>{
 const records=[row('a',{start_time_utc:'2026-10-11 01:00:00.000'}),row('b',{start_time_utc:'2026-10-12 20:00:00.000',contact_email:'another@example.com'}),row('c',{canceled:0,contact_email:'unrelated@example.com'})];
 const totals=cancellationTotals(records,classifyCancellations(records,()=>false));
 assert.deepEqual(totals.byDay.map(day=>day.date),['2026-10-10','2026-10-12']);
 for(const key of ['noShow','early','rescheduled','unknown','recovered'])assert.equal(totals.byDay.reduce((sum,day)=>sum+day[key],0),totals[key]);
});

test('exactly 24 hours is early; under 24 hours and after the slot are no show',()=>{
 assert.equal(category([row('a')]),'early');
 assert.equal(category([row('a',{canceled_at_utc:'2026-10-09T20:00:00.001Z'})]),'no_show');
 assert.equal(category([row('a',{canceled_at_utc:'2026-10-11T20:00:00Z'})]),'no_show');
});
test('email OR phone matches with a 15-day inclusive window; rescheduling takes priority',()=>{
 for(const day of ['2026-09-25','2026-10-25']) {
  assert.equal(category([row('a'),row('b',{canceled:0,start_time_utc:day+' 20:00:00.000',contact_email:' TEST@example.com ',product_id:'b'})]),'rescheduled');
 }
 assert.equal(category([row('a'),row('b',{canceled:0,start_time_utc:'2026-10-25 20:00:00.001'})]),'early');
 assert.equal(category([row('a',{contact_email:null,export_phone:'+54 9 11 1234-5678'}),row('b',{canceled:0,contact_email:null,contact_phones:[{number:'+54 11 1234 5678'}],product_id:'b'})]),'rescheduled');
});
test('same slot and room, canceled alternatives, rejected alternatives and unrelated people do not match',()=>{
 const original=row('a');
 for(const other of [row('b',{canceled:0}),row('b',{product_id:'b'}),row('b',{canceled:0,product_id:'b',accepted:0}),row('b',{canceled:0,product_id:'b',contact_email:'other@example.com'})]) assert.equal(category([original,other]),'early');
});
test('notice classifies immediately despite missing contacts or incomplete coverage, then new matches reclassify',()=>{
 assert.equal(category([row('a',{contact_email:null})]),'early');
 assert.equal(category([row('a',{canceled_at_utc:null})]),'unknown');
 const rows=[row('a')],classified=classifyCancellations(rows,()=>false);
 assert.equal(classified.get('a').category,'early');assert.equal(cancellationTotals(rows,classified).pendingWindow,0);
 assert.equal(classifyCancellations([row('a',{canceled_at_utc:'2026-10-10T19:00:00Z'})],()=>false).get('a').category,'no_show');
 assert.equal(classifyCancellations([...rows,row('b',{canceled:0,product_id:'b'})],()=>false).get('a').category,'rescheduled');
 assert.equal(classifyCancellations([row('a',{canceled_at_utc:null}),row('b',{canceled:0,product_id:'b'})],()=>false).get('a').category,'rescheduled');
});
test('normalization preserves distinct emails and international country codes; empty values never match',()=>{
 assert.deepEqual(cancellationContactKeys({contact_email:' User+tag@Example.com ',export_email:'user@example.com'}),['email:user+tag@example.com','email:user@example.com']);
 assert.equal(cancellationPhoneKey(''),null);assert.equal(cancellationPhoneKey('0000000000'),null);
 assert.equal(cancellationPhoneKey('+34 612345678'),'phone:34612345678');
 assert.equal(cancellationPhoneKey('11 1234 5678'),'phone:541112345678');
 assert.equal(cancellationPhoneKey('011 15 1234 5678'),'phone:541112345678');
});
test('report matches across sites and months, and returns only aggregate cancellation results',()=>{
 const r=buildDashboardReport({rows:[row('a'),row('b',{product_id:'b',product_name:'THE BARBER SHOP',canceled:0,start_time_utc:'2026-09-30 20:00:00.000'})],runs:[{range_start_utc:'2026-09-01 03:00:00.000',range_end_utc:'2026-11-01 03:00:00.000'}],products:[{product_id:'a',product_name:'EL OTRO LADO'},{product_id:'b',product_name:'THE BARBER SHOP'}],query:{month:'2026-10',site:'Recoleta'},now:new Date('2026-10-26T15:00:00Z')});
 assert.equal(r.summary.cancellations.rescheduled,1);assert.equal(r.summary.canceled,1);
 const json=JSON.stringify(r);assert.equal(json.includes('test@example.com'),false);assert.equal(json.includes('contact_email'),false);
 const c=r.summary.cancellations;assert.equal(c.noShow+c.early+c.rescheduled+c.unknown,r.summary.canceled);
});

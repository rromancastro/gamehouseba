import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyCustomerHistory, repeatCustomerSummary} from '../app/lib/dashboard/customerHistory.mjs';
import {buildDashboardReport} from '../app/lib/dashboard/report.mjs';

const row=(id,date,email,extra={})=>({booking_number:id,product_id:'a',product_name:'EL OTRO LADO',creation_time_utc:date,start_time_utc:'2026-10-10 20:00:00.000',contact_email:email,canceled:0,accepted:1,participants_count:4,total_gross:'100.00',...extra});
test('first valid booking is new; normalized contact history applies across dates, rooms and sites',()=>{
 const first=row('1','2026-09-01 12:00:00.000',' User@Example.com ');
 const later=row('2','2026-10-01 12:00:00.000','user@example.com',{product_id:'b',experience:'PRIMERA VEZ'});
 const distinct=row('3','2026-10-02 12:00:00.000','user+tag@example.com');
 const canceled=row('0','2026-08-01 12:00:00.000','user@example.com',{canceled:1});
 const missing=row('4','2026-10-03 12:00:00.000',null,{experience:'PRIMERA VEZ'});
 const map=classifyCustomerHistory([later,canceled,missing,first,distinct]);
 assert.equal(map.get(first),'Nuevos');assert.equal(map.get(later),'Recurrentes');assert.equal(map.get(distinct),'Nuevos');assert.equal(map.get(missing),'Sin contacto');assert.equal(map.has(canceled),false);
});

test('either email or normalized phone matches history even when the other contact changes',()=>{
 const a=row('1','2026-08-01 12:00:00.000','first@example.com',{export_phone:'+54 9 11 1234 5678'});
 const b=row('2','2026-09-01 12:00:00.000','changed@example.com',{contact_phones:[{number:'+54 11 1234-5678'}]});
 const c=row('3','2026-10-01 12:00:00.000','changed@example.com',{export_phone:'+34 612345678'});
 const d=row('4','2026-10-02 12:00:00.000',null,{export_phone:'0000000000'});
 const map=classifyCustomerHistory([c,b,d,a]);assert.equal(map.get(a),'Nuevos');assert.equal(map.get(b),'Recurrentes');assert.equal(map.get(c),'Recurrentes');assert.equal(map.get(d),'Sin contacto');
});
test('export emails work and missing dates stay unknown instead of inventing first visits',()=>{
 const a=row('1',null,null,{export_email:'a@example.com'}),b=row('2','2026-10-01 12:00:00.000','a@example.com');
 const map=classifyCustomerHistory([a,b]);assert.equal(map.get(a),'Sin fecha');assert.equal(map.get(b),'Sin fecha');
});

test('full names match across API and exports despite accents, case and spacing; first name alone never matches',()=>{
 const a=row('1','2026-08-01 12:00:00.000','old@example.com',{export_first_name:'  José  Luis ',export_last_name:'Pérez'});
 const b=row('2','2026-09-01 12:00:00.000','new@example.com',{customer_first_name:'JOSE LUIS',customer_last_name:'PEREZ'});
 const c=row('3','2026-10-01 12:00:00.000',null,{customer_first_name:'Jose Luis',customer_last_name:'Gomez'});
 const d=row('4','2026-10-02 12:00:00.000',null,{customer_first_name:'Jose Luis'});
 const map=classifyCustomerHistory([a,b,c,d]);assert.equal(map.get(a),'Nuevos');assert.equal(map.get(b),'Recurrentes');assert.equal(map.get(c),'Nuevos');assert.equal(map.get(d),'Sin contacto');
});
test('month and site filters never erase earlier history and contacts do not reach the report',()=>{
 const report=buildDashboardReport({rows:[row('1','2026-09-01 12:00:00.000','a@example.com',{start_time_utc:'2026-09-05 20:00:00.000'}),row('2','2026-10-01 12:00:00.000','a@example.com',{product_id:'b',product_name:'THE BARBER SHOP'})],products:[{product_id:'a',product_name:'EL OTRO LADO'},{product_id:'b',product_name:'THE BARBER SHOP'}],runs:[{range_start_utc:'2026-09-01 03:00:00.000',range_end_utc:'2026-11-01 03:00:00.000'}],query:{month:'2026-10',site:'Palermo'},now:new Date('2026-10-27T15:00:00Z')});
 assert.equal(report.clients.groups[3][1][0].label,'Recurrentes');assert.equal(report.clients.behavior[0][1],0);assert.equal(JSON.stringify(report).includes('a@example.com'),false);
});

test('repeat percentage counts unique customers once, merges contact bridges and ignores canceled or unidentified bookings',()=>{
 const a=row('1','2026-08-01 12:00:00.000','a@example.com');
 const b=row('2','2026-09-01 12:00:00.000','b@example.com',{export_phone:'+54 9 11 1234 5678'});
 const bridge=row('3','2026-10-01 12:00:00.000','a@example.com',{export_phone:'+54 9 11 1234 5678'});
 const once=row('4','2026-10-02 12:00:00.000','once@example.com');
 const canceled=row('5','2026-10-03 12:00:00.000','once@example.com',{canceled:1});
 const missing=row('6','2026-10-04 12:00:00.000',null);
 const history=classifyCustomerHistory([a,b,bridge,once,canceled,missing]);
 assert.deepEqual(repeatCustomerSummary([a,b,bridge,once,missing],history),{total:2,repeat:1,distribution:[{times:3,count:1,percent:100}]});
 assert.deepEqual(repeatCustomerSummary([bridge],history),{total:1,repeat:1,distribution:[{times:3,count:1,percent:100}]});
 assert.deepEqual(repeatCustomerSummary([missing],history),{total:0,repeat:0,distribution:[]});
});

test('repeat distribution groups customers by exact booking count using recurrent customers as denominator',()=>{
 const rows=[];
 for(const [email,count] of [['a@example.com',2],['b@example.com',3],['c@example.com',3],['d@example.com',1]]) {
   for(let i=0;i<count;i++) rows.push(row(email+i,'2026-10-01 12:00:00.000',email));
 }
 assert.deepEqual(repeatCustomerSummary(rows,classifyCustomerHistory(rows)),{
   total:4,repeat:3,distribution:[{times:2,count:1,percent:33},{times:3,count:2,percent:67}],
 });
});

test('five or more visits share one bucket',()=>{
 const rows=[];
 for(const [email,count] of [['a@example.com',5],['b@example.com',6],['c@example.com',9]]) {
   for(let i=0;i<count;i++) rows.push(row(email+i,'2026-10-01 12:00:00.000',email));
 }
 assert.deepEqual(repeatCustomerSummary(rows,classifyCustomerHistory(rows)).distribution,[
   {times:5,count:3,percent:100},
 ]);
});

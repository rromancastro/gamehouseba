import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDashboardReport } from '../app/lib/dashboard/report.mjs';

const require = createRequire(import.meta.url);
const { transform, loadBindings } = require('next/dist/build/swc');
await loadBindings();
const { code } = await transform(await readFile(new URL('../app/dashboard/sections/DashboardClients/DashboardClients.jsx', import.meta.url), 'utf8'), {
  filename: 'DashboardClients.jsx',
  jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } },
  module: { type: 'commonjs' },
});
const exports = {};
runInNewContext(code, { exports, require: id => {
  if (id.endsWith('.scss')) return {};
  if (id === '@/app/dashboard/components') return {
    DashboardCard: ({children}) => createElement('article', null, children),
    SegmentControl: () => null,
  };
  return require(id);
}});
const { DashboardClients } = exports;
const products = [{product_id:'a',product_name:'EL OTRO LADO'},{product_id:'b',product_name:'THE BARBER SHOP'}];
const row = (id,date,created=date,extra={}) => ({
  booking_number:id,product_id:'a',product_name:'EL OTRO LADO',
  start_time_utc:date+' 20:00:00.000',creation_time_utc:created+' 12:00:00.000',
  accepted:1,canceled:0,no_show:0,participants_count:4,total_gross:'100.00',total_paid:'0.00',...extra,
});
function report(rows,clientPeriod,site='Todas las sedes') {
  return buildDashboardReport({rows,products,query:{month:'2026-10',clientPeriod,site},now:new Date('2026-10-23T15:00:00Z'),
    runs:[{range_start_utc:'2024-01-01 03:00:00.000',range_end_utc:'2026-11-01 03:00:00.000'}]});
}
function render(r) {
  // A stale monthly summary must never affect client-period figures.
  return renderToStaticMarkup(createElement(DashboardClients,{report:r,period:r.filters.clientPeriod,monthName:r.monthLabel,data:{played:999,reservations:999}}));
}

test('switching from month to year changes counts even when weekend percentages stay at 100%',()=>{
  const rows=[row('1','2026-10-02'),row('2','2026-09-04'),row('3','2026-09-11'),row('4','2026-09-18')];
  const month=report(rows,'Mes'),year=report(rows,'Año');
  assert.deepEqual(month.clients.weekend,[100,100]);
  assert.deepEqual(year.clients.weekend,[100,100]);
  assert.match(render(month),/Vie a dom: 1/);
  assert.match(render(year),/Vie a dom: 4/);
  assert.match(render(year),/reservas confirmadas · año 2026/);
  assert.equal(year.summary.played,1);
});

test('exact client counts respect all five periods, venue and confirmed reservations',()=>{
  const rows=[row('1','2026-10-02','2026-09-30'),row('2','2026-01-05','2026-01-04'),row('3','2026-09-08','2026-09-06'),row('4','2025-11-01','2025-10-30'),row('5','2024-06-02','2024-06-01'),
    row('p','2026-01-09','2026-01-08',{product_id:'b',product_name:'THE BARBER SHOP'}),
    row('c','2026-10-02',undefined,{canceled:1}),row('r','2026-10-02',undefined,{accepted:0})];
  for (const [period,played,sold] of [
    ['Mes',[1,0],[0,1]], ['Año',[1,2],[2,1]], ['Últimos 6 meses',[1,1],[1,1]], ['Últimos 12 meses',[2,2],[2,2]], ['Todo',[3,2],[3,2]],
  ]) {
    const r=report(rows,period,'Recoleta');
    assert.deepEqual(r.clients.weekendCounts,[{weekend:played[0],weekday:played[1]},{weekend:sold[0],weekday:sold[1]}],period);
    const html=render(r);
    assert.ok(html.includes('Vie a dom: '+played[0]),period);
    assert.ok(html.includes('Lun a jue: '+played[1]),period);
  }
  assert.deepEqual(report(rows,'Año','Palermo').clients.weekendCounts,[{weekend:1,weekday:0},{weekend:0,weekday:1}]);
});

test('clients default to six months with inclusive boundaries across years',()=>{
  const rows=[row('before','2025-07-31'),row('first','2025-08-01'),row('last','2026-01-31'),row('after','2026-02-01')];
  const build=clientPeriod=>buildDashboardReport({rows,products,runs:[],query:{month:'2026-01',clientPeriod},now:new Date('2026-01-31T15:00:00Z')});
  const initial=build();
  assert.equal(initial.filters.clientPeriod,'Últimos 6 meses');
  assert.equal(initial.filters.roomPeriod,'Mes');
  assert.equal(initial.clients.weekendCounts[0].weekend+initial.clients.weekendCounts[0].weekday,2);
  assert.deepEqual(initial.clients,build('Últimos 6 meses').clients);
  assert.match(render(initial),/reservas confirmadas · últimos 6 meses hasta/);
  assert.equal(build('invalid').filters.clientPeriod,'Últimos 6 meses');
});

test('counts are never reconstructed from rounded percentages',()=>{
  const rows=Array.from({length:101},(_,i)=>row(String(i),i<50?'2026-10-02':'2026-10-05'));
  const r=report(rows,'Año'),html=render(r);
  assert.deepEqual(r.clients.weekend,[50,50]);
  assert.match(html,/Vie a dom: 50/);
  assert.match(html,/Lun a jue: 51/);
});

test('an empty period shows zero counts without inventing a 100% weekday share',()=>{
  const html=render(report([],'Año'));
  assert.match(html,/Vie a dom: 0/);
  assert.match(html,/Lun a jue: 0/);
  assert.match(html,/Semana —/);
  assert.doesNotMatch(html,/Semana 100%/);
});

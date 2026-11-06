import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as reportModule from '../app/lib/dashboard/report.mjs';
import { dashboardReportForUser } from '../app/lib/dashboardAccess.js';

const require = createRequire(import.meta.url);
const { transformSync, loadBindings } = require('next/dist/build/swc');
await loadBindings();
const cache = new Map();
function load(filename) {
  if (cache.has(filename)) return cache.get(filename);
  const exports = {};
  cache.set(filename, exports);
  const { code } = transformSync(readFileSync(filename, 'utf8'), {
    filename,
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } },
    module: { type: 'commonjs' },
  });
  runInNewContext(code, { exports, require: id => {
    if (id.endsWith('.scss')) return {};
    if (id === 'next/navigation') return { useRouter: () => ({ replace() {}, refresh() {} }) };
    if (id.endsWith('/useDashboardRealtime')) return { useDashboardRealtime() {} };
    if (id === '@/app/dashboard/actions') return {};
    if (id === '@/app/lib/dashboard/report.mjs') return reportModule;
    if (!id.startsWith('.') && !id.startsWith('@/')) return require(id);
    const base = id.startsWith('@/') ? resolve(id.slice(2)) : resolve(dirname(filename), id);
    const target = [base, base+'.jsx', base+'.js', resolve(base, 'index.js')].find(path => existsSync(path) && /\.[jm]?[jt]sx?$/.test(path));
    assert.ok(target, id);
    return load(target);
  }});
  return exports;
}

const { Dashboard } = load(resolve('app/dashboard/sections/Dashboard/Dashboard.jsx'));
const { DashboardDailySummary } = load(resolve('app/dashboard/sections/DashboardSummary/DashboardDailySummary.jsx'));
const report = reportModule.buildDashboardReport({
  rows: [{ booking_number:'1', product_id:'a', product_name:'EL OTRO LADO', creation_time_utc:'2026-10-01 12:00:00.000', start_time_utc:'2026-10-01 22:00:00.000', participants_count:4, accepted:1, canceled:0, no_show:0, total_gross:'121.00', total_paid:'50.00', currency:'ARS' }],
  products: [{product_id:'a', product_name:'EL OTRO LADO', venue_id:null}],
  runs: [{range_start_utc:'2026-10-01 03:00:00.000',range_end_utc:'2026-11-01 03:00:00.000'}],
  now: new Date('2026-10-23T15:00:00Z'),
});
const staff = dashboardReportForUser(report, 'jhonatan@staff.com');

test('staff renders every dashboard section, chart and control while omitting billing', () => {
  const html = renderToStaticMarkup(createElement(Dashboard, {report:staff,canViewBilling:false}));
  for (const id of ['resumen','reservas','anual','sedes','juegos','eventos','clientes','precios']) {
    assert.ok(html.includes(`id="${id}"`), id);
    assert.ok(html.includes(`href="#${id}"`), id+' navigation');
  }
  for (const label of ['Vista de resumen','Por día','Período por juego','Período de clientes','Editar objetivo','Vendidas por semana','Reservas vs. vendidas','OCUPACIÓN','Promociones','Pax promedio']) {
    assert.ok(html.includes(label), label);
  }
  assert.doesNotMatch(html, /Facturación|Efectivo|Fiscal|IVA a pagar|Ticket promedio/);
  const admin = renderToStaticMarkup(createElement(Dashboard, {report,canViewBilling:true}));
  for (const label of ['Facturación','Efectivo','Fiscal','IVA a pagar','Ticket promedio']) assert.ok(admin.includes(label),label);
});

test('daily summary preserves reservations, sales and pax without billing columns', () => {
  const html = renderToStaticMarkup(createElement(DashboardDailySummary, {data:staff.dailySummaries[0],canViewBilling:false}));
  for (const label of ['Reservas del día','Canceladas','EL OTRO LADO','Ventas','Pax promedio']) assert.ok(html.includes(label),label);
  assert.doesNotMatch(html,/Facturación/);
  const admin = renderToStaticMarkup(createElement(DashboardDailySummary, {data:report.dailySummaries[0]}));
  assert.match(admin,/Facturación/);
});

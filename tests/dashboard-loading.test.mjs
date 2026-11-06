import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { createElement } from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import { PassThrough } from 'node:stream';

const require = createRequire(import.meta.url);
const { transform, loadBindings } = require('next/dist/build/swc');
await loadBindings();
const source = await readFile(new URL('../app/dashboard/page.jsx', import.meta.url), 'utf8');
const { code } = await transform(source, {
  filename: 'page.jsx',
  jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } },
  module: { type: 'commonjs' },
});

function page(user, loadDashboardReport) {
  const exports = {};
  const mocks = {
    '@/app/lib/dashboardAccess': { canViewDashboardBilling: () => true, dashboardReportForUser: report => report },
    './sections': { Dashboard: () => createElement('p', null, 'REPORT_READY') },
    './DashboardLogin/DashboardLogin': { DashboardLogin: () => createElement('p', null, 'LOGIN') },
    './DashboardLogin/DashboardSessionBar': { DashboardSessionBar: () => createElement('p', null, 'SESSION_READY') },
    '@/app/lib/dashboardSession': { getDashboardUser: async () => user },
    '@/app/lib/dashboard/loadReport': { loadDashboardReport },
    './loading': { default: () => createElement('p', null, 'REPORT_LOADING'), __esModule: true },
    './dashboardBase.scss': {},
  };
  runInNewContext(code, { exports, require: id => id in mocks ? mocks[id] : require(id) });
  return exports.default;
}

test('authenticated shell streams before a slow report finishes', async () => {
  let finish;
  const report = new Promise(resolve => { finish = resolve; });
  const Page = page({ email: 'admin@example.com' }, () => report);
  const element = await Page({ searchParams: Promise.resolve({}) });
  let html = '';
  const output = new PassThrough();
  output.on('data', chunk => { html += chunk; });
  const ended = new Promise(resolve => output.on('end', resolve));
  let stream;
  await new Promise((resolve, reject) => {
    stream = renderToPipeableStream(element, {
      onShellReady() { stream.pipe(output); resolve(); },
      onError: reject,
    });
  });
  try {
    assert.match(html, /SESSION_READY/);
    assert.match(html, /REPORT_LOADING/);
    assert.doesNotMatch(html, /REPORT_READY/);
  } finally { finish({}); }
  await ended;
  assert.match(html, /REPORT_READY/);
});

test('unauthenticated visitors never load the report', async () => {
  let calls = 0;
  const Page = page(null, () => { calls++; throw Error('Unauthorized report'); });
  const element = await Page({ searchParams: Promise.resolve({}) });
  const { renderToStaticMarkup } = require('react-dom/server');
  assert.match(renderToStaticMarkup(element), /LOGIN/);
  assert.equal(calls, 0);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import * as model from '../app/lib/siteContentModel.mjs';
import * as repository from '../app/lib/siteContentRepository.mjs';
import * as pricing from '../app/lib/bookingPricing.mjs';
import * as popupModel from '../app/lib/popupConfig.js';
import * as venueDetails from '../app/lib/venueDetails.js';
import * as faqSchema from '../app/lib/faqSchema.js';

const plain = value => JSON.parse(JSON.stringify(value));
async function load(file, mocks, globals = {}) {
  const context = createContext({ Response, Request, URL, process: { env: { LOCAL_SQL_MODE: 'true' } }, console: { error() {}, warn() {} }, ...globals });
  const targetModule = new SourceTextModule(await readFile(new URL(file, import.meta.url), 'utf8'), { context });
  await targetModule.link(async name => {
    const values = name === 'react' ? {cache: fn => fn} : name === './venueDetails' ? venueDetails : name === './faqSchema' ? faqSchema : mocks[name];
    assert.ok(values, 'Unexpected import: ' + name);
    const dependency = new SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    }, { context });
    await dependency.link(() => {}); await dependency.evaluate();
    return dependency;
  });
  await targetModule.evaluate();
  return targetModule.namespace;
}
const forbidden = () => { throw Error('Unexpected storage access'); };

test('activation is private, explicit and off by default; money never leaks SQL decimal text to consumers', () => {
  const previous = process.env.SITE_CONTENT_MYSQL_ENABLED;
  try {
    for (const flag of [undefined, '', 'false', '1', 'TRUE']) {
      if (flag === undefined) delete process.env.SITE_CONTENT_MYSQL_ENABLED;
      else process.env.SITE_CONTENT_MYSQL_ENABLED = flag;
      assert.equal(model.getSiteContentBackend(), 'firestore');
    }
    process.env.SITE_CONTENT_MYSQL_ENABLED = 'true';
    assert.equal(model.getSiteContentBackend(), 'mysql');
  } finally {
    if (previous === undefined) delete process.env.SITE_CONTENT_MYSQL_ENABLED;
    else process.env.SITE_CONTENT_MYSQL_ENABLED = previous;
  }
  assert.equal(model.moneyNumber('35000.00'), 35000);
  assert.equal(model.moneyNumber('35000.15'), 35000.15);
  assert.equal(model.moneyDecimal(0.01), '0.01');
  for (const value of [null, true, -1, 0, NaN, Infinity, '35.000,00', '35000.001', '1e4', 1e-7]) {
    assert.throws(() => model.moneyDecimal(value), /INVALID_AMOUNT/);
  }
  assert.equal(pricing.parsePriceAmount(35000.15), 35000.15);
  assert.equal(pricing.multiplyPrice(35000.15, 3), 105000.45);
  assert.equal(pricing.estimateBookingPrice([{ cantidad: '3 Personas', precio: 35000.15 }], 3, { code: 'SOLO_EFECTIVO', perPerson: 3000.1 }).cashTotal, 96000.15);
});

test('price write policy permits Lucas, Emi and Macarena and excludes other employees and partners', () => {
  for (const email of ['luksariel.lr@gmail.com', 'emilianotaffarel50@gmail.com', 'gamehouse@admin.com', 'one@dev.com']) assert.equal(model.canManagePrices({ uid: 'authenticated-user', email }), true);
  for (const email of ['flucero.gamehouse@gmail.com', 'eventos@gamehouseba.com', 'ivan.gamehouse1022@gmail.com', 'one@staff.com', 'one@example.com', undefined]) assert.equal(model.canManagePrices({ uid: 'authenticated-user', email }), false);
  for (const identity of [undefined, null, {}, { email: 'gamehouse@admin.com' }, { uid: '' }, { uid: 123 }]) assert.equal(model.canManagePrices(identity), false);
  for (const value of [{ id: '../x', precio: 1 }, { id: 'a/b', precio: 1 }, { id: 'a', precio: 2, cantidad: 'other' }, { id: '', precio: 1 }]) assert.throws(() => model.validatePriceUpdate(value));
});

test('SQL selection never touches Firestore and a SQL outage cannot silently fall back', async () => {
  const db = {}, calls = [];
  const source = await load('../app/lib/siteContentServer.js', {
    'server-only': {}, '@/app/lib/firebaseAdmin': { getAdminDb: forbidden },
    'firebase-admin/firestore': { FieldValue: {} },
    './dashboard/database.mjs': { getDashboardDatabasePool: () => db },
    './siteContentModel.mjs': { ...model, getSiteContentBackend: () => 'mysql' },
    './siteContentRepository.mjs': {
      ...repository, getSqlSiteRevision: async actual => { assert.equal(actual, db); return '7'; },
      listSqlPrices: async () => { throw Error('SQL unavailable'); },
      readSqlCashDiscount: async () => null, readSqlPopup: async () => null,
      updateSqlPrice: async (...args) => calls.push(args), writeSqlPopup: async (...args) => calls.push(args),
    },
  });
  assert.deepEqual(plain(await source.getSiteContentContext()), { backend: 'mysql', revision: '7' });
  await assert.rejects(source.readSitePrices(), /SQL unavailable/);
  await source.updateSitePrice('existing', 35000.15);
  await source.saveSitePopup({ enabled: false });
  assert.equal(calls[0][0], db);
  assert.equal(calls[0][2], 35000.15);
  assert.equal(calls.length, 2);
});

test('separate workers observe the shared committed revision even without sharing in-memory invalidation', async () => {
  const state = { backend: 'mysql', revision: '1', price: 35000 };
  const reads = [];
  async function worker() {
    return load('../app/lib/publicPrices.js', {
      'server-only': {},
      './bookeoCashDiscount': { readBookeoCashDiscount: forbidden },
      'next/cache': { unstable_cache: (fn, key) => {
        const entries = new Map();
        return async (...args) => {
          const cacheKey = JSON.stringify([key, args]);
          if (!entries.has(cacheKey)) entries.set(cacheKey, await fn(...args));
          return entries.get(cacheKey);
        };
      } },
      './siteContentServer': {
        getSiteContentContext: async () => ({ backend: state.backend, revision: state.revision }),
        readSitePrices: async backend => { reads.push(backend); return [{ cantidad: '4 Personas', precio: state.price }]; },
        readSiteCashDiscount: async () => null,
      },
    });
  }
  const a = await worker(), b = await worker();
  assert.equal((await a.getCachedPublicPrices())[0].precio, 35000);
  assert.equal((await b.getCachedPublicPrices())[0].precio, 35000);
  state.price = 37000.15; state.revision = '2';
  assert.equal((await a.getCachedPublicPrices())[0].precio, 37000.15);
  assert.equal((await b.getCachedPublicPrices())[0].precio, 37000.15);
  state.backend = 'firestore'; state.revision = 'legacy'; state.price = 38000;
  assert.equal((await a.getCachedPublicPrices())[0].precio, 38000);
  assert.deepEqual(reads, ['mysql', 'mysql', 'mysql', 'mysql', 'firestore']);
});

async function pricesRoute({ email = 'luksariel.lr@gmail.com', uid = 'authenticated-user', revoked = false, paused = false, write = async () => {}, read = async () => [] } = {}) {
  const events = [];
  const route = await load('../app/api/admin/prices/route.js', {
    'next/cache': { revalidateTag: (...args) => events.push(args) },
    '@/app/lib/firebaseAdmin': { getAdminAuth: () => ({ verifyIdToken: async (_token, checkRevoked) => {
      assert.equal(checkRevoked, true);
      if (revoked) throw Error('revoked');
      return { uid, email };
    } }) },
    '@/app/lib/siteContentModel.mjs': { ...model, isSiteContentWritePaused: () => paused },
    '@/app/lib/siteContentServer': { getSiteContentContext: async () => ({ backend: 'mysql' }), readSitePrices: read, updateSitePrice: write },
    '@/app/lib/publicPrices': { PUBLIC_PRICES_TAG: 'public-prices' },
  });
  return { route, events };
}
const request = (body, authenticated = true) => new Request('http://test/api/admin/prices', {
  method: 'PUT', headers: { ...(authenticated ? { Authorization: 'Bearer fixture' } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
test('admin prices rejects unauthenticated, revoked and unauthorized accounts for reads and writes', async () => {
  for (const options of [{ uid: '' }, { revoked: true }]) {
    const { route } = await pricesRoute({ ...options, write: forbidden });
    assert.equal((await route.PUT(request({ id: 'a', precio: 35000 }))).status, options.revoked ? 401 : 403);
  }
  const { route } = await pricesRoute({ email: 'other@example.com', read: async () => [{ id: 'a', cantidad: '4 Personas', precio: 35000 }] });
  assert.equal((await route.PUT(request({}, false))).status, 401);
  assert.equal((await route.GET(request({}))).status, 403);
  for (const email of ['luksariel.lr@gmail.com', 'emilianotaffarel50@gmail.com', 'gamehouse@admin.com', 'one@dev.com']) {
    let writes = 0;
    const authorized = await pricesRoute({ email, write: async () => { writes++; } });
    assert.equal((await authorized.route.PUT(request({ id: 'a', precio: 35000 }))).status, 200); assert.equal(writes, 1);
  }
  for (const email of ['ivan.gamehouse1022@gmail.com', 'flucero.gamehouse@gmail.com', 'eventos@gamehouseba.com']) {
    const denied = await pricesRoute({ email, write: forbidden, read: forbidden });
    assert.equal((await denied.route.PUT(request({ id: 'a', precio: 35000 }))).status, 403);
    assert.equal((await denied.route.GET(request({}))).status, 403);
  }
});
test('price writes validate payloads, return missing rows correctly and invalidate only after a successful write', async () => {
  let saved;
  const { route, events } = await pricesRoute({ write: async (...args) => { assert.equal(events.length, 0); saved = args; } });
  assert.equal((await route.PUT(request({ id: 'a', precio: 35000.15 }))).status, 200);
  assert.deepEqual(saved, ['a', 35000.15]);
  assert.deepEqual(plain(events), [['public-prices', { expire: 0 }]]);
  const invalid = await pricesRoute({ write: forbidden });
  assert.equal((await invalid.route.PUT(request({ id: 'a', precio: -1 }))).status, 400);
  assert.equal(invalid.events.length, 0);
  const missing = await pricesRoute({ write: async () => { throw new model.SiteContentError('PRICE_NOT_FOUND'); } });
  assert.equal((await missing.route.PUT(request({ id: 'a', precio: 1 }))).status, 404);
  assert.equal(missing.events.length, 0);
  const unavailable = await pricesRoute({ write: async () => { throw Error('SQL unavailable'); } });
  assert.equal((await unavailable.route.PUT(request({ id: 'a', precio: 1 }))).status, 503);
  assert.equal(unavailable.events.length, 0);
});

test('the cutover write pause rejects price edits before storage while reads remain available', async () => {
  const { route, events } = await pricesRoute({ paused: true, write: forbidden });
  assert.equal((await route.PUT(request({ id: 'a', precio: 35000 }))).status, 503);
  assert.equal((await route.GET(request({}))).status, 200);
  assert.equal(events.length, 0);
});

test('a SQL discount read failure fails the public response rather than silently dropping the discount', async () => {
  const route = await load('../app/api/prices/route.js', {
    '@/app/lib/siteContentModel.mjs': { getSiteContentBackend: () => 'mysql' },
    '@/app/lib/publicPrices': { getCachedPublicPrices: async () => [], getCachedPublicCashDiscount: async () => { throw Error('SQL failed'); } },
  });
  const response = await route.GET();
  assert.equal(response.status, 500);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});

test('SQL writes commit data and revision together, rollback missing prices and always release the connection', async () => {
  async function exercise(exists) {
    const calls = [];
    const connection = {
      beginTransaction: async () => calls.push('begin'), commit: async () => calls.push('commit'),
      rollback: async () => calls.push('rollback'), release: () => calls.push('release'),
      execute: async (sql, values) => {
        calls.push([sql, values]);
        if (sql.includes('SELECT imported_at_utc')) return [[{ imported_at_utc: 'ready' }]];
        if (sql.startsWith('SELECT id')) return [exists ? [{ id: 'a' }] : []];
        return [{ affectedRows: 1 }];
      },
    };
    const operation = repository.updateSqlPrice({ getConnection: async () => connection }, 'a', 35000.15);
    if (!exists) await assert.rejects(operation, /PRICE_NOT_FOUND/);
    else await operation;
    return calls;
  }
  const success = await exercise(true), failed = await exercise(false);
  const update = success.find(value => Array.isArray(value) && value[0].startsWith('UPDATE site_prices'));
  assert.equal(update[1][0], '35000.15');
  assert.deepEqual(success.slice(-2), ['commit', 'release']);
  assert.ok(success.some(value => Array.isArray(value) && value[0].includes('revision=revision+1')));
  assert.deepEqual(failed.slice(-2), ['rollback', 'release']);
  assert.ok(!failed.some(value => Array.isArray(value) && value[0].includes('revision=revision+1')));
});

test('checkout receives the exact decimal total and rejects a manipulated amount without sending anything', async () => {
  const sent = [];
  const route = await load('../app/api/create-preference/route.js', {
    crypto: { randomUUID: () => 'fixture' },
    mercadopago: { MercadoPagoConfig: class {}, Preference: class { async create({ body }) { sent.push(body); return { init_point: 'https://checkout.example/test' }; } } },
    '@/app/lib/publicPrices': { getCachedPublicPrices: async () => [{ cantidad: '3 Personas', precio: 35000.15 }] },
    '@/app/lib/bookingPricing.mjs': pricing,
  }, { process: { env: { MP_ACCESS_TOKEN: 'fixture-only', MP_CHECKOUT_MODE: 'production' } } });
  const body = { price: 105000.45, selectedPlayers: 3, nombreCliente: 'Cliente', apellidoCliente: 'Prueba', emailCliente: 'buyer@example.com', telefonoCliente: '1112345678', direccionCliente: 'Calle 123', nombreDestinatario: 'Persona', emailDestinatario: 'recipient@example.com', fechaDeEntrega: '2026-12-01' };
  const makeRequest = value => ({ url: 'https://example.com/api/create-preference', json: async () => value });
  assert.equal((await route.POST(makeRequest(body))).status, 200);
  assert.equal(sent[0].items[0].unit_price, 105000.45);
  assert.equal((await route.POST(makeRequest({ ...body, price: 3500015 }))).status, 400);
  assert.equal(sent.length, 1);
});

test('SEO reads the same numeric prices as checkout and never publishes fallback prices after a SQL failure', async () => {
  let fail = false, dynamicCalls = 0;
  const seo = await load('../app/lib/seo.js', {
    './routes': { defaultLocale: 'es', locales: ['es', 'en'], getLocalizedPathname: path => path },
    './publicPrices': { getPublicPricesForRender: async () => fail ? [] : [{ cantidad: '3 Personas', precio: 35000.15 }] },
    './siteContentModel.mjs': { getSiteContentBackend: () => 'mysql' },
    './bookingPricing.mjs': pricing,
    'next/server': { connection: async () => dynamicCalls++ },
    './siteIndexing.mjs': { getSiteIndexingMetadata: () => ({}) },
  }, { process: { env: {} } });
  const input = { roomKey: 'laGranEstafa', room: { title: 'Sala', description: 'Prueba' }, fallbackPrices: [{ cantidad: '3 Personas', precio: 99 }] };
  assert.equal((await seo.buildRoomProductJsonLd(input)).offers.lowPrice, 35000.15);
  fail = true;
  assert.equal((await seo.buildRoomProductJsonLd(input)).offers, undefined);
  assert.equal(dynamicCalls, 2);
});

test('popup cache follows shared revisions and missing SQL initialization cannot become a cached default', async () => {
  let revision = '1', enabled = false, notReady = false;
  const cachedEntries = new Map();
  const popup = await load('../app/lib/popupConfigServer.js', {
    'server-only': {},
    'next/cache': { unstable_cache: fn => async (...args) => {
      const key = JSON.stringify(args);
      if (!cachedEntries.has(key)) cachedEntries.set(key, await fn(...args));
      return cachedEntries.get(key);
    } },
    './popupConfig': popupModel,
    './siteContentServer': {
      getSiteContentContext: async () => { if (notReady) throw Error('not imported'); return { backend: 'mysql', revision }; },
      readSitePopup: async () => ({ ...popupModel.DEFAULT_POPUP_CONFIG, enabled }),
      saveSitePopup: forbidden,
    },
  });
  assert.equal((await popup.getCachedPopupConfig()).variants[0].enabled, false);
  revision = '2'; enabled = true;
  assert.equal((await popup.getCachedPopupConfig()).variants[0].enabled, true);
  notReady = true;
  await assert.rejects(popup.readPopupConfig(), /not imported/);
  await assert.rejects(popup.getCachedPopupConfig(), /not imported/);
});

test('popup API keeps its own permissions and records the authenticated editor rather than supplied metadata', async () => {
  let email = 'other@example.com', saved, paused = false;
  const tags = [];
  const route = await load('../app/api/admin/popup/route.js', {
    'next/cache': { revalidateTag: (...args) => tags.push(args) },
    '@/app/lib/firebaseAdmin': { getAdminAuth: () => ({ verifyIdToken: async () => ({ email, uid: 'trusted-editor' }) }) },
    '@/app/lib/popupConfig': popupModel,
    '@/app/lib/siteContentModel.mjs': { isSiteContentWritePaused: () => paused },
    '@/app/lib/popupConfigServer': { POPUP_CACHE_TAG: 'popup', readPopupConfig: async () => popupModel.DEFAULT_POPUP_CONFIG, writePopupConfig: async config => { saved = config; } },
  });
  const body = { ...popupModel.DEFAULT_POPUP_CONFIG, enabled: true, updatedBy: 'untrusted-editor' };
  assert.equal((await route.PUT(request(body))).status, 403);
  assert.equal(saved, undefined);
  email = 'flucero.gamehouse@gmail.com';
  assert.equal((await route.PUT(request(body))).status, 200);
  assert.equal(saved.updatedBy, 'trusted-editor');
  assert.equal(saved.variants[0].enabled, true);
  assert.deepEqual(plain(tags), [['popup', { expire: 0 }]]);
  paused = true;
  assert.equal((await route.PUT(request({ ...body, enabled: false }))).status, 503);
  assert.equal(saved.variants[0].enabled, true);
  assert.equal(tags.length, 1);
});

test('public popup evaluates schedules on every request using the same cached settings', async () => {
  const settings = popupModel.createDefaultPopupSettings();
  settings.variants[0] = { ...settings.variants[0], enabled: true, startsAt: '2026-12-03T15:00:00Z', endsAt: '2026-12-03T16:00:00Z', delaySeconds: 3 };
  let now = Date.parse('2026-12-03T14:59:59Z');
  const route = await load('../app/api/popup/route.js', {
    '@/app/lib/popupConfigServer': { getCachedPopupConfig: async () => settings },
    '@/app/lib/popupConfig': { selectActivePopup: value => popupModel.selectActivePopup(value, now) },
  });
  assert.equal((await (await route.GET()).json()).enabled, false);
  now += 1000;
  const active = await route.GET();
  assert.equal(active.headers.get('Cache-Control'), 'no-store');
  assert.equal((await active.json()).delaySeconds, 3);
  now = Date.parse('2026-12-03T16:00:00Z');
  assert.equal((await (await route.GET()).json()).enabled, false);
});

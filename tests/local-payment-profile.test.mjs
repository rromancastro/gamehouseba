import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import * as crypto from 'node:crypto';
import { paymentTestEnvironment } from '../scripts/local-payment-test-env.mjs';
import { isBlockedLocalRequest } from '../scripts/local-sql-network-guard.mjs';

const base = { LOCAL_SQL_MODE: 'true', NODE_ENV: 'development', MYSQL_HOST: '127.0.0.1', MYSQL_DATABASE: 'gamehouse_local_sql', DOCUMENT_STORE_BACKEND: 'mysql' };
const environment = paymentTestEnvironment(base, { MP_TEST_ACCESS_TOKEN: 'test-only' });

test('payment test environment never falls back to production credentials or a production database', () => {
    assert.throws(() => paymentTestEnvironment({ ...base, MP_ACCESS_TOKEN: 'production' }, {}), /MISSING_PAYMENT_TEST_CREDENTIALS/);
    assert.throws(() => paymentTestEnvironment({ ...base, MYSQL_DATABASE: 'gamehouse_dashboard' }, { MP_TEST_ACCESS_TOKEN: 'test' }), /ISOLATED_SQL/);
    assert.equal(environment.MP_ACCESS_TOKEN, 'test-only'); assert.equal(environment.MP_CHECKOUT_MODE, 'test');
    assert.equal(environment.BOOKING_DEPOSITS_ENABLED, 'true');
});

test('network guard only allows the test-token preference POST and still blocks every Bookeo write', () => {
    const options = { method: 'POST', headers: { Authorization: 'Bearer test-only' } };
    assert.equal(isBlockedLocalRequest('https://api.mercadopago.com/checkout/preferences', options, environment), false);
    for (const url of ['https://api.bookeo.com/v2/holds', 'https://api.bookeo.com/v2/bookings', 'https://api.mercadopago.com/v1/payments', 'https://api.mercadopago.com/v1/payments/123/refunds']) {
        assert.equal(isBlockedLocalRequest(url, options, environment), true);
    }
    assert.equal(isBlockedLocalRequest('https://api.mercadopago.com/checkout/preferences', { ...options, headers: { Authorization: 'Bearer production' } }, environment), true);
    assert.equal(isBlockedLocalRequest('https://api.mercadopago.com/checkout/preferences', options, { ...environment, LOCAL_BOOKING_PAYMENT_TEST: 'false' }), true);
    assert.equal(isBlockedLocalRequest('https://firestore.googleapis.com/v1/test', {}, environment), true);
});

async function adapter(env) {
    const records = new Map(), calls = [];
    const context = createContext({ process: { env }, console });
    const db = { kind: 'mysql', collection: () => ({ doc: (id) => ({ id }) }),
        runTransaction: (run) => run({ get: async (ref) => ({ exists: records.has(ref.id), data: () => records.get(ref.id) }), set: (ref, value) => records.set(ref.id, value) }) };
    const mocks = { 'node:crypto': crypto, '@/app/lib/firebaseAdmin': { getAdminDb: () => db },
        '@/app/lib/bookeoClient': { requestBookeo: async (path, options) => { calls.push({ path, ...options }); return { data: [] }; } } };
    const targetModule = new SourceTextModule(await readFile(new URL('../app/lib/bookingDepositBookeo.js', import.meta.url), 'utf8'), { context });
    await targetModule.link(async (name) => {
        const values = mocks[name]; assert.ok(values, name);
        const dep = new SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context });
        await dep.link(() => {}); await dep.evaluate(); return dep;
    });
    await targetModule.evaluate(); return { api: targetModule.namespace, records, calls };
}

test('local Bookeo adapter only reads real availability and stores simulated bookings in local SQL', async () => {
    const { api, calls, records } = await adapter(environment);
    await api.requestDepositBookeo('/availability/matchingslots', { method: 'POST', body: { productId: 'room', startTime: '2026-11-28T20:00:00-03:00', endTime: '2026-11-28T21:00:00-03:00' } });
    assert.equal(calls.length, 1); assert.equal(calls[0].path, '/availability/slots'); assert.equal(calls[0].method, undefined);
    const hold = await api.requestDepositBookeo('/holds', { method: 'POST' }); assert.match(hold.id, /^local-hold-/);
    const body = { externalRef: 'booking-deposit-' + crypto.randomUUID(), startTime: '2026-11-28T20:00:00-03:00' };
    const first = await api.requestDepositBookeo('/bookings', { method: 'POST', body });
    const again = await api.requestDepositBookeo('/bookings', { method: 'POST', body });
    assert.match(first.bookingNumber, /^TEST-/); assert.equal(first.bookingNumber, again.bookingNumber);
    assert.equal(records.size, 1); assert.equal(calls.length, 1);
});

test('simulator refuses production and cannot be enabled with only its feature flag', async () => {
    for (const changes of [{ NODE_ENV: 'production' }, { MYSQL_DATABASE: 'gamehouse_dashboard' }, { LOCAL_SQL_MODE: 'false' }, { DOCUMENT_STORE_BACKEND: 'firestore' }]) {
        const { api, calls } = await adapter({ ...environment, ...changes });
        await assert.rejects(api.requestDepositBookeo('/holds', { method: 'POST' }), /SQL local aislada/);
        assert.equal(calls.length, 0);
    }
});

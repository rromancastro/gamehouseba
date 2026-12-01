import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { checkBookingDeposits, validateBookingDepositEnvironment, inspectPaymentMethods,
    bookingDepositCheckError } from '../scripts/check-booking-deposits.mjs';

const environment = () => ({ BOOKING_DEPOSITS_ENABLED: 'true', BOOKING_DEPOSIT_AMOUNT_ARS: '3',
    BOOKING_DEPOSIT_CHECKOUT_MODE: 'production', LOCAL_SQL_MODE: 'false', LOCAL_BOOKING_PAYMENT_TEST: 'false',
    DOCUMENT_STORE_BACKEND: 'mysql', SITE_CONTENT_MYSQL_ENABLED: 'true', NEXT_PUBLIC_SITE_URL: 'https://gamehouseba.com',
    BOOKEO_API_KEY: 'fixture-bookeo-key', BOOKEO_SECRET_KEY: 'fixture-bookeo-secret', MP_ACCESS_TOKEN: 'APP_USR-fixture-mp-token' });
const permissions = ['bookings_rw_own', 'availability_r', 'payments_rw_own'];
const methods = [{ id: 'visa', payment_type_id: 'credit_card', status: 'active', min_allowed_amount: 3, max_allowed_amount: 100_000 },
    { id: 'prepaid', payment_type_id: 'prepaid_card', status: 'active', min_allowed_amount: 1, max_allowed_amount: 100_000 }];

function fixture(respond = (index) => Response.json(index === 0 ? { permissions } : methods)) {
    const calls = [], reads = [];
    const db = { collection: name => { assert.equal(name, 'booking-deposits'); return { doc: id => {
        assert.equal(id, 'readiness-check'); return { get: async () => {
            reads.push(id); return { exists: false, data: () => { throw Error('Document data must not be inspected'); } };
        } };
    } }; } };
    const fetchImpl = async (url, options) => {
        const index = calls.length; calls.push({ url, options });
        assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'error'); assert.equal(options.body, undefined);
        return respond(index, url, options);
    };
    return { db, fetchImpl, calls, reads };
}

test('preflight only reads SQL and performs exactly one sequential GET per provider without exposing secrets', async () => {
    const app = fixture(); const env = environment();
    const result = await checkBookingDeposits({ env, ...app });
    assert.equal(result.ok, true); assert.equal(result.readOnly, true); assert.equal(result.amountARS, 3);
    assert.deepEqual(app.reads, ['readiness-check']);
    assert.deepEqual(app.calls.map(call => call.url), ['https://api.bookeo.com/v2/settings/apikeyinfo', 'https://api.mercadopago.com/v1/payment_methods']);
    assert.equal(app.calls[0].options.headers['X-Bookeo-apiKey'], env.BOOKEO_API_KEY);
    assert.equal(app.calls[1].options.headers.Authorization, `Bearer ${env.MP_ACCESS_TOKEN}`);
    for (const secret of [env.BOOKEO_API_KEY, env.BOOKEO_SECRET_KEY, env.MP_ACCESS_TOKEN]) assert.equal(JSON.stringify(result).includes(secret), false);
    assert.equal(result.mercadoPago.methods.find(method => method.id === 'visa').minimumARS, 3);
});

test('invalid production flags, amount, SQL backend, URLs or credentials fail before any reads or calls', async () => {
    for (const overrides of [{ BOOKING_DEPOSITS_ENABLED: 'false' }, { BOOKING_DEPOSIT_AMOUNT_ARS: '0' },
        { BOOKING_DEPOSIT_AMOUNT_ARS: '1.5' }, { BOOKING_DEPOSIT_CHECKOUT_MODE: 'test' }, { LOCAL_SQL_MODE: 'true' },
        { LOCAL_BOOKING_PAYMENT_TEST: 'true' }, { DOCUMENT_STORE_BACKEND: 'firestore' }, { SITE_CONTENT_MYSQL_ENABLED: 'false' },
        { NEXT_PUBLIC_SITE_URL: '' }, { NEXT_PUBLIC_SITE_URL: 'http://gamehouseba.com' },
        { NEXT_PUBLIC_SITE_URL: 'https://localhost' }, { NEXT_PUBLIC_SITE_URL: 'https://127.0.0.1' },
        { NEXT_PUBLIC_SITE_URL: 'https://10.0.0.5' }, { NEXT_PUBLIC_SITE_URL: 'https://[::1]' },
        { NEXT_PUBLIC_SITE_URL: 'https://user:password@gamehouseba.com' }, { BOOKEO_API_KEY: '' },
        { BOOKEO_SECRET_KEY: '' }, { MP_ACCESS_TOKEN: '' }, { MP_ACCESS_TOKEN: 'TEST-fixture' }]) {
        const app = fixture();
        await assert.rejects(checkBookingDeposits({ ...app, env: { ...environment(), ...overrides } }));
        assert.equal(app.calls.length, 0); assert.equal(app.reads.length, 0);
    }
    assert.equal(validateBookingDepositEnvironment({ ...environment(), BOOKING_DEPOSIT_SITE_URL: 'https://pagos.gamehouseba.com/es' }).siteUrl,
        'https://pagos.gamehouseba.com');
});

test('a SQL failure never falls back to Firestore or contacts either provider', async () => {
    const app = fixture();
    app.db.collection = () => ({ doc: () => ({ get: async () => { throw Object.assign(Error('SQL not ready'), { code: 'DATA_STORE_NOT_READY' }); } }) });
    await assert.rejects(checkBookingDeposits({ ...app, env: environment() }), { code: 'DATA_STORE_NOT_READY' });
    assert.equal(app.calls.length, 0);
});

test('missing Bookeo scopes stop before Mercado Pago; broader write scopes are accepted', async () => {
    for (const missing of permissions) {
        const app = fixture(() => Response.json({ permissions: permissions.filter(permission => permission !== missing) }));
        await assert.rejects(checkBookingDeposits({ ...app, env: environment() }), /Bookeo necesita permisos/);
        assert.equal(app.calls.length, 1);
    }
    const app = fixture(index => Response.json(index === 0 ? { permissions: ['bookings_rwd_all', 'availability_r', 'payments_rw_all'] } : methods));
    assert.equal((await checkBookingDeposits({ ...app, env: environment() })).ok, true);
});

test('provider 429 stops immediately, preserves Retry-After, and never retries or leaks response data', async () => {
    for (const throttledIndex of [0, 1]) {
        const app = fixture(index => index === throttledIndex ? Response.json({ message: 'do-not-print-this-record', retryAfter: 90 },
            { status: 429, headers: { 'Retry-After': '120' } }) : Response.json({ permissions }));
        await assert.rejects(checkBookingDeposits({ ...app, env: environment() }), error => {
            assert.equal(error.status, 429); assert.equal(error.retryAfter, 120);
            assert.equal(error.message.includes('do-not-print-this-record'), false); return true;
        });
        assert.equal(app.calls.length, throttledIndex + 1);
    }
    const app = fixture(() => Response.json({ retryAfter: 77 }, { status: 429 }));
    await assert.rejects(checkBookingDeposits({ ...app, env: environment() }), error => error.retryAfter === 77);
});

test('HTTP authentication failures and malformed provider responses fail without retries', async () => {
    for (const status of [401, 403, 500]) {
        const app = fixture(() => Response.json({ message: 'secret response' }, { status }));
        await assert.rejects(checkBookingDeposits({ ...app, env: environment() }), error => error.status === status && !error.message.includes('secret response'));
        assert.equal(app.calls.length, 1);
    }
    const app = fixture(index => Response.json(index === 0 ? { permissions } : { error: 'invalid' }));
    await assert.rejects(checkBookingDeposits({ ...app, env: environment() }), /lista de medios/);
    assert.equal(app.calls.length, 2);
});

test('Mercado Pago minimums distinguish a one-peso prepaid method from standard cards and exclude unavailable methods', () => {
    const result = inspectPaymentMethods([...methods,
        { id: 'ticket', payment_type_id: 'ticket', min_allowed_amount: 0 },
        { id: 'inactive', payment_type_id: 'debit_card', status: 'deactive', min_allowed_amount: 0 },
        { id: 'unknown', payment_type_id: 'debit_card' },
        { id: 'usd', payment_type_id: 'debit_card', currency_id: 'USD', min_allowed_amount: 0 }], 1);
    assert.equal(result.find(method => method.id === 'visa').acceptsAmount, false);
    assert.equal(result.find(method => method.id === 'prepaid').acceptsAmount, true);
    assert.equal(result.find(method => method.id === 'unknown').acceptsAmount, false);
    assert.equal(result.some(method => ['ticket', 'inactive', 'usd'].includes(method.id)), false);
    assert.throws(() => inspectPaymentMethods([methods[0]], 1), /Mínimo informado: \$3 ARS/);
    assert.throws(() => inspectPaymentMethods([{ id: 'unknown', payment_type_id: 'debit_card' }], 3), /No se pudo verificar/);
});

test('safe diagnostics redact all configured secrets, remove newlines, and bound output', () => {
    const env = environment();
    const text = bookingDepositCheckError(Error(`${env.BOOKEO_API_KEY}\n${env.BOOKEO_SECRET_KEY} ${env.MP_ACCESS_TOKEN} ${'x'.repeat(500)}`), env);
    for (const secret of [env.BOOKEO_API_KEY, env.BOOKEO_SECRET_KEY, env.MP_ACCESS_TOKEN]) assert.equal(text.includes(secret), false);
    assert.ok(text.length <= 400); assert.equal(text.includes('\n'), false);
});

test('standalone CLI loads production env before initializing SQL and performs no mutations', async () => {
    const source = await readFile(new URL('../scripts/check-booking-deposits.mjs', import.meta.url), 'utf8');
    assert.match(source, /loadEnvConfig\(process\.cwd\(\), false/);
    assert.ok(source.indexOf('loadEnvConfig(') < source.indexOf("await import('../app/lib/firebaseAdmin.js')"));
    assert.doesNotMatch(source, /\.set\(|\.delete\(|\.update\(|\.create\(|method:\s*['"]POST['"]/);
});

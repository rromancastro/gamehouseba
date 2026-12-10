import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SourceTextModule, SyntheticModule } from 'node:vm';
import * as crypto from 'node:crypto';
import * as policy from '../app/lib/bookingDepositPolicy.mjs';
import * as depositConfig from '../app/lib/bookingDepositConfig.mjs';
import * as confirmationDetails from '../app/lib/bookingConfirmationDetails.mjs';
import { mergeBookingChanges } from '../app/lib/dashboard/bookingOverlay.mjs';

process.env.MP_ACCESS_TOKEN = 'unit-test-only';
process.env.BOOKEO_API_KEY = 'unit-test-only';
process.env.BOOKEO_SECRET_KEY = 'unit-test-only';
process.env.BOOKING_DEPOSITS_ENABLED = 'true';

async function setup({ localTest = false, day = 6 } = {}) {
    const records = new Map(), calls = [], preferences = [], remote = [], snapshots = [], captured = [];
    let payment, postError, preferenceError, sideEffectError, permissions = ['payments_rw_own'];
    let responseCustomer, responsePrice, detailsError;
    let sandboxUrl = 'https://sandbox.mercadopago.com.ar/checkout/v1/redirect';
    const future = new Date(Date.now() + 2 * 86400_000);
    while (future.getUTCDay() !== day) future.setUTCDate(future.getUTCDate() + 1);
    future.setUTCHours(23, 0, 0, 0);
    const startTime = future.toISOString();
    let availabilityTime = startTime;
    const payload = { productId: 'room', eventId: 'event',
        participants: { numbers: [{ peopleCategoryId: 'adults', number: 4 }] },
        customer: { firstName: 'Juan', lastName: 'Perez', emailAddress: 'juan@example.com', phoneNumbers: [{ number: '+5491112345678' }] } };
    const doc = (path) => ({ path,
        get: async () => ({ exists: records.has(path), data: () => structuredClone(records.get(path)) }),
        set: async (data, options) => records.set(path, structuredClone({ ...(options?.merge ? records.get(path) : {}), ...data })),
    });
    let tail = Promise.resolve();
    const db = { collection: (name) => ({ doc: (id) => doc(`${name}/${id}`) }),
        runTransaction: (run) => {
            const result = tail.then(() => run({ get: (ref) => ref.get(), set: (ref, data, options) => ref.set(data, options) }));
            tail = result.catch(() => {});
            return result;
        } };
    const sideEffect = async () => { if (sideEffectError) throw sideEffectError; };
    const mocks = {
        'node:crypto': crypto,
        'mercadopago': {
            MercadoPagoConfig: class {},
            Preference: class { async create({ body }) { preferences.push(body); if (preferenceError) throw preferenceError; return { id: 'preference', init_point: 'https://www.mercadopago.com/checkout', sandbox_init_point: sandboxUrl }; } },
            Payment: class {
                async get({ id }) { assert.equal(String(id), '123'); return payment; }
                async search() { return { results: payment ? [payment] : [] }; }
            },
        },
        '@/app/lib/firebaseAdmin': { getAdminDb: () => db },
        '@/app/lib/bookingDepositBookeo': { isLocalBookingPaymentTest: () => localTest, requestDepositBookeo: async (path, options = {}) => {
            if (path === '/bookings' && options.method === 'POST' && postError?.bookeoRequestNotSent) throw postError;
            calls.push({ path, ...options });
            if (path === '/settings/apikeyinfo') return { permissions };
            if (path === '/availability/matchingslots') return { data: [{ eventId: 'event', startTime: availabilityTime }] };
            if (path === '/holds') return { id: 'hold', expiration: new Date(Date.now() + 600_000).toISOString() };
            if (path.startsWith('/holds/')) return null;
            if (path === '/bookings/987') {
                if (detailsError) throw detailsError;
                return structuredClone(remote[0]);
            }
            if (path === '/bookings' && options.method === 'POST') {
                const booking = { bookingNumber: '987', externalRef: options.body.externalRef, startTime,
                    ...(responseCustomer === undefined ? {} : { customer: structuredClone(responseCustomer) }),
                    price: { totalGross: { amount: '100000', currency: 'ARS' }, totalPaid: { amount: options.body.initialPayments[0].amount.amount, currency: 'ARS' } } };
                if (postError?.accepted) remote.push(booking);
                if (postError) throw postError;
                remote.push(booking);
                return responsePrice === undefined ? booking : { ...booking, price: responsePrice };
            }
            if (path === '/bookings') return { data: remote, info: { totalPages: 1 } };
            throw Error('Unexpected Bookeo call: ' + path);
        } },
        '@/app/lib/bookeoCache': { invalidateBookeoCache: sideEffect },
        '@/app/lib/bookeoBookingSnapshots': { saveBookeoBookingSnapshot: async booking => { await sideEffect(); snapshots.push(structuredClone(booking)); } },
        './dashboard/syncOutbox.mjs': { captureBookeoResponse: async (path, options) => { await sideEffect(); captured.push({ path, ...structuredClone(options) }); return 0; } },
        './dashboard/scheduleSync': { scheduleDashboardSync: () => {} },
        './bookingDepositPolicy.mjs': policy,
        './bookingDepositConfig.mjs': depositConfig,
        './bookingConfirmationDetails.mjs': confirmationDetails,
    };
    const module = new SourceTextModule(await readFile(new URL('../app/lib/bookingDeposits.js', import.meta.url), 'utf8'));
    await module.link(async (name) => {
        assert.ok(mocks[name], 'Missing mock ' + name);
        const values = mocks[name];
        const dependency = new SyntheticModule(Object.keys(values), function () {
            for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        });
        await dependency.link(() => {}); await dependency.evaluate(); return dependency;
    });
    await module.evaluate();
    const api = module.namespace;
    async function create() {
        const result = await api.createBookingDeposit(new Request('https://gamehouseba.com/api/bookeo'), payload, startTime);
        const record = records.get('booking-deposits/' + result.reference);
        payment = { id: 123, status: 'approved', transaction_amount: record.amount, currency_id: 'ARS', live_mode: !localTest,
            external_reference: result.reference, metadata: { booking_deposit_reference: result.reference },
            date_approved: new Date().toISOString() };
        return { ...result, record, statusInput: { reference: result.reference, token: record.token, paymentId: '123' } };
    }
    return { api, create, records, calls, preferences, payload, startTime, remote, snapshots, captured,
        setPayment: (extra) => { payment = { ...payment, ...extra }; },
        setPostError: (error) => { postError = error; },
        setPreferenceError: (error) => { preferenceError = error; },
        setSideEffectError: (error) => { sideEffectError = error; },
        setPermissions: (value) => { permissions = value; },
        setResponseCustomer: (value) => { responseCustomer = value; },
        setResponsePrice: (value) => { responsePrice = value; },
        setDetailsError: (value) => { detailsError = value; },
        setAvailabilityTime: (value) => { availabilityTime = value; },
        setSandboxUrl: (value) => { sandboxUrl = value; },
        expireRetry: reference => {
            const path = 'booking-deposits/' + reference;
            records.set(path, { ...records.get(path), nextBookeoAttemptAt: 0 });
        },
    };
}

test('deposit policy uses Buenos Aires: every Friday and Saturday plus Sunday 01:00 and 01:15', () => {
    for (const time of ['00:00', '01:00', '01:15', '12:00', '23:59']) assert.equal(policy.requiresBookingDeposit(`2026-11-27T${time}:00-03:00`), true);
    for (const time of ['00:00', '01:00', '01:15', '12:00', '23:59']) assert.equal(policy.requiresBookingDeposit(`2026-11-28T${time}:00-03:00`), true);
    for (const time of ['01:00', '01:15']) assert.equal(policy.requiresBookingDeposit(`2026-11-29T${time}:00-03:00`), true);
    for (const time of ['00:00', '01:01', '01:30', '12:00']) assert.equal(policy.requiresBookingDeposit(`2026-11-29T${time}:00-03:00`), false);
    assert.equal(policy.requiresBookingDeposit('2026-11-28T23:00:00+09:00'), true);
    assert.equal(policy.requiresBookingDeposit('2026-11-28T01:00:00Z'), true);
    assert.equal(policy.requiresBookingDeposit('2026-11-27T01:00:00Z'), false);
    assert.equal(policy.requiresBookingDeposit('2026-11-27T03:00:00Z'), true);
    for (const date of ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']) {
        for (const time of ['00:00', '12:00', '23:59']) assert.equal(policy.requiresBookingDeposit(`${date}T${time}:00-03:00`), false);
    }
    assert.equal(policy.requiresBookingDeposit('invalid'), false);
    assert.equal(policy.requiresBookingDeposit(undefined), false);
});

test('public payload strips forged payments, prices, credit and external references', () => {
    const payload = policy.publicBookingPayload({ productId: 'room', eventId: 'event', startTime: 'fake',
        initialPayments: [{ amount: 30000 }], priceAdjustments: [{}], externalRef: 'fake',
        promotionCodeInput: 'DISCOUNT', options: [] });
    assert.equal(payload.initialPayments, undefined); assert.equal(payload.externalRef, undefined);
    assert.equal(payload.priceAdjustments, undefined); assert.equal(payload.startTime, undefined);
    assert.equal(payload.promotionCodeInput, 'DISCOUNT');
});

test('server rejects an event with a forged date before creating checkout or booking', async () => {
    const app = await setup();
    await assert.rejects(app.api.resolvePublicBookingStart(app.payload, new Date(Date.parse(app.startTime) - 86400_000).toISOString()), /no está disponible/);
    assert.equal(app.preferences.length, 0); assert.equal(app.calls.length, 1);
    assert.equal(await app.api.resolvePublicBookingStart(app.payload, app.startTime), app.startTime);
});

test('checkout creates a 10 minute hold, charges 30000 ARS and never creates a booking', async () => {
    const app = await setup();
    const result = await app.create();
    assert.equal(result.requiresDeposit, true); assert.equal(app.remote.length, 0);
    assert.equal(app.calls.find((call) => call.path === '/holds').query.holdDurationSeconds, 600);
    const preference = app.preferences[0];
    assert.equal(preference.items[0].unit_price, 30000); assert.equal(preference.items[0].currency_id, 'ARS');
    assert.equal(preference.binary_mode, true);
    assert.match(preference.notification_url, /\/api\/booking-deposit-webhook$/);
    assert.match(preference.back_urls.success, /\/es\/reservar\/pago\?/);
    assert.equal(Date.parse(preference.expiration_date_to), result.expiresAt);
    assert.ok(result.expiresAt < result.record.holdExpiresAt);
});

test('failed checkout creation releases its hold', async () => {
    const app = await setup(); app.setPreferenceError(Error('MP unavailable'));
    await assert.rejects(app.create(), /MP unavailable/);
    assert.equal(app.calls.at(-1).path, '/holds/hold'); assert.equal(app.calls.at(-1).method, 'DELETE');
});

test('missing Bookeo payment permission blocks checkout before any payment or hold', async () => {
    const app = await setup(); app.setPermissions(['bookings_rw_all', 'payments_r_all']);
    await assert.rejects(app.create(), /permiso para registrar pagos/);
    assert.equal(app.preferences.length, 0);
    assert.equal(app.calls.some((call) => call.path === '/holds'), false);
});

test('only an approved payment creates a booking with initial payment, method, reference and note', async () => {
    const app = await setup(); const result = await app.create();
    app.setPayment({ status: 'pending' });
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'pending'); assert.equal(app.remote.length, 0);
    app.setPayment({ status: 'rejected' });
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'rejected'); assert.equal(app.remote.length, 0);
    app.setPayment({ status: 'approved' });
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'confirmed');
    const call = app.calls.find((call) => call.path === '/bookings' && call.method === 'POST');
    assert.equal(call.body.externalRef, result.reference); assert.equal(call.query.previousHoldId, 'hold');
    assert.equal(call.query.notifyCustomer, true);
    const [paid] = call.body.initialPayments;
    assert.equal(paid.amount.amount, '30000'); assert.equal(paid.amount.currency, 'ARS');
    assert.equal(paid.paymentMethod, 'other'); assert.equal(paid.paymentMethodOther, 'Mercado Pago');
    assert.match(paid.comment, /30\.000 ARS.*Mercado Pago.*123/);
});

test('approved creation retains accepted contact in snapshots and new SQL/admin records without another Bookeo read', async () => {
    const app = await setup(); await app.create();
    const result = await app.api.confirmBookingDeposit('123');
    assert.deepEqual(result.booking.customer, app.payload.customer);
    assert.deepEqual(app.snapshots[0].customer.phoneNumbers, app.payload.customer.phoneNumbers);
    const capturedBooking = app.captured[0].payload;
    const records = mergeBookingChanges([], [{ raw_payload: capturedBooking }], {
        startTime: new Date(Date.parse(app.startTime) - 1000).toISOString(),
        endTime: new Date(Date.parse(app.startTime) + 1000).toISOString(), includeCanceled: 'true',
    });
    assert.deepEqual(records[0].customer.phoneNumbers, app.payload.customer.phoneNumbers);
    assert.equal(app.calls.filter(call => call.path === '/bookings').length, 1);
});

test('Bookeo customer fields and explicit phone removals take precedence over accepted deposit contact', async () => {
    for (const phoneNumbers of [[{ number: '+5491199999999', type: 'mobile' }], []]) {
        const app = await setup(); app.setResponseCustomer({ firstName: 'Nombre actualizado', phoneNumbers });
        await app.create();
        const result = await app.api.confirmBookingDeposit('123');
        assert.equal(result.booking.customer.firstName, 'Nombre actualizado');
        assert.deepEqual(result.booking.customer.phoneNumbers, phoneNumbers);
        assert.equal(result.booking.customer.emailAddress, app.payload.customer.emailAddress);
        assert.deepEqual(app.snapshots[0].customer.phoneNumbers, phoneNumbers);
    }
});

test('wrong amount, currency, metadata, refunded payment and mismatched reference cannot confirm', async () => {
    for (const extra of [{ transaction_amount: 1 }, { currency_id: 'USD' }, { metadata: {} }, { transaction_amount_refunded: 30000 }]) {
        const app = await setup(); await app.create(); app.setPayment(extra);
        await assert.rejects(app.api.confirmBookingDeposit('123'), /no corresponde|no coincide/); assert.equal(app.remote.length, 0);
    }
    const app = await setup(); await app.create();
    await assert.rejects(app.api.confirmBookingDeposit('123', 'different'), /no corresponde/);
});

test('status requires the secret token and verifies payment even when return has no payment id', async () => {
    const app = await setup(); const result = await app.create();
    await assert.rejects(app.api.getBookingDepositStatus({ ...result.statusInput, token: 'wrong' }), /No se encontró/);
    const status = await app.api.getBookingDepositStatus({ ...result.statusInput, paymentId: undefined });
    assert.equal(status.status, 'confirmed'); assert.equal(status.amount, 30000);
});

test('partial creation responses recover the full total once from Bookeo without repeating a booking or losing contact', async () => {
    const app = await setup();
    app.setResponsePrice({ totalPaid: { amount: '30000', currency: 'ARS' } });
    const result = await app.create();
    const status = await app.api.getBookingDepositStatus(result.statusInput);
    assert.equal(status.status, 'confirmed');
    assert.equal(status.booking.price.totalGross.amount, '100000');
    assert.equal(status.amount, 30000);
    assert.equal(status.analyticsPending, undefined);
    assert.equal(status.booking.customer.emailAddress, app.payload.customer.emailAddress);
    await app.api.getBookingDepositStatus(result.statusInput);
    assert.equal(app.calls.filter(call => call.path === '/bookings/987').length, 1);
    assert.equal(app.calls.filter(call => call.path === '/bookings' && call.method === 'POST').length, 1);
    assert.equal(app.records.get('booking-deposits/' + result.reference).booking.price.totalGross.amount, '100000');
});

test('unavailable totals preserve confirmation and back off, then recover without consuming analytics', async () => {
    const app = await setup();
    app.setResponsePrice({});
    app.setDetailsError(Object.assign(Error('Bookeo temporarily unavailable'), { status: 429, retryAfter: 75 }));
    const result = await app.create();
    const status = await app.api.getBookingDepositStatus(result.statusInput);
    assert.equal(status.status, 'confirmed'); assert.equal(status.booking.bookingNumber, '987');
    assert.equal(status.analyticsPending, true); assert.equal(status.retryAfter, 75);
    await app.api.getBookingDepositStatus(result.statusInput);
    assert.equal(app.calls.filter(call => call.path === '/bookings/987').length, 1);
    const path = 'booking-deposits/' + result.reference;
    app.records.set(path, { ...app.records.get(path), nextBookingDetailsAttemptAt: 0 });
    app.setDetailsError(null);
    const recovered = await app.api.getBookingDepositStatus(result.statusInput);
    assert.equal(recovered.booking.price.totalGross.amount, '100000');
    assert.equal(recovered.analyticsPending, undefined);
    assert.equal(app.remote.length, 1);
});

test('a detail response still missing a total never substitutes the deposit as the booking value', async () => {
    const app = await setup(); app.setResponsePrice({});
    const result = await app.create();
    await app.api.confirmBookingDeposit('123');
    app.remote[0].price = { totalPaid: { amount: '30000', currency: 'ARS' } };
    const statuses = await Promise.all([app.api.getBookingDepositStatus(result.statusInput), app.api.getBookingDepositStatus(result.statusInput)]);
    for (const status of statuses) {
        assert.equal(status.status, 'confirmed'); assert.equal(status.analyticsPending, true);
        assert.equal(confirmationDetails.getBookingTotalAmount(status.booking), null);
    }
    assert.equal(app.calls.filter(call => call.path === '/bookings/987').length, 1);
    assert.equal(app.remote.length, 1);
});

test('sandbox purchases disable analytics without claiming that a Bookeo booking was simulated', async () => {
    const previous = process.env.BOOKING_DEPOSIT_CHECKOUT_MODE;
    try {
        process.env.BOOKING_DEPOSIT_CHECKOUT_MODE = 'test';
        const app = await setup(); const result = await app.create();
        app.setPayment({ live_mode: false });
        const status = await app.api.getBookingDepositStatus(result.statusInput);
        assert.equal(status.status, 'confirmed'); assert.equal(status.testMode, false);
        assert.equal(status.analyticsDisabled, true); assert.equal(app.remote.length, 1);
    } finally {
        if (previous === undefined) delete process.env.BOOKING_DEPOSIT_CHECKOUT_MODE;
        else process.env.BOOKING_DEPOSIT_CHECKOUT_MODE = previous;
    }
});

test('duplicate/concurrent notifications and return visits create exactly one reservation/payment', async () => {
    const app = await setup(); const result = await app.create();
    const responses = await Promise.all(Array.from({ length: 5 }, () => app.api.confirmBookingDeposit('123')));
    assert.ok(responses.some((response) => response.status === 'confirmed'));
    assert.equal((await app.api.getBookingDepositStatus(result.statusInput)).status, 'confirmed');
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'confirmed');
    assert.equal(app.remote.length, 1);
    assert.equal(app.calls.filter((call) => call.path === '/bookings' && call.method === 'POST').length, 1);
});

test('late approval reacquires the hold before creating the paid booking', async () => {
    const app = await setup(); const result = await app.create();
    app.records.set('booking-deposits/' + result.reference, { ...result.record, holdExpiresAt: Date.now() - 1 });
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'confirmed');
    assert.equal(app.calls.filter((call) => call.path === '/holds').length, 2);
    assert.equal(app.calls.filter((call) => call.path === '/holds').at(-1).query.previousHoldId, undefined);
});

test('a still-active hold is replaced by id when approval arrives near its expiration', async () => {
    const app = await setup(); const result = await app.create();
    app.records.set('booking-deposits/' + result.reference, { ...result.record, holdExpiresAt: Date.now() + 10_000 });
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'confirmed');
    assert.equal(app.calls.filter((call) => call.path === '/holds').at(-1).query.previousHoldId, 'hold');
});

test('pre-request throttle respects its cooldown and then creates the paid booking once', async () => {
    const app = await setup(); const result = await app.create();
    app.setPostError(Object.assign(Error('Bookeo cooldown'), { status: 429, retryAfter: 90, bookeoRequestNotSent: true }));
    await assert.rejects(app.api.confirmBookingDeposit('123'), error => error.status === 503 && error.retryAfter === 90);
    const record = app.records.get('booking-deposits/' + result.reference);
    assert.equal(record.createAttempted, false); assert.ok(record.nextBookeoAttemptAt > Date.now());
    for (let attempt = 0; attempt < 3; attempt++) {
        const status = await app.api.getBookingDepositStatus(result.statusInput);
        assert.equal(status.status, 'processing'); assert.ok(status.retryAfter > 0);
    }
    assert.equal(app.calls.filter(call => call.path === '/bookings').length, 0);
    app.expireRetry(result.reference); app.setPostError(undefined);
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'confirmed');
    assert.equal(app.calls.filter(call => call.path === '/bookings').length, 1); assert.equal(app.remote.length, 1);
});

test('an explicit Bookeo 429 rejection is retried only after Retry-After and records one payment', async () => {
    const app = await setup(); const result = await app.create();
    app.setPostError(Object.assign(Error('Traffic limit'), { status: 429, retryAfter: 75, bookeoResponseReceived: true }));
    await assert.rejects(app.api.confirmBookingDeposit('123'), error => error.retryAfter === 75);
    assert.equal(app.records.get('booking-deposits/' + result.reference).createAttempted, false);
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'processing');
    assert.equal(app.calls.filter(call => call.path === '/bookings').length, 1);
    app.expireRetry(result.reference); app.setPostError(undefined);
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'confirmed');
    assert.equal(app.calls.filter(call => call.path === '/bookings' && call.method === 'POST').length, 2);
    assert.equal(app.remote.length, 1);
});

test('an uncertain POST is reconciled by external reference without posting twice', async () => {
    const app = await setup(); const result = await app.create();
    app.setPostError(Object.assign(Error('connection lost'), { accepted: true }));
    await assert.rejects(app.api.confirmBookingDeposit('123'), /No vuelvas a pagar/);
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'processing');
    assert.equal(app.calls.filter(call => call.path === '/bookings').length, 1);
    app.expireRetry(result.reference);
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'confirmed');
    assert.equal(app.calls.filter((call) => call.path === '/bookings' && call.method === 'POST').length, 1);
});

test('an unresolved POST remains pending verification and never blindly creates a duplicate', async () => {
    const app = await setup(); const result = await app.create(); app.setPostError(Error('timeout'));
    await assert.rejects(app.api.confirmBookingDeposit('123'), /No vuelvas a pagar/);
    app.expireRetry(result.reference);
    await assert.rejects(app.api.confirmBookingDeposit('123'), /No vuelvas a pagar/);
    assert.equal(app.calls.filter((call) => call.path === '/bookings' && call.method === 'POST').length, 1);
});

test('a Bookeo 5xx response remains fenced and reconciles a possible successful creation', async () => {
    const app = await setup(); const result = await app.create();
    app.setPostError(Object.assign(Error('Gateway timeout'), { status: 504, bookeoResponseReceived: true, accepted: true }));
    await assert.rejects(app.api.confirmBookingDeposit('123'), /No vuelvas a pagar/);
    assert.equal(app.records.get('booking-deposits/' + result.reference).createAttempted, true);
    app.expireRetry(result.reference);
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'confirmed');
    assert.equal(app.calls.filter(call => call.path === '/bookings' && call.method === 'POST').length, 1);
});

test('cache/snapshot/dashboard failures after creation never lose the confirmed booking', async () => {
    const app = await setup(); const result = await app.create(); app.setSideEffectError(Error('cache down'));
    assert.equal((await app.api.confirmBookingDeposit('123')).status, 'confirmed');
    assert.equal((await app.api.getBookingDepositStatus(result.statusInput)).booking.bookingNumber, '987');
    assert.equal(app.remote.length, 1);
});

async function loadRoute(file, mocks) {
    const module = new SourceTextModule(await readFile(new URL(file, import.meta.url), 'utf8'));
    await module.link(async (name) => {
        assert.ok(mocks[name], 'Missing mock ' + name);
        const values = mocks[name];
        const dependency = new SyntheticModule(Object.keys(values), function () {
            for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        });
        await dependency.link(() => {}); await dependency.evaluate(); return dependency;
    });
    await module.evaluate(); return module.namespace;
}

async function bookeoRoute(app) {
    return loadRoute('../app/api/bookeo/route.js', {
        '@/app/lib/bookingDeposits': app.api,
        '@/app/lib/bookingDepositPolicy.mjs': policy,
        '@/app/lib/bookingDepositConfig.mjs': depositConfig,
        '@/app/lib/dashboard/syncOutbox.mjs': { captureBookeoResponse: async (path, options) => { app.captured.push({ path, ...structuredClone(options) }); return 0; }, captureSlotResponse: async () => 0 },
        '@/app/lib/dashboard/scheduleSync': { scheduleDashboardSync: () => {} },
        '@/app/lib/dashboard/liveBookingSearch.mjs': { overlayBookingSearch: async (result) => result },
        '@/app/lib/bookeoCache': { claimBookeoCacheRefresh: async () => true, ensureBookeoCacheRevisionListener: () => {},
            invalidateBookeoCache: async () => {}, readBookeoCache: async () => null, releaseBookeoCacheRefresh: async () => {}, writeBookeoCache: async () => {} },
        '@/app/lib/bookeoBookingSnapshots': { saveBookeoBookingSnapshot: async booking => { app.snapshots.push(structuredClone(booking)); } },
        '@/app/lib/bookeoApiLogger': { logBookeoApiCall: () => {} },
        '@/app/lib/bookeoRouteSecurity': { authenticateBookeoAdmin: async () => null, checkBookeoRateLimit: () => ({ allowed: true }),
            checkSharedBookeoRateLimit: async () => ({ allowed: true }), rateLimitResponse: () => Response.json({}, { status: 429 }) },
        '@/app/lib/bookingPhone': { getBookingPhoneError: () => '', normalizeBookingPhone: (value) => value },
        'next/server': { after: () => {} },
    });
}

for (const day of [5, 6]) {
    test(`public Bookeo endpoint redirects day ${day} bookings to checkout and strips client payment claims`, async () => {
        const app = await setup({ day }); const route = await bookeoRoute(app);
        const response = await route.POST(new Request('https://gamehouseba.com/api/bookeo?notifyCustomer=true', {
            method: 'POST', body: JSON.stringify({ action: 'booking', ...app.payload, bookingStartTime: app.startTime,
                initialPayments: [{ amount: 'fake' }], externalRef: 'forged' }),
        }));
        assert.equal(response.status, 200);
        assert.equal((await response.json()).requiresDeposit, true);
        assert.equal(app.preferences[0].items[0].unit_price, depositConfig.getBookingDepositAmount());
        assert.equal(app.remote.length, 0);
        const hold = app.calls.find((call) => call.path === '/holds');
        assert.equal(hold.body.initialPayments, undefined); assert.equal(hold.body.externalRef, undefined);
    });
}

test('weekday reservations keep direct Bookeo creation without charging a deposit', async () => {
    const app = await setup(); const route = await bookeoRoute(app);
    const weekday = new Date(Date.parse(app.startTime) + 2 * 86400_000).toISOString();
    app.setAvailabilityTime(weekday);
    const original = globalThis.fetch; const calls = [];
    globalThis.fetch = async (url, options) => {
        calls.push({ url: String(url), body: JSON.parse(options.body) });
        return Response.json({ bookingNumber: 'weekday' });
    };
    try {
        const response = await route.POST(new Request('https://gamehouseba.com/api/bookeo?notifyCustomer=true', {
            method: 'POST', body: JSON.stringify({ action: 'booking', ...app.payload, bookingStartTime: weekday }),
        }));
        assert.equal(response.status, 200); assert.equal((await response.json()).bookingNumber, 'weekday');
        assert.equal(app.preferences.length, 0); assert.equal(calls.length, 1);
        assert.match(calls[0].url, /\/bookings\?/); assert.equal(calls[0].body.initialPayments, undefined);
    } finally { globalThis.fetch = original; }
});

test('disabled deposits keep Saturday bookings direct without availability matching, holds or Mercado Pago', async () => {
    const previous = process.env.BOOKING_DEPOSITS_ENABLED;
    const original = globalThis.fetch;
    delete process.env.BOOKING_DEPOSITS_ENABLED;
    const calls = [];
    try {
        const app = await setup(); const route = await bookeoRoute(app);
        globalThis.fetch = async (url, options) => {
            calls.push({ url: String(url), body: JSON.parse(options.body) });
            return Response.json({ bookingNumber: 'saturday-without-deposit', startTime: app.startTime });
        };
        const response = await route.POST(new Request('https://gamehouseba.com/api/bookeo?notifyCustomer=true', {
            method: 'POST', body: JSON.stringify({ action: 'booking', ...app.payload, bookingStartTime: app.startTime }),
        }));
        assert.equal(response.status, 200);
        const booking = await response.json();
        assert.equal(booking.bookingNumber, 'saturday-without-deposit');
        assert.deepEqual(booking.customer, app.payload.customer);
        assert.deepEqual(app.snapshots[0].customer.phoneNumbers, app.payload.customer.phoneNumbers);
        const records = mergeBookingChanges([], [{ raw_payload: app.captured[0].payload }], {
            startTime: new Date(Date.parse(app.startTime) - 1000).toISOString(),
            endTime: new Date(Date.parse(app.startTime) + 1000).toISOString(), includeCanceled: 'true',
        });
        assert.deepEqual(records[0].customer.phoneNumbers, app.payload.customer.phoneNumbers);
        assert.equal(app.calls.length, 0); assert.equal(app.preferences.length, 0);
        assert.equal(calls.length, 1); assert.match(calls[0].url, /\/bookings\?/);
        assert.equal(calls[0].body.initialPayments, undefined);
        await assert.rejects(app.create(), /señas de reservas están desactivadas/);
        assert.equal(app.calls.length, 0); assert.equal(app.preferences.length, 0);
    } finally {
        globalThis.fetch = original;
        if (previous === undefined) delete process.env.BOOKING_DEPOSITS_ENABLED;
        else process.env.BOOKING_DEPOSITS_ENABLED = previous;
    }
});

test('direct creation keeps Bookeo-returned customer phones over submitted contact', async () => {
    const previous = process.env.BOOKING_DEPOSITS_ENABLED, original = globalThis.fetch;
    process.env.BOOKING_DEPOSITS_ENABLED = 'false';
    try {
        const app = await setup(); const route = await bookeoRoute(app);
        for (const phoneNumbers of [[{ number: '+5491199999999', type: 'mobile' }], []]) {
            let calls = 0;
            globalThis.fetch = async () => {
                calls += 1;
                return Response.json({ bookingNumber: 'direct', startTime: app.startTime,
                    customerId: 'accepted-customer', customer: { firstName: 'Nombre actualizado', phoneNumbers } });
            };
            const response = await route.POST(new Request('https://gamehouseba.com/api/bookeo', {
                method: 'POST', body: JSON.stringify({ action: 'booking', ...app.payload, bookingStartTime: app.startTime }),
            }));
            assert.equal(response.status, 200);
            const booking = await response.json();
            assert.equal(booking.customer.firstName, 'Nombre actualizado');
            assert.deepEqual(booking.customer.phoneNumbers, phoneNumbers);
            assert.equal(booking.customer.emailAddress, app.payload.customer.emailAddress);
            assert.deepEqual(app.captured.at(-1).payload.customer.phoneNumbers, phoneNumbers);
            assert.deepEqual(app.snapshots.at(-1).customer.phoneNumbers, phoneNumbers);
            assert.equal(calls, 1); assert.equal(app.calls.length, 0);
        }
    } finally {
        globalThis.fetch = original;
        if (previous === undefined) delete process.env.BOOKING_DEPOSITS_ENABLED;
        else process.env.BOOKING_DEPOSITS_ENABLED = previous;
    }
});

test('disabling new deposits still confirms an approved payment from an existing checkout', async () => {
    const app = await setup(); const result = await app.create();
    const previous = process.env.BOOKING_DEPOSITS_ENABLED;
    process.env.BOOKING_DEPOSITS_ENABLED = 'false';
    try {
        const status = await app.api.getBookingDepositStatus(result.statusInput);
        assert.equal(status.status, 'confirmed'); assert.equal(app.remote.length, 1);
        assert.equal(app.remote[0].price.totalPaid.amount, String(result.amount));
        await assert.rejects(app.create(), /señas de reservas están desactivadas/);
        assert.equal(app.preferences.length, 1);
    } finally {
        if (previous === undefined) delete process.env.BOOKING_DEPOSITS_ENABLED;
        else process.env.BOOKING_DEPOSITS_ENABLED = previous;
    }
});

test('deposit webhook confirms through MP lookup and ignores unrelated notifications', async () => {
    const app = await setup(); await app.create();
    const route = await loadRoute('../app/api/booking-deposit-webhook/route.js', { '@/app/lib/bookingDeposits': app.api });
    const request = (body) => new Request('https://gamehouseba.com/api/booking-deposit-webhook', { method: 'POST', body: JSON.stringify(body) });
    assert.equal((await route.POST(request({ type: 'merchant_order', data: { id: 123 } }))).status, 200);
    assert.equal(app.remote.length, 0);
    app.setPayment({ status: 'pending' });
    assert.equal((await route.POST(request({ type: 'payment', data: { id: 123 }, status: 'approved' }))).status, 200);
    assert.equal(app.remote.length, 0);
    app.setPayment({ status: 'approved' });
    assert.equal((await route.POST(request({ type: 'payment', data: { id: 123 } }))).status, 200);
    assert.equal(app.remote.length, 1);
});

test('SQL local reports disabled external actions before quota/Bookeo/MP calls', async () => {
    const previous = process.env.LOCAL_SQL_MODE;
    process.env.LOCAL_SQL_MODE = 'true';
    try {
        const app = await setup(); const route = await bookeoRoute(app);
        const response = await route.POST(new Request('http://localhost:3000/api/bookeo', {
            method: 'POST', body: JSON.stringify({ action: 'booking', ...app.payload, bookingStartTime: app.startTime }),
        }));
        assert.equal(response.status, 503);
        assert.equal((await response.json()).code, 'LOCAL_EXTERNAL_ACTION_DISABLED');
        assert.equal(app.calls.length, 0); assert.equal(app.preferences.length, 0);
    } finally {
        if (previous === undefined) delete process.env.LOCAL_SQL_MODE;
        else process.env.LOCAL_SQL_MODE = previous;
    }
});

test('local payment profile only exposes sandbox checkout and flags its simulated confirmation', async () => {
    const app = await setup({ localTest: true }); const result = await app.create();
    assert.match(result.checkout_url, /^https:\/\/sandbox\.mercadopago\.com\.ar\//);
    const status = await app.api.getBookingDepositStatus(result.statusInput);
    assert.equal(status.status, 'confirmed'); assert.equal(status.testMode, true);
    assert.equal(app.calls.find((call) => call.path === '/bookings' && call.method === 'POST').body.startTime, app.startTime);
});

test('local payment profile rejects live payments and never falls back to a production checkout URL', async () => {
    const app = await setup({ localTest: true }); await app.create(); app.setPayment({ live_mode: true });
    await assert.rejects(app.api.confirmBookingDeposit('123'), /solo acepta pagos de prueba/);
    assert.equal(app.remote.length, 0);
    const invalid = await setup({ localTest: true }); invalid.setSandboxUrl('https://www.mercadopago.com/checkout');
    await assert.rejects(invalid.create(), /requiere una URL de checkout sandbox/);
});


test('live Vercel trial charges its configured amount, returns to Vercel, and records only that amount in Bookeo', async () => {
    const names = ['BOOKING_DEPOSIT_AMOUNT_ARS', 'BOOKING_DEPOSIT_CHECKOUT_MODE', 'MP_CHECKOUT_MODE', 'VERCEL', 'NEXT_PUBLIC_SITE_URL'];
    const previous = Object.fromEntries(names.map((key) => [key, process.env[key]]));
    Object.assign(process.env, { BOOKING_DEPOSIT_AMOUNT_ARS: '1', BOOKING_DEPOSIT_CHECKOUT_MODE: 'production', MP_CHECKOUT_MODE: 'test',
        VERCEL: '1', NEXT_PUBLIC_SITE_URL: 'https://old-hosting.example.com' });
    try {
        const app = await setup(); const result = await app.create();
        assert.equal(result.amount, 1); assert.equal(app.preferences[0].items[0].unit_price, 1);
        assert.match(result.checkout_url, /^https:\/\/www\.mercadopago\.com\//);
        assert.match(app.preferences[0].back_urls.success, /^https:\/\/gamehouseba\.com\//);
        assert.equal(app.preferences[0].notification_url, 'https://gamehouseba.com/api/booking-deposit-webhook');
        process.env.BOOKING_DEPOSIT_AMOUNT_ARS = '30000';
        const status = await app.api.getBookingDepositStatus(result.statusInput);
        assert.equal(status.status, 'confirmed'); assert.equal(status.amount, 1);
        const payment = app.calls.find((call) => call.path === '/bookings' && call.method === 'POST').body.initialPayments[0];
        assert.equal(payment.amount.amount, '1'); assert.match(payment.comment, /\$1 ARS/);
        assert.doesNotMatch(payment.comment, /30\.000/);
    } finally {
        for (const name of names) { if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name]; }
    }
});

test('a configured 50000 ARS deposit is charged and confirmed using its saved amount after configuration changes', async () => {
    const names=['BOOKING_DEPOSIT_AMOUNT_ARS','BOOKING_DEPOSIT_CHECKOUT_MODE'];
    const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
    process.env.BOOKING_DEPOSIT_AMOUNT_ARS='50000';process.env.BOOKING_DEPOSIT_CHECKOUT_MODE='production';
    try {
        const app=await setup();const result=await app.create();
        assert.equal(result.amount,50000);assert.equal(app.preferences[0].items[0].unit_price,50000);
        process.env.BOOKING_DEPOSIT_AMOUNT_ARS='30000';
        const status=await app.api.getBookingDepositStatus(result.statusInput);
        assert.equal(status.status,'confirmed');assert.equal(status.amount,50000);
        const payment=app.calls.find(call=>call.path==='/bookings'&&call.method==='POST').body.initialPayments[0];
        assert.equal(payment.amount.amount,'50000');assert.match(payment.comment,/\$50\.000 ARS/);
    } finally {
        for(const name of names){if(previous[name]===undefined)delete process.env[name];else process.env[name]=previous[name];}
    }
});

test('live checkout cannot register a sandbox payment in real Bookeo', async () => {
    const previous = process.env.BOOKING_DEPOSIT_CHECKOUT_MODE;
    process.env.BOOKING_DEPOSIT_CHECKOUT_MODE = 'production';
    try {
        const app = await setup(); await app.create(); app.setPayment({ live_mode: false });
        await assert.rejects(app.api.confirmBookingDeposit('123'), /requiere un pago real/);
        assert.equal(app.remote.length, 0);
    } finally {
        if (previous === undefined) delete process.env.BOOKING_DEPOSIT_CHECKOUT_MODE;
        else process.env.BOOKING_DEPOSIT_CHECKOUT_MODE = previous;
    }
});

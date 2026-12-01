import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingDepositRetryAfter, readBookingDepositStatusResponse, startBookingDepositPolling } from '../app/lib/bookingDepositPolling.mjs';

const flush = () => new Promise(resolve => setImmediate(resolve));
function fixture(check, options = {}) {
    const timers = [], results = [], errors = [], checking = [];
    const controller = new AbortController();
    let calls = 0;
    const stop = startBookingDepositPolling({
        check: signal => { calls += 1; return check(calls, signal); }, signal: controller.signal,
        onResult: result => results.push(result), onError: error => errors.push(error), onChecking: value => checking.push(value),
        schedule: (callback, delay) => { const timer = { callback, delay }; timers.push(timer); return timer; },
        cancel: timer => { const index = timers.indexOf(timer); if (index >= 0) timers.splice(index, 1); },
        ...options,
    });
    return { timers, results, errors, checking, controller, stop, get calls() { return calls; },
        next: async () => { const timer = timers.shift(); assert.ok(timer, 'Expected scheduled poll'); await timer.callback(); } };
}

test('return polling preserves a paid-but-unconfirmed message, honors server backoff and eventually confirms', async () => {
    const message = 'Recibimos tu seña. No vuelvas a pagar.';
    const responses = [Response.json({ error: message, retryAfter: 90 }, { status: 503, headers: { 'Retry-After': '60' } }),
        Response.json({ status: 'processing', retryAfter: 35 }),
        Response.json({ status: 'confirmed', amount: 3, booking: { bookingNumber: 'paid-once' } })];
    const app = fixture(() => readBookingDepositStatusResponse(responses.shift()));
    await flush();
    assert.equal(app.errors.at(-1), message); assert.equal(app.calls, 1); assert.equal(app.timers[0].delay, 90_000);
    await app.next();
    assert.equal(app.results.at(-1).status, 'processing'); assert.equal(app.errors.at(-1), '');
    assert.equal(app.timers[0].delay, 35_000);
    await app.next();
    assert.equal(app.results.at(-1).status, 'confirmed'); assert.equal(app.results.at(-1).amount, 3);
    assert.equal(app.calls, 3); assert.equal(app.timers.length, 0); assert.equal(app.checking.at(-1), false);
});

test('429 without a body honors Retry-After; network/server failures stay bounded', async () => {
    const app = fixture(call => {
        if (call === 1) return readBookingDepositStatusResponse(new Response('', { status: 429, headers: { 'Retry-After': '75' } }));
        if (call === 2) throw new TypeError('Network unavailable');
        return readBookingDepositStatusResponse(Response.json({ error: 'Temporary service error' }, { status: 502 }));
    }, { maxAttempts: 3 });
    await flush(); assert.equal(app.timers[0].delay, 75_000);
    await app.next(); assert.equal(app.timers[0].delay, 10_000);
    await app.next(); assert.equal(app.calls, 3); assert.equal(app.timers.length, 0);
    assert.equal(app.errors.at(-1), 'Temporary service error');
});

test('confirmed bookings stay visible while polling for a missing total, then stop once it is available', async () => {
    const app = fixture(call => Promise.resolve(call === 1
        ? { status: 'confirmed', booking: { bookingNumber: '987' }, analyticsPending: true, retryAfter: 30 }
        : { status: 'confirmed', booking: { bookingNumber: '987', price: { totalGross: { amount: '140000' } } } }));
    await flush();
    assert.equal(app.results[0].status, 'confirmed'); assert.equal(app.timers[0].delay, 30_000);
    await app.next();
    assert.equal(app.results.at(-1).booking.price.totalGross.amount, '140000');
    assert.equal(app.timers.length, 0); assert.equal(app.calls, 2);
    const unavailable = fixture(() => Promise.resolve({ status: 'confirmed', analyticsPending: true }), { maxAttempts: 2 });
    await flush(); await unavailable.next();
    assert.equal(unavailable.calls, 2); assert.equal(unavailable.timers.length, 0);
});

test('pending/processing polling retains the 24-request limit and stops on terminal results', async () => {
    const app = fixture(() => Promise.resolve({ status: 'pending' }));
    await flush();
    for (let index = 1; index < 24; index += 1) { assert.equal(app.timers[0].delay, 5000); await app.next(); }
    assert.equal(app.calls, 24); assert.equal(app.timers.length, 0);
    for (const status of ['confirmed', 'rejected', 'expired']) {
        const terminal = fixture(() => Promise.resolve({ status }));
        await flush(); assert.equal(terminal.calls, 1); assert.equal(terminal.timers.length, 0);
    }
});

test('invalid requests do not retry and malformed successful responses are treated as temporary', async () => {
    const denied = fixture(() => readBookingDepositStatusResponse(Response.json({ error: 'Invalid reference' }, { status: 400 })));
    await flush(); assert.equal(denied.calls, 1); assert.equal(denied.timers.length, 0); assert.equal(denied.errors.at(-1), 'Invalid reference');
    const malformed = fixture(() => readBookingDepositStatusResponse(new Response('not json')), { maxAttempts: 2 });
    await flush(); assert.equal(malformed.timers[0].delay, 10_000); await malformed.next();
    assert.equal(malformed.calls, 2); assert.equal(malformed.timers.length, 0);
});

test('unmount/abort cancels scheduled polls and ignores an in-flight response', async () => {
    const scheduled = fixture(() => Promise.resolve({ status: 'processing', retryAfter: 90 }));
    await flush(); scheduled.controller.abort(); assert.equal(scheduled.timers.length, 0); assert.equal(scheduled.calls, 1);
    let resolve;
    const inFlight = fixture(() => new Promise(done => { resolve = done; }));
    inFlight.controller.abort(); resolve({ status: 'confirmed' }); await flush();
    assert.deepEqual(inFlight.results, []); assert.deepEqual(inFlight.errors, []); assert.deepEqual(inFlight.checking, [true]);
    assert.equal(inFlight.timers.length, 0);
});

test('retry parser accepts seconds and HTTP dates, ignoring invalid or elapsed deadlines', () => {
    const now = Date.parse('2026-12-01T12:00:00Z');
    assert.equal(bookingDepositRetryAfter('30', now), 30);
    assert.equal(bookingDepositRetryAfter('Tue, 01 Dec 2026 12:01:00 GMT', now), 60);
    for (const value of [undefined, null, '', 'invalid', 0, -1, 'Tue, 01 Dec 2026 11:59:00 GMT']) assert.equal(bookingDepositRetryAfter(value, now), null);
});

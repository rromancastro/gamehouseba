import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discoverBookeoCashDiscount } from '../app/lib/bookeoCashDiscount.mjs';

const now = Date.parse('2026-12-03T12:00:00Z');
function setup({ amounts = [8000, 12000], applicable = true, currency = 'ARS', noSlots = false, failedDelete = false, invalidProduct = false } = {}) {
    const calls = [];
    let holds = 0;
    const request = async (path, options) => {
        calls.push({ path, ...options });
        assert.equal(options.captureDashboard, false);
        if (path === '/settings/products') return { data: [{ productId: 'room', type: 'fixed',
            shownToCustomers: !invalidProduct, bookingLimits: [{ peopleCategoryId: 'adults', min: 2, max: 6 }] }] };
        if (path === '/availability/slots') return { data: noSlots ? [] : [{ productId: 'room', eventId: 'event',
            numSeatsAvailable: 6, startTime: '2026-12-04T18:00:00Z' }] };
        if (path === '/holds') {
            assert.equal(options.body.promotionCodeInput, 'SOLO_EFECTIVO');
            assert.equal(options.query.holdDurationSeconds, 30);
            const index = holds++;
            return { id: `hold-${index}`, promotionApplicable: applicable,
                appliedPromotionDiscount: { amount: String(amounts[index]), currency } };
        }
        if (path.startsWith('/holds/')) {
            assert.equal(options.method, 'DELETE');
            if (failedDelete) throw Error('DELETE failed');
            return null;
        }
        throw Error(`Unexpected path: ${path}`);
    };
    return { request, calls };
}

test('derives the current per-player amount from Bookeo, releasing each hold before the next', async () => {
    for (const perPerson of [4000, 5000]) {
        const app = setup({ amounts: [perPerson * 2, perPerson * 3] });
        assert.deepEqual(await discoverBookeoCashDiscount(app.request, now), { code: 'SOLO_EFECTIVO', perPerson });
        assert.deepEqual(app.calls.slice(2).map(call => [call.path, call.method]), [
            ['/holds', 'POST'], ['/holds/hold-0', 'DELETE'], ['/holds', 'POST'], ['/holds/hold-1', 'DELETE'],
        ]);
        assert.deepEqual(app.calls.filter(call => call.path === '/holds').map(call => call.body.participants.numbers[0].number), [2, 3]);
    }
});

test('does not turn flat, variable, invalid or foreign-currency discounts into a per-player estimate', async () => {
    for (const options of [{ amounts: [12000, 12000] }, { amounts: [8000, 15000] }, { applicable: false },
        { amounts: [-1, -1] }, { amounts: [0, 0] }, { currency: 'USD' }, { amounts: ['NaN', 'NaN'] }]) {
        const app = setup(options);
        assert.equal(await discoverBookeoCashDiscount(app.request, now), null);
        assert.equal(app.calls.filter(call => call.path === '/holds').length,
            app.calls.filter(call => call.method === 'DELETE').length);
    }
});

test('no available or eligible sample never creates a hold', async () => {
    for (const options of [{ noSlots: true }, { invalidProduct: true }]) {
        const app = setup(options);
        assert.equal(await discoverBookeoCashDiscount(app.request, now), null);
        assert.equal(app.calls.length, 2);
    }
});

test('cleanup failure stops discovery before creating another hold', async () => {
    const app = setup({ failedDelete: true });
    await assert.rejects(discoverBookeoCashDiscount(app.request, now), /DELETE failed/);
    assert.equal(app.calls.filter(call => call.path === '/holds').length, 1);
});

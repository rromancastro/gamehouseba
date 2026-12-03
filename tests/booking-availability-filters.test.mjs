import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPublicBookingAvailability } from '../app/lib/availabilitySlots.mjs';

test('opening all rooms after a single-room view retains availability without another provider fetch', async () => {
    const signal = new AbortController().signal;
    const available = ['infiltrados', 'el-otro-lado', 'barber-shop'].map(productId => ({
        productId, eventId: productId, startTime: '2026-12-04T18:00:00-03:00', numSeatsAvailable: 6,
    }));
    const calls = [];
    const snapshot = await loadPublicBookingAvailability(async (params, passedSignal) => {
        assert.equal(passedSignal, signal);
        assert.equal(params.has('productId'), false);
        calls.push(params.get('action'));
        return params.get('action') === 'publicSlots' ? available : [];
    }, signal);

    const shown = room => snapshot.filter(slot => !room || slot.productId === room);
    assert.equal(shown('infiltrados').length, 1);
    assert.deepEqual(shown(null).map(slot => slot.productId), available.map(slot => slot.productId));
    assert.ok(shown(null).every(slot => slot.numSeatsAvailable > 0));
    assert.deepEqual(calls, ['publicSlots', 'publicOccupiedSlots']);
});

test('the complete snapshot still marks booked times as unavailable and preserves other rooms', async () => {
    const time = '2026-12-04T18:00:00-03:00';
    const snapshot = await loadPublicBookingAvailability(async params => params.get('action') === 'publicSlots'
        ? [{ productId: 'a', startTime: time, numSeatsAvailable: 6 }, { productId: 'b', startTime: time, numSeatsAvailable: 6 }]
        : [{ productId: 'a', startTime: time }, { productId: 'c', startTime: time }]);
    assert.equal(snapshot.find(slot => slot.productId === 'a').numSeatsAvailable, 0);
    assert.equal(snapshot.find(slot => slot.productId === 'b').numSeatsAvailable, 6);
    assert.equal(snapshot.find(slot => slot.productId === 'c').numSeatsAvailable, 0);
});

test('failed availability reads never produce a partial snapshot of apparently empty rooms', async () => {
    await assert.rejects(loadPublicBookingAvailability(async params => {
        if (params.get('action') === 'publicOccupiedSlots') throw Error('Availability unavailable');
        return [{ productId: 'a', startTime: '2026-12-04T18:00:00-03:00', numSeatsAvailable: 6 }];
    }), /Availability unavailable/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBookingCalendarUrl } from '../app/lib/bookingCalendar.mjs';

test('calendar preserves the real overnight date and Buenos Aires timezone', () => {
    const url = new URL(buildBookingCalendarUrl({ roomName: 'El Otro Lado', siteAddress: 'Paraná 1022, CABA',
        startTime: '2026-12-06T01:15:00-03:00', endTime: '2026-12-06T02:15:00-03:00', details: 'Arrive early\n4 players' }));
    assert.equal(url.origin, 'https://calendar.google.com');
    assert.equal(url.searchParams.get('dates'), '20261206T041500Z/20261206T051500Z');
    assert.equal(url.searchParams.get('ctz'), 'America/Argentina/Buenos_Aires');
    assert.equal(url.searchParams.get('location'), 'Paraná 1022, CABA');
    assert.equal(url.searchParams.get('details'), 'Arrive early\n4 players');
});

test('calendar computes the end when unavailable or invalid', () => {
    for (const endTime of [undefined, 'invalid', '2026-12-05T20:00:00-03:00']) {
        const url = new URL(buildBookingCalendarUrl({ roomName: 'Room', startTime: '2026-12-05T23:30:00-03:00', endTime, durationMinutes: 60 }));
        assert.equal(url.searchParams.get('dates'), '20261206T023000Z/20261206T033000Z');
    }
});

test('calendar omits links without a valid booking timestamp', () => {
    for (const startTime of [undefined, '', null, 'invalid']) {
        assert.equal(buildBookingCalendarUrl({ roomName: 'Room', startTime }), null);
    }
});

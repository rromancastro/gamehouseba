import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBookingOvernightSlot, getBookingSlotDisplayDate } from '../app/lib/bookingSlotDates.mjs';
import { requiresBookingDeposit } from '../app/lib/bookingDepositPolicy.mjs';
import { getBookingConfirmationDetails } from '../app/lib/bookingConfirmationDetails.mjs';

const key = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()];

test('Monday 01:00 and 01:15 appear on Sunday across browser timezones', () => {
    const previous = process.env.TZ;
    try {
        for (const zone of ['America/Argentina/Buenos_Aires', 'UTC', 'America/Los_Angeles', 'Asia/Tokyo']) {
            process.env.TZ = zone;
            for (const minute of ['00', '15']) {
                const time = `2026-12-07T01:${minute}:00-03:00`;
                assert.equal(isBookingOvernightSlot(time), true);
                assert.deepEqual(key(getBookingSlotDisplayDate(time)), [2026, 12, 6]);
                assert.equal(requiresBookingDeposit(time), false);
                const details = getBookingConfirmationDetails({ booking: { startTime: time } });
                assert.match(details.pdfTime, /^TRASNOCHE /);
                assert.equal(details.dateLabel, 'lunes, 7 de diciembre de 2026');
            }
        }
    } finally {
        if (previous === undefined) delete process.env.TZ;
        else process.env.TZ = previous;
    }
});

test('existing Friday and Saturday late nights retain their calendar grouping', () => {
    for (const [time, expected] of [
        ['2026-12-05T01:00:00-03:00', [2026, 12, 4]],
        ['2026-12-06T01:15:00-03:00', [2026, 12, 5]],
    ]) {
        assert.equal(isBookingOvernightSlot(time), true);
        assert.deepEqual(key(getBookingSlotDisplayDate(time)), expected);
    }
});

test('normal Monday times and other weekday mornings stay on their actual day', () => {
    for (const time of ['2026-12-07T00:00:00-03:00', '2026-12-07T01:30:00-03:00', '2026-12-07T19:00:00-03:00', '2026-12-08T01:00:00-03:00']) {
        assert.equal(isBookingOvernightSlot(time), false);
        assert.equal(getBookingSlotDisplayDate(time).getDate(), Number(time.slice(8, 10)));
    }
    for (const time of [null, undefined, '', 'invalid']) assert.equal(isBookingOvernightSlot(time), false);
});

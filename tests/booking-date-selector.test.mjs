import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingDateKey, getBookingDayOptions } from '../app/lib/bookingDateSelector.mjs';

test('the strip starts today and includes two disabled days after the booking window', () => {
    const today = new Date(2026, 11, 3, 18, 45);
    const max = new Date(2026, 11, 18);
    const days = getBookingDayOptions(today, max);
    assert.equal(days.length, 18);
    assert.deepEqual(days.filter(day => day.past), []);
    assert.equal(days[0].key, '2026-12-03');
    assert.equal(days.find(day => day.today).key, '2026-12-03');
    assert.equal(days.filter(day => !day.past && !day.beyond).length, 16);
    assert.deepEqual(days.filter(day => day.beyond).map(day => day.key), ['2026-12-19', '2026-12-20']);
    assert.equal(days.at(-3).key, '2026-12-18');
    assert.equal(today.getHours(), 18);
    assert.equal(max.getDate(), 18);
});

test('deposit markers include Fridays and Saturdays and no other weekdays', () => {
    const days = getBookingDayOptions(new Date(2026, 11, 3), new Date(2026, 11, 18));
    assert.deepEqual(days.filter(day => day.depositDay).map(day => day.key), ['2026-12-04', '2026-12-05', '2026-12-11', '2026-12-12', '2026-12-18', '2026-12-19']);
    for (const day of days) assert.equal(day.depositDay, [5, 6].includes(day.date.getDay()));
});

test('date options remain consecutive across leap days and year boundaries', () => {
    const leap = getBookingDayOptions(new Date(2028, 2, 1), new Date(2028, 2, 2));
    assert.deepEqual(leap.map(day => day.key), ['2028-03-01', '2028-03-02', '2028-03-03', '2028-03-04']);
    const year = getBookingDayOptions(new Date(2026, 11, 31), new Date(2027, 0, 2));
    assert.deepEqual(year.map(day => day.key), ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']);
    assert.equal(bookingDateKey(new Date(2027, 0, 2, 23, 59)), '2027-01-02');
});

import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { countPlayers, resetBookingAnalyticsForTests, trackDepositPurchase, trackJourney } from '../app/lib/bookingAnalytics.mjs';

const browser = (stored = {}) => ({ dataLayer: [], localStorage: {
    getItem: key => stored[key] ?? null, setItem: (key, value) => { stored[key] = value; } } });
const names = w => w.dataLayer.filter(e => e.event).map(e => e.event);
beforeEach(resetBookingAnalyticsForTests);

test('journey steps keep order, clear ecommerce and send ARS', () => {
    const w = browser();
    const slot = { roomKey: 'paranaAirlines', value: 140000, onceKey: 'p|t' };
    trackJourney('view_item', { roomKey: 'paranaAirlines' }, w);
    trackJourney('add_to_cart', slot, w);
    trackJourney('begin_checkout', slot, w);
    assert.deepEqual(names(w), ['view_item', 'add_to_cart', 'begin_checkout']);
    assert.equal(w.dataLayer.filter(e => e.ecommerce === null).length, 3);
    assert.equal(w.dataLayer.at(-1).ecommerce.currency, 'ARS');
    assert.equal(w.dataLayer.at(-1).ecommerce.value, 140000);
    assert.equal(w.dataLayer.at(-1).ecommerce.items[0].item_name, 'Paraná Airlines');
    assert.equal('value' in w.dataLayer[1].ecommerce, false);
});

test('same room and retries do not repeat, a new slot does', () => {
    const w = browser();
    trackJourney('view_item', { roomKey: 'guardian' }, w);
    trackJourney('view_item', { roomKey: 'guardian' }, w);
    trackJourney('begin_checkout', { roomKey: 'guardian', onceKey: 'a' }, w);
    trackJourney('begin_checkout', { roomKey: 'guardian', onceKey: 'a' }, w);
    trackJourney('begin_checkout', { roomKey: 'guardian', onceKey: 'b' }, w);
    assert.deepEqual(names(w), ['view_item', 'begin_checkout', 'begin_checkout']);
});

test('unknown events, missing rooms and no browser are ignored', () => {
    const w = browser();
    assert.equal(trackJourney('purchase', { roomKey: 'guardian' }, w), false);
    assert.equal(trackJourney('view_item', {}, w), false);
    assert.equal(trackJourney('view_item', { roomKey: 'guardian' }, null), false);
    assert.equal(w.dataLayer.length, 0);
});

test('deposit purchase is sent once with the full booking value', () => {
    const stored = {};
    const w = browser(stored);
    const data = { bookingNumber: '1506', value: 140000, roomName: 'El Otro Lado', players: 4 };
    assert.equal(trackDepositPurchase(data, w), true);
    assert.equal(trackDepositPurchase(data, w), false);
    resetBookingAnalyticsForTests(); // reload
    assert.equal(trackDepositPurchase(data, browser(stored)), false);
    assert.deepEqual(w.dataLayer, [{ event: 'booking_purchase', event_id: 'bk_1506', transaction_id: '1506',
        value: 140000, currency: 'ARS', content_name: 'El Otro Lado', num_items: 4, payment_type: 'deposit' }]);
});

test('test payments and bookings without number are not purchases', () => {
    const w = browser();
    assert.equal(trackDepositPurchase({ bookingNumber: '1', value: 100000, testMode: true }, w), false);
    assert.equal(trackDepositPurchase({}, w), false);
    assert.equal(w.dataLayer.length, 0);
});

test('blocked storage or a broken data layer never throws', () => {
    const blocked = { dataLayer: [], get localStorage() { throw new Error('blocked'); } };
    assert.equal(trackDepositPurchase({ bookingNumber: '2', value: 100000 }, blocked), true);
    assert.equal(trackJourney('add_to_cart', { roomKey: 'guardian', onceKey: 'z' }, Object.freeze({})), false);
});

test('players are added from Bookeo participants', () => {
    assert.equal(countPlayers({ participants: { numbers: [{ number: 3 }, { number: '1' }] } }), 4);
    assert.equal(countPlayers({}), 0);
});

test('failed queue writes remain retryable for purchases and journey steps', () => {
    const w = browser();
    const broken = Object.freeze({});
    const purchase = { bookingNumber: 'retry', value: 140000 };
    assert.equal(trackDepositPurchase(purchase, broken), false);
    assert.equal(trackDepositPurchase(purchase, w), true);
    assert.equal(trackDepositPurchase(purchase, w), false);
    assert.equal(trackJourney('view_item', { roomKey: 'guardian' }, broken), false);
    assert.equal(trackJourney('view_item', { roomKey: 'guardian' }, w), true);
    const slot = { roomKey: 'guardian', onceKey: 'retry-slot' };
    assert.equal(trackJourney('add_to_cart', slot, broken), false);
    assert.equal(trackJourney('add_to_cart', slot, w), true);
});

test('missing totals never consume the purchase; later authoritative totals can be sent', () => {
    const stored = {};
    const w = browser(stored);
    for (const value of [undefined, null, '', '140000', NaN, Infinity, -1]) {
        assert.equal(trackDepositPurchase({ bookingNumber: 'incomplete', value }, w), false);
    }
    assert.deepEqual(w.dataLayer, []);
    assert.deepEqual(stored, {});
    resetBookingAnalyticsForTests();
    assert.equal(trackDepositPurchase({ bookingNumber: 'incomplete', value: 140000 }, browser(stored)), true);
    assert.equal(stored.gh_purchase_incomplete, '1');
});

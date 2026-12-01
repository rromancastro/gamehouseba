import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areBookingDepositsEnabled, isValidBookingDepositAmount, getBookingDepositAmount, getBookingDepositCheckoutMode, getBookingDepositSiteUrl } from '../app/lib/bookingDepositConfig.mjs';
import { formatBookingDepositAmount } from '../app/lib/bookingDepositPolicy.mjs';

test('reservation deposits require explicit opt-in and are disabled on an existing hosting by default', () => {
    for (const value of [undefined, '', 'false', '1', 'TRUE', true]) {
        assert.equal(areBookingDepositsEnabled({ BOOKING_DEPOSITS_ENABLED: value }), false);
    }
    assert.equal(areBookingDepositsEnabled({}), false);
    assert.equal(areBookingDepositsEnabled({ BOOKING_DEPOSITS_ENABLED: 'true' }), true);
});

test('normal hosting retains 30000 unless an explicit server setting changes the deposit', () => {
    assert.equal(getBookingDepositAmount({}), 30000);
    assert.equal(getBookingDepositAmount({ BOOKING_DEPOSIT_AMOUNT_ARS: '1' }), 1);
    assert.equal(getBookingDepositAmount({ BOOKING_DEPOSIT_AMOUNT_ARS: '3' }), 3);
    assert.equal(getBookingDepositAmount({ BOOKING_DEPOSIT_AMOUNT_ARS: '50000' }), 50000);
    for (const value of ['0', '-1', '1.5', 'invalid', 'Infinity', '9007199254740992']) {
        assert.throws(() => getBookingDepositAmount({ BOOKING_DEPOSIT_AMOUNT_ARS: value }), /entero positivo/);
    }
    for (const value of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '30000', null]) {
        assert.equal(isValidBookingDepositAmount(value), false);
    }
    assert.equal(isValidBookingDepositAmount(50000), true);
    assert.equal(formatBookingDepositAmount(1), '$1 ARS');
    assert.equal(formatBookingDepositAmount(3), '$3 ARS');
    assert.equal(formatBookingDepositAmount(30000), '$30.000 ARS');
});

test('deposit checkout mode can use live payments without changing gift card mode', () => {
    const environment = { MP_CHECKOUT_MODE: 'test', BOOKING_DEPOSIT_CHECKOUT_MODE: 'production' };
    assert.equal(getBookingDepositCheckoutMode(environment), 'production');
    assert.equal(environment.MP_CHECKOUT_MODE, 'test');
    assert.equal(getBookingDepositCheckoutMode({ MP_CHECKOUT_MODE: 'test' }), 'test');
    assert.throws(() => getBookingDepositCheckoutMode({ BOOKING_DEPOSIT_CHECKOUT_MODE: 'invalid' }), /inválido/);
});

test('Vercel callbacks use the current deployment instead of the old production hosting', () => {
    const req = new Request('https://trial.vercel.app/api/bookeo');
    assert.equal(getBookingDepositSiteUrl(req, { VERCEL: '1', NEXT_PUBLIC_SITE_URL: 'https://www.gamehouseba.com' }), 'https://trial.vercel.app');
    assert.equal(getBookingDepositSiteUrl(req, { NEXT_PUBLIC_SITE_URL: 'https://www.gamehouseba.com/' }), 'https://www.gamehouseba.com');
    assert.equal(getBookingDepositSiteUrl(req, { VERCEL: '1', BOOKING_DEPOSIT_SITE_URL: 'https://stable-trial.vercel.app/' }), 'https://stable-trial.vercel.app');
});

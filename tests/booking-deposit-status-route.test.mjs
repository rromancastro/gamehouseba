import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SourceTextModule, SyntheticModule } from 'node:vm';
import * as depositReturn from '../app/lib/bookingDepositReturn.mjs';
import { NextRequest } from 'next/server.js';

async function loadRoute(file, mocks) {
    const root = new SourceTextModule(await readFile(new URL(file, import.meta.url), 'utf8'));
    await root.link(async name => {
        const values = name === '@/app/lib/bookingDepositReturn.mjs' ? depositReturn : mocks[name];
        assert.ok(values, 'Missing mock ' + name);
        const dependency = new SyntheticModule(Object.keys(values), function () {
            for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        });
        await dependency.link(() => {}); await dependency.evaluate(); return dependency;
    });
    await root.evaluate(); return root.namespace;
}

const request = () => new Request('https://gamehouseba.com/api/booking-deposit', {
    method: 'POST', body: JSON.stringify({ reference: 'private-reference', token: 'private-token' }),
});

test('status errors retain the paid-booking message and retry deadline without caching', async () => {
    const route = await loadRoute('../app/api/booking-deposit/route.js', {
        '@/app/lib/bookingDeposits': { getBookingDepositStatus: async () => {
            throw Object.assign(Error('Payment received; booking needs confirmation.'), { status: 503, retryAfter: 90.1 });
        } },
        '@/app/lib/bookeoRouteSecurity': { checkBookeoRateLimit: () => ({ allowed: true }), rateLimitResponse: () => { throw Error('Unexpected limit'); } },
    });
    const response = await route.POST(request());
    assert.equal(response.status, 503); assert.equal(response.headers.get('Retry-After'), '91');
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'Payment received; booking needs confirmation.', retryAfter: 91 });
});

test('processing status carries the persisted retry delay and never exposes a checkout link', async () => {
    const status = { status: 'processing', retryAfter: 60, amount: 3 };
    const route = await loadRoute('../app/api/booking-deposit/route.js', {
        '@/app/lib/bookingDeposits': { getBookingDepositStatus: async () => status },
        '@/app/lib/bookeoRouteSecurity': { checkBookeoRateLimit: () => ({ allowed: true }), rateLimitResponse: () => { throw Error('Unexpected limit'); } },
    });
    const response = await route.POST(request());
    assert.equal(response.status, 200); assert.deepEqual(await response.json(), status);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
});

test('status reads its reference-specific HttpOnly cookie without exposing the token to React', async () => {
    const reference = 'booking-deposit-12345678-1234-1234-1234-123456789abc';
    let received;
    const route = await loadRoute('../app/api/booking-deposit/route.js', {
        '@/app/lib/bookingDeposits': { getBookingDepositStatus: async input => {
            received = input; return { status: 'pending' };
        } },
        '@/app/lib/bookeoRouteSecurity': { checkBookeoRateLimit: () => ({ allowed: true }), rateLimitResponse: () => {} },
    });
    const response = await route.POST(new NextRequest('https://gamehouseba.com/api/booking-deposit', {
        method: 'POST', headers: { cookie: `${depositReturn.bookingDepositCookieName(reference)}=private-token; unrelated=wrong` },
        body: JSON.stringify({ reference }),
    }));
    assert.equal(response.status, 200);
    assert.deepEqual(received, { reference, token: 'private-token' });
    assert.equal(JSON.stringify(await response.json()).includes('private-token'), false);
    await route.POST(new NextRequest('https://gamehouseba.com/api/booking-deposit', {
        method: 'POST', headers: { cookie: `${depositReturn.bookingDepositCookieName(reference)}=private-token` },
        body: JSON.stringify({ reference: reference.replace('12345678', '87654321') }),
    }));
    assert.equal(received.token, undefined);
});

test('webhook asks for another delivery with the same cooldown for processing and thrown failures', async () => {
    for (const throws of [false, true]) {
        const route = await loadRoute('../app/api/booking-deposit-webhook/route.js', {
            '@/app/lib/bookingDeposits': { confirmBookingDeposit: async () => {
                if (throws) throw Object.assign(Error('Temporary confirmation failure'), { status: 503, retryAfter: 75 });
                return { status: 'processing', retryAfter: 75 };
            } },
        });
        const response = await route.POST(new Request('https://gamehouseba.com/api/booking-deposit-webhook', {
            method: 'POST', body: JSON.stringify({ type: 'payment', data: { id: '123' } }),
        }));
        assert.equal(response.status, 503); assert.equal(response.headers.get('Retry-After'), '75');
        assert.deepEqual(await response.json(), { received: false });
    }
});

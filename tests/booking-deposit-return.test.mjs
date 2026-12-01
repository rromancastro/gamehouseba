import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SourceTextModule, SyntheticModule } from 'node:vm';
import { NextRequest, NextResponse } from 'next/server.js';
import * as depositReturn from '../app/lib/bookingDepositReturn.mjs';

const reference = 'booking-deposit-12345678-1234-1234-1234-123456789abc';
const token = 'a'.repeat(64);

async function proxy() {
    let localeCalls = 0;
    const loaded = new SourceTextModule(await readFile(new URL('../proxy.js', import.meta.url), 'utf8'));
    const mocks = {
        'next-intl/middleware': { default: () => () => { localeCalls += 1; return NextResponse.next(); } },
        'next/server': { NextResponse },
        './app/lib/bookingDepositReturn.mjs': depositReturn,
    };
    await loaded.link(async name => {
        const values = mocks[name];
        const dependency = new SyntheticModule(Object.keys(values), function () {
            for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        });
        await dependency.link(() => {}); await dependency.evaluate(); return dependency;
    });
    await loaded.evaluate();
    return { run: loaded.namespace.default, get localeCalls() { return localeCalls; } };
}

test('MP returns redirect before rendering, hide credentials in HttpOnly cookies and survive reloads', async () => {
    const app = await proxy();
    for (const locale of ['es', 'en']) {
        const response = app.run(new NextRequest(`https://gamehouseba.com/${locale}/reservar/pago?reference=${reference}&token=${token}&payment_id=123&collection_status=approved`));
        assert.equal(response.status, 303);
        assert.equal(response.headers.get('location'), `https://gamehouseba.com/${locale}/reservar/pago?reference=${reference}`);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
        assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
        const cookie = response.cookies.get(depositReturn.bookingDepositCookieName(reference));
        assert.equal(cookie.value, token);
        assert.equal(cookie.httpOnly, true); assert.equal(cookie.secure, true);
        assert.equal(cookie.sameSite, 'lax'); assert.equal(cookie.path, '/api/booking-deposit');
        assert.ok(cookie.maxAge > 0);
        assert.equal(await response.text(), '');
    }
    assert.equal(app.localeCalls, 0);
    app.run(new NextRequest(`https://gamehouseba.com/es/reservar/pago?reference=${reference}`));
    assert.equal(app.localeCalls, 1);
});

test('malformed credentials are stripped without setting a cookie or redirecting off site', async () => {
    const app = await proxy();
    for (const query of [`reference=${reference}&token=invalid`, `reference=https://evil.example&token=${token}`]) {
        const response = app.run(new NextRequest(`https://gamehouseba.com/es/reservar/pago?${query}`));
        const destination = new URL(response.headers.get('location'));
        assert.equal(destination.origin, 'https://gamehouseba.com');
        assert.equal(destination.searchParams.has('token'), false);
        assert.equal(response.cookies.getAll().length, 0);
    }
});

test('cookies are separate for each reservation and local HTTP remains usable', () => {
    const other = reference.replace('12345678', '87654321');
    assert.notEqual(depositReturn.bookingDepositCookieName(reference), depositReturn.bookingDepositCookieName(other));
    assert.equal(depositReturn.bookingDepositCookieName([reference]), null);
    const result = depositReturn.getBookingDepositReturn(new URL(`http://localhost:3000/reservar/pago?reference=${reference}&token=${token}`));
    assert.equal(result.cookie.secure, false);
    assert.equal(result.destination.searchParams.has('token'), false);
    assert.equal(depositReturn.getBookingDepositReturn(new URL(`https://gamehouseba.com/es/salas?token=${token}`)), null);
});

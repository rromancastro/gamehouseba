import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import * as crypto from 'node:crypto';
import { createBookeoRequestError, shouldRefreshBookingAvailability } from '../app/lib/bookeoRequestErrors.mjs';

async function security(environment) {
    const records = new Map();
    let dbAccesses = 0;
    const db = {
        collection: () => ({ doc: (id) => ({ id }) }),
        runTransaction: async (run) => {
            dbAccesses++;
            return run({ get: async (ref) => ({ data: () => records.get(ref.id) }),
                set: (ref, value) => records.set(ref.id, value) });
        },
    };
    const context = createContext({ process: { env: environment }, URL, Response });
    const targetModule = new SourceTextModule(await readFile(new URL('../app/lib/bookeoRouteSecurity.js', import.meta.url), 'utf8'), { context });
    const mocks = { './adminPermissions.mjs': { hasAdminPermission: () => false }, 'node:crypto': crypto,
        '@/app/lib/firebaseAdmin': { getAdminDb: () => db, getAdminAuth: () => ({}) } };
    await targetModule.link(async (name) => {
        const values = mocks[name]; assert.ok(values, name);
        const dep = new SyntheticModule(Object.keys(values), function () {
            for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        }, { context });
        await dep.link(() => {}); await dep.evaluate(); return dep;
    });
    await targetModule.evaluate();
    return { api: targetModule.namespace, records, dbAccesses: () => dbAccesses };
}

test('localhost development uses isolated in-memory quotas and never writes the production rate-limit store', async () => {
    const { api, dbAccesses } = await security({ NODE_ENV: 'development' });
    const req = new Request('http://localhost:3000/api/bookeo');
    for (let i = 0; i < 100; i++) assert.equal((await api.checkSharedBookeoRateLimit(req, 'public-booking', { limit: 5, windowMs: 600_000 })).allowed, true);
    const limit = await api.checkSharedBookeoRateLimit(req, 'public-booking', { limit: 5, windowMs: 600_000 });
    assert.equal(limit.allowed, false); assert.ok(limit.retryAfter > 0);
    assert.equal(dbAccesses(), 0);
});

test('production keeps its original booking quota even when the request claims localhost', async () => {
    const { api, dbAccesses } = await security({ NODE_ENV: 'production' });
    const req = new Request('http://localhost:3000/api/bookeo');
    for (let i = 0; i < 5; i++) assert.equal((await api.checkSharedBookeoRateLimit(req, 'public-booking', { limit: 5, windowMs: 600_000 })).allowed, true);
    assert.equal((await api.checkSharedBookeoRateLimit(req, 'public-booking', { limit: 5, windowMs: 600_000 })).allowed, false);
    assert.equal(dbAccesses(), 6);
});

test('non-loopback development requests retain production quotas and localhost cannot exhaust them', async () => {
    const { api } = await security({ NODE_ENV: 'development' });
    const local = new Request('http://127.0.0.1:3000/api/bookeo');
    const remote = new Request('https://gamehouseba.com/api/bookeo');
    const options = { limit: 2, windowMs: 60_000 };
    for (let i = 0; i < 20; i++) assert.equal(api.checkBookeoRateLimit(local, 'public-availability', options).allowed, true);
    assert.equal(api.checkBookeoRateLimit(remote, 'public-availability', options).allowed, true);
    assert.equal(api.checkBookeoRateLimit(remote, 'public-availability', options).allowed, true);
    assert.equal(api.checkBookeoRateLimit(remote, 'public-availability', options).allowed, false);
});

test('application limits identify their origin and preserve the retry deadline', async () => {
    const { api } = await security({ NODE_ENV: 'production' });
    const response = api.rateLimitResponse(325);
    assert.equal(response.status, 429); assert.equal(response.headers.get('retry-after'), '325');
    const payload = await response.json();
    const error = createBookeoRequestError(response, payload);
    assert.match(error.message, /límite de intentos/); assert.equal(error.retryAfter, 325);
    assert.equal(shouldRefreshBookingAvailability(error), false);
});

test('provider 429 retains its status and retry time even when the JSON lacks a status field', () => {
    const response = Response.json({ error: 'provider busy' }, { status: 429, headers: { 'Retry-After': '120' } });
    const error = createBookeoRequestError(response, { error: 'provider busy' });
    assert.equal(error.status, 429); assert.equal(error.retryAfter, 120);
    assert.match(error.message, /Bookeo pidió una pausa/);
    assert.equal(shouldRefreshBookingAvailability(error), false);
});

test('local disabled actions and service/network failures do not trigger extra availability reads', () => {
    const response = Response.json({}, { status: 503 });
    const error = createBookeoRequestError(response, { error: 'El entorno SQL local tiene desactivadas las reservas y los pagos externos.' });
    assert.match(error.message, /SQL local/);
    assert.equal(shouldRefreshBookingAvailability(error), false);
    assert.equal(shouldRefreshBookingAvailability(Error('Network error')), false);
    assert.equal(shouldRefreshBookingAvailability({ status: 409 }), true);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import { validateBookingStatusUpdate } from '../app/lib/bookingAdminStatus.mjs';
import * as bookingJournal from '../app/lib/bookingChangeJournal.mjs';
import { adminDataStream } from '../app/lib/adminDataStream.mjs';
import { hasAdminPermission } from '../app/lib/adminPermissions.mjs';

const update = { id: '123', estado: 'confirmado', bookingNumber: '123', productId: 'room-1', startTime: '2026-11-11T18:00:00Z' };
async function route({ authFailure = false, writeFailure = false, identity = { uid: 'authenticated', email: 'flucero.gamehouse@gmail.com' } } = {}) {
  const calls = [], timestamps = [], record = { otherField: 'preserved' };
  const db = { collection(name) { assert.equal(name, 'reservas-admin-status'); return { doc(id) { assert.equal(id, update.id); return { async set(fields, options) {
    calls.push({ fields, options }); if (writeFailure) throw Object.assign(Error('private customer payload'), { code: 'UNAVAILABLE' });
    if (options.merge) Object.assign(record, fields);
  } }; } }; } };
  const mocks = {
    '@/app/lib/adminPermissions.mjs': { hasAdminPermission },
    'firebase-admin/firestore': { FieldValue: { serverTimestamp: () => { const stamp = 'SERVER_TIMESTAMP'; timestamps.push(stamp); return stamp; } } },
    '@/app/lib/firebaseAdmin': { getAdminDb: () => db, getAdminAuth: () => ({ verifyIdToken: async (token, revoked) => {
      assert.equal(token, 'test-token'); assert.equal(revoked, true); if (authFailure) throw Error('revoked'); return identity;
    } }) },
    '@/app/lib/bookingAdminStatus.mjs': { validateBookingStatusUpdate },
    '@/app/lib/bookingChangeJournal.mjs': bookingJournal,
    '@/app/lib/adminDataStream.mjs': { adminDataStream },
  };
  const context = createContext({ Response, console: { error() {} } });
  const loadedModule = new SourceTextModule(await readFile(new URL('../app/api/admin/booking-status/route.js', import.meta.url), 'utf8'), { context });
  await loadedModule.link(async name => {
    assert.ok(mocks[name], 'Unexpected import: ' + name);
    const values = mocks[name], dependency = new SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context });
    await dependency.link(() => {}); await dependency.evaluate(); return dependency;
  });
  await loadedModule.evaluate();
  const request = (body = update, authorization = 'Bearer test-token') => new Request('http://localhost/api/admin/booking-status', { method: 'PUT', headers: { Authorization: authorization, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { put: loadedModule.namespace.PUT, request, calls, record, timestamps };
}
test('status payloads preserve identifiers, metadata types and the original date string', () => {
  assert.deepEqual(validateBookingStatusUpdate(update), update);
  const partial = { ...update, id: 'room-2026-11-11T18:00:00Z', bookingNumber: '', productId: 123, startTime: '' };
  assert.deepEqual(validateBookingStatusUpdate(partial), partial);
  for (const invalid of [null, [], { ...update, id: '../other' }, { ...update, id: '__reserved__' }, { ...update, id: 'é'.repeat(751) }, { ...update, estado: 'other' }, { ...update, startTime: 'invalid' }, { ...update, productId: {} }, { ...update, bookingNumber: null }, { ...update, updatedAt: 0 }]) {
    assert.throws(() => validateBookingStatusUpdate(invalid), /INVALID_BOOKING_STATUS/);
  }
});
test('unauthenticated and revoked requests cannot read or modify status documents', async () => {
  for (const [authorization, authFailure] of [['', false], ['Basic test-token', false], ['Bearer ', false], ['Bearer test-token', true]]) {
    const api = await route({ authFailure });
    assert.equal((await api.put(api.request(update, authorization))).status, 401);
    assert.equal(api.calls.length, 0); assert.equal(api.timestamps.length, 0);
  }
});
test('employees and Macarena can manage reservations while other partners cannot', async () => {
  for (const identity of [{ uid: 'flor', email: 'flucero.gamehouse@gmail.com' }, { uid: 'emi', email: 'emilianotaffarel50@gmail.com' }, { uid: 'maca', email: 'gamehouse@admin.com' }]) {
    const api = await route({ identity }), response = await api.put(api.request());
    assert.equal(response.status, 200); assert.match(response.headers.get('cache-control'), /no-store/);
    assert.deepEqual(await response.json(), update);
    assert.equal(api.record.otherField, 'preserved'); assert.equal(api.record.updatedAt, 'SERVER_TIMESTAMP');
    assert.equal(api.record.id, undefined); assert.equal(api.record.estado, 'confirmado');
    assert.equal(api.calls.length, 1); assert.equal(api.calls[0].options.merge, true);
  }
  for (const identity of [{ uid: 'ivan', email: 'ivan.gamehouse1022@gmail.com' }, { uid: 'no-email' }]) {
    const api = await route({ identity });
    assert.equal((await api.put(api.request())).status, 403); assert.equal(api.calls.length, 0);
  }
});
test('malformed JSON, injected fields and invalid statuses are rejected before storage access', async () => {
  const api = await route();
  for (const value of [{ ...update, estado: 'paid' }, { ...update, id: '' }, { ...update, updatedAt: 123 }]) assert.equal((await api.put(api.request(value))).status, 400);
  const malformed = new Request('http://localhost/api/admin/booking-status', { method: 'PUT', headers: { Authorization: 'Bearer test-token' }, body: '{' });
  assert.equal((await api.put(malformed)).status, 400); assert.equal(api.calls.length, 0);
});
test('storage failure returns a retryable error without exposing customer values', async () => {
  const api = await route({ writeFailure: true }), response = await api.put(api.request());
  assert.equal(response.status, 503); assert.match(response.headers.get('cache-control'), /no-store/);
  assert.doesNotMatch(await response.text(), /private customer payload|UNAVAILABLE/);
});

async function panel({ cancelFails = false, statusFails = false } = {}) {
  const source = await readFile(new URL('../app/[locale]/components/AdminComponent.jsx', import.meta.url), 'utf8');
  const handler = source.slice(source.indexOf('    const setReservaStatus = async '), source.indexOf('    const renderReservaState = '));
  assert.ok(handler.includes('const setReservaStatus = async'));
  const requests = [], stored = new Map(), booking = { bookingNumber: '123', productId: 'room-1', startTime: update.startTime }, state = { bookings: [booking], statuses: {} };
  const context = createContext({ URLSearchParams, Error, user: { getIdToken: async () => 'test-token' },
    getBookingKey: b => b.bookingNumber, getBookingProductId: b => b.productId, getBookingStartTime: b => b.startTime,
    isBookingCanceled: b => !!b.canceled, getReservaEstado: () => 'pendiente',
    setSavingReservaId: value => { state.saving = value; }, setActiveReservaActionsId: value => { state.active = value; },
    setReservasError: value => { state.error = value; }, setStoredReservaStatus: (id, value) => stored.set(id, value),
    setBookeoBookings: change => { state.bookings = change(state.bookings); },
    setReservaStatuses: change => { state.statuses = change(state.statuses); },
    fetch: async (url, options) => {
      requests.push({ url, ...options });
      return options.method === 'DELETE'
        ? Response.json(cancelFails ? { error: 'cancel failed' } : { success: true }, { status: cancelFails ? 503 : 200 })
        : Response.json(statusFails ? { error: 'status failed' } : update, { status: statusFails ? 503 : 200 });
    },
  });
  const loadedModule = new SourceTextModule(handler + '\nexport { setReservaStatus };', { context }); await loadedModule.link(() => {}); await loadedModule.evaluate();
  return { setStatus: estado => loadedModule.namespace.setReservaStatus(booking, estado), state, stored, requests };
}
test('a confirmed panel status uses the authenticated API and never calls Bookeo', async () => {
  const ui = await panel(); await ui.setStatus('confirmado');
  assert.equal(ui.requests.length, 1); assert.equal(ui.requests[0].url, '/api/admin/booking-status');
  assert.equal(ui.requests[0].headers.Authorization, 'Bearer test-token'); assert.deepEqual(JSON.parse(ui.requests[0].body), update);
  assert.equal(ui.stored.get('123'), 'confirmado'); assert.equal(ui.state.saving, '');
});
test('a rejected Bookeo cancellation never writes a canceled status', async () => {
  const ui = await panel({ cancelFails: true }); await ui.setStatus('cancelado');
  assert.equal(ui.requests.length, 1); assert.equal(ui.requests[0].method, 'DELETE');
  assert.equal(ui.stored.size, 0); assert.equal(ui.state.error, 'cancel failed'); assert.equal(ui.state.saving, '');
});
test('a completed Bookeo cancellation remains reflected locally if status synchronization fails', async () => {
  const ui = await panel({ statusFails: true }); await ui.setStatus('cancelado');
  assert.deepEqual(ui.requests.map(r => r.method), ['DELETE', 'PUT']);
  assert.equal(ui.state.bookings[0].canceled, true); assert.equal(ui.stored.get('123'), 'cancelado');
  assert.equal(ui.state.statuses['123'], 'cancelado'); assert.match(ui.state.error, /no se pudo sincronizar/);
  assert.equal(ui.state.saving, ''); assert.equal(ui.state.active, '');
});

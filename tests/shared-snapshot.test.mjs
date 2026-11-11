import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSnapshotPool } from '../app/lib/sharedSnapshot.mjs';

function fixture() {
  const scheduled = new Set(), callbacks = []; let starts = 0, stops = 0;
  const subscribe = createSnapshotPool({ schedule: callback => { scheduled.add(callback); return callback; }, cancel: callback => scheduled.delete(callback), defer: callback => callback() });
  const start = (next, failure) => { starts++; callbacks.push({ next, failure }); return () => { stops++; }; };
  return { subscribe, start, callbacks, scheduled, starts: () => starts, stops: () => stops, expire: () => { const tasks = [...scheduled]; scheduled.clear(); for (const task of tasks) task(); } };
}
test('many browser reconnects and simultaneous panels reuse one database listener and its current snapshot', () => {
  const db = fixture(), first = [], second = [];
  let stop = db.subscribe('bookings:day-1', db.start, value => first.push(value));
  db.callbacks[0].next({ version: 1 }); stop();
  for (let i = 0; i < 25; i++) { stop = db.subscribe('bookings:day-1', db.start, value => second.push(value)); stop(); }
  assert.equal(db.starts(), 1); assert.equal(db.stops(), 0); assert.equal(second.length, 25); assert.equal(second.at(-1).version, 1);
  const stop1 = db.subscribe('bookings:day-1', db.start, value => first.push(value)), stop2 = db.subscribe('bookings:day-1', db.start, value => second.push(value));
  db.callbacks[0].next({ version: 2 }); assert.equal(first.at(-1).version, 2); assert.equal(second.at(-1).version, 2);
  stop1(); db.expire(); assert.equal(db.stops(), 0); stop2(); db.expire(); assert.equal(db.stops(), 1);
  db.subscribe('bookings:day-1', db.start, () => {}); assert.equal(db.starts(), 2);
});
test('different query scopes stay separate, and listener failures evict the shared snapshot', () => {
  const db = fixture(), failed = [];
  db.subscribe('day-1', db.start, () => {}, cause => failed.push(cause.code));
  db.subscribe('day-2', db.start, () => {}); assert.equal(db.starts(), 2);
  db.callbacks[0].failure({ code: 'TEST_ONLY' }); assert.deepEqual(failed, ['TEST_ONLY']); assert.equal(db.stops(), 1);
  const values = []; db.subscribe('day-1', db.start, value => values.push(value)); assert.equal(values.length, 0); assert.equal(db.starts(), 3);
  db.callbacks[2].next('fresh'); assert.deepEqual(values, ['fresh']);
});
test('disconnecting one panel does not end the listener used by another panel', () => {
  const db = fixture(); let first = 0, second = 0;
  const stop = db.subscribe('messages', db.start, () => first++); db.subscribe('messages', db.start, () => second++);
  stop(); stop(); db.callbacks[0].next({}); assert.equal(first, 0); assert.equal(second, 1); assert.equal(db.starts(), 1); assert.equal(db.scheduled.size, 0);
});

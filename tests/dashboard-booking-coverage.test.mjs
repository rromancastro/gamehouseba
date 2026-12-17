import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planBookingCoverage, refreshBookingCoverage } from '../app/lib/dashboard/bookingCoverage.mjs';

const NOW = Date.parse('2026-11-12T04:00:00Z');
const covered = [{ range_start_utc: '2026-10-01 03:00:00.000', range_end_utc: '2026-11-12 02:59:59.999' }];
function database(runs = covered, acquired = 1) {
  const state = new Map(), queries = [];
  return { state, queries,
    query: async sql => {
      queries.push(sql);
      if (sql.includes('GET_LOCK')) return [[{ acquired }]];
      if (sql.startsWith('SELECT range')) return [runs];
      return [[]];
    },
    execute: async (sql, args) => {
      queries.push(sql);
      if (sql.startsWith('SELECT state_value')) return [[state.has(args[0]) ? { state_value: state.get(args[0]) } : undefined].filter(Boolean)];
      if (sql.startsWith('INSERT INTO dashboard_sync_state')) state.set(args[0], JSON.parse(args[1]));
      return [{}];
    },
  };
}
const payload = (page, totalPages = 2, totalItems = 2) => ({
  data: [{ bookingNumber: String(page), startTime: '2026-11-12T20:00:00-03:00' }],
  info: { totalPages, totalItems, pageNavigationToken: 'token' },
});

test('planner recovers missing days across month boundaries and uses Buenos Aires midnight', () => {
  const runs = [{ range_start_utc: '2026-10-01 03:00:00.000', range_end_utc: '2026-11-11 02:59:59.999' }];
  assert.deepEqual(planBookingCoverage(runs, NOW), [
    { from: '2026-11-11', through: '2026-11-11' },
    { from: '2026-11-12', through: '2026-11-30' },
  ]);
  const tasks = planBookingCoverage([], Date.parse('2026-12-01T02:00:00Z'));
  assert.deepEqual(tasks.at(-1), { from: '2026-11-30', through: '2026-12-01' });
  assert.equal(tasks[0].from, '2026-10-25');
  assert.ok(tasks.slice(0,-1).every(t => Date.parse(t.through) - Date.parse(t.from) < 7 * 86400000));
  assert.equal(planBookingCoverage([],Date.parse('2026-12-01T12:00:00Z')).at(-1).through,'2026-12-31');
});

test('publishes coverage only after all pages, throttles and skips a completed daily task', async () => {
  const db = database(), requests = [], saves = [], sleeps = [];
  let clock = NOW;
  const options = { db, now: () => clock, sleep: async ms => { sleeps.push(ms); clock += ms; },
    request: async (path, options) => { requests.push({ path, ...options }); return payload(requests.length); },
    save: async (...args) => { assert.notEqual(args[4], undefined); saves.push(args); },
  };
  assert.equal((await refreshBookingCoverage(options)).completed, 1);
  assert.deepEqual(sleeps, [20000]);
  assert.equal(requests[0].query.startTime, '2026-11-12T03:00:00.000Z');
  assert.equal(requests[0].query.endTime, '2026-12-01T02:59:59.999Z');
  assert.equal(requests[0].query.includeCanceled, true);
  assert.deepEqual(requests[1].query, { pageNavigationToken: 'token', pageNumber: 2 });
  assert.deepEqual(saves.map(args => args.at(-1)), [false, true]);
  assert.equal((await refreshBookingCoverage(options)).calls, 0);
  assert.equal(requests.length, 2);
  assert.ok(db.queries.at(-1).includes('RELEASE_LOCK'));
});

test('incomplete or duplicate pages never certify a range', async () => {
  for (const invalid of ['count', 'duplicate', 'range']) {
    const db = database(), completed = [];
    let calls = 0, clock = NOW;
    await assert.rejects(refreshBookingCoverage({ db, now: () => clock, sleep: async ms => { clock += ms; },
      request: async () => {
        const result = payload(++calls);
        if (invalid === 'count') result.info.totalItems = 3;
        if (invalid === 'duplicate') result.data[0].bookingNumber = 'same';
        if (invalid === 'range') result.data[0].startTime = '2026-12-01T12:00:00Z';
        return result;
      }, save: async (...args) => completed.push(args.at(-1)),
    }), /BOOKING/);
    assert.ok(!completed.includes(true));
    assert.equal(db.state.get('booking-coverage:health').status, 'failed');
  }
});

test('single-page responses without navigation tokens pass SQL NULL to persistence', async () => {
  const db = database(); let saved = false;
  const result = await refreshBookingCoverage({ db, now: () => NOW,
    request: async () => ({ data: [], info: { totalPages: 1, totalItems: 0 } }),
    save: async (_, rows, id, nextPage, token, done) => {
      assert.deepEqual(rows, []); assert.equal(token, null); assert.equal(done, true); saved = true;
    },
  });
  assert.equal(result.completed, 1); assert.equal(saved, true);
});

test('rate limits back off persistently and the shared import lock prevents concurrent calls', async () => {
  assert.equal((await refreshBookingCoverage({ db: database([], 0), request: () => assert.fail() })).status, 'busy');
  const db = database(); let calls = 0;
  const options = { db, now: () => NOW, request: async () => { calls++; throw Object.assign(Error('limited'), { status: 429, retryAfter: 7200 }); } };
  await assert.rejects(refreshBookingCoverage(options), /limited/);
  assert.equal(db.state.get('booking-coverage:throttle').nextAllowedAt, NOW + 7200000);
  assert.equal((await refreshBookingCoverage(options)).status, 'pending');
  assert.equal(calls, 1);
});

test('a failed page restarts a fresh generation after cooldown and never mixes page tokens', async () => {
  const db = database(), ids = [], firstQueries = []; let clock = NOW, calls = 0;
  const options = { db, now: () => clock, sleep: async ms => { clock += ms; },
    save: async (...args) => ids.push(args[2]), request: async (_, { query }) => {
      if (!query.pageNumber) firstQueries.push(query);
      if (++calls === 2) throw Error('NETWORK_FAILURE');
      return payload(1, 1, 1);
    },
  };
  // First attempt gets a multi-page response, then fails on page 2.
  const initial = options.request;
  options.request = async (...args) => { const result = await initial(...args); return calls === 1 ? payload(1) : result; };
  await assert.rejects(refreshBookingCoverage(options), /NETWORK_FAILURE/);
  clock += 3600000;
  assert.equal((await refreshBookingCoverage(options)).completed, 1);
  assert.equal(firstQueries.length, 2);
  assert.notEqual(ids[0], ids[1]);
});

import { randomUUID } from 'node:crypto';
import { parseBookingPage, saveBookingPage } from './bookingImport.mjs';

const DAY = 86400000;
const day = time => new Date(time - 3 * 3600000).toISOString().slice(0, 10);
const midnight = date => Date.parse(date + 'T00:00:00-03:00');
const sqlMs = time => Date.parse(String(time).replace(' ', 'T') + 'Z');
const sqlTime = time => new Date(time).toISOString().slice(0, 23).replace('T', ' ');

export function planBookingCoverage(runs, now = Date.now()) {
  const today = day(now), tasks = [];
  let range;
  // Recover this month and the previous week's tail after short outages.
  for (let start = midnight(today.slice(0, 7) + '-01') - 7 * DAY; start < midnight(today); start += DAY) {
    if (runs.some(r => sqlMs(r.range_start_utc) <= start && sqlMs(r.range_end_utc) >= start + DAY - 1)) {
      range = null; continue;
    }
    if (!range || start - midnight(range.from) >= 7 * DAY) {
      range = { from: day(start), through: day(start) }; tasks.push(range);
    } else range.through = day(start);
  }
  // The monthly occupancy needs certified reservations through month end too,
  // not just future slots. Webhooks still apply changes after this daily scan.
  const [year,month]=today.split('-').map(Number);
  const monthEnd=new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
  const through=[monthEnd,day(midnight(today)+DAY)].sort().at(-1);
  tasks.push({ from: today, through });
  return tasks;
}

export async function refreshBookingCoverage({ db, request, now = Date.now, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), save = saveBookingPage, maxCalls = 20 }) {
  const [[lock]] = await db.query("SELECT GET_LOCK(CONCAT(DATABASE(),':bookeo-import'),0) AS acquired");
  if (Number(lock.acquired) !== 1) return { status: 'busy', calls: 0 };
  const read = async key => {
    const [[row]] = await db.execute('SELECT state_value FROM dashboard_sync_state WHERE state_key=?', ['booking-coverage:' + key]);
    return row ? (typeof row.state_value === 'string' ? JSON.parse(row.state_value) : row.state_value) : null;
  };
  const write = (key, value) => db.execute("INSERT INTO dashboard_sync_state (state_key,state_value,updated_at_utc) VALUES (?,?,UTC_TIMESTAMP(3)) AS incoming ON DUPLICATE KEY UPDATE state_value=incoming.state_value,updated_at_utc=incoming.updated_at_utc", ['booking-coverage:' + key, JSON.stringify(value)]);
  let calls = 0, completed = 0, pending = 0;
  try {
    const [runs] = await db.query("SELECT range_start_utc,range_end_utc FROM dashboard_import_runs WHERE status='completed' AND filter_type='startTime'");
    const runDay = day(now());
    // Prioritize today's indicators before older gaps consume the call budget.
    const tasks = planBookingCoverage(runs, now());
    tasks.unshift(tasks.pop());
    for (const task of tasks) {
      const key = task.from + ':' + task.through, old = await read(key);
      const attempts = old?.attemptDay === runDay ? old.attempts || 0 : 0;
      if (old?.status === 'completed') continue;
      if (attempts >= 3 || old?.nextAttemptAt > now() || calls >= maxCalls) { pending++; continue; }
      const id = randomUUID();
      const progress = { status: 'running', attemptDay: runDay, attempts: attempts + 1, runId: id };
      await write(key, progress);
      try {
        const from = midnight(task.from), end = midnight(task.through) + DAY - 1;
        await db.execute("INSERT INTO dashboard_import_runs (id,range_start_utc,range_end_utc,filter_type,status,started_at_utc,updated_at_utc) VALUES (?,?,?,'startTime','running',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))", [id, sqlTime(from), sqlTime(end)]);
        let token = null, totalPages, totalItems, count = 0;
        const seen = new Set();
        for (let page = 1; page <= 20; page++) {
          if (calls >= maxCalls) throw Error('BOOKING_CALL_BUDGET_REACHED');
          const throttle = await read('throttle');
          const remaining = Math.max(0, (throttle?.nextAllowedAt || 0) - now());
          if (remaining > 60000) throw Object.assign(Error('BOOKEO_COOLDOWN_ACTIVE'), { retryAfter: Math.ceil(remaining / 1000) });
          if (remaining) await sleep(remaining);
          await write('throttle', { nextAllowedAt: now() + 20000 });
          calls++;
          const result = parseBookingPage(await request('/bookings', {
            query: page === 1 ? { startTime: new Date(from).toISOString(), endTime: new Date(end).toISOString(), includeCanceled: true, expandCustomer: true, expandParticipants: true, itemsPerPage: 100 } : { pageNavigationToken: token, pageNumber: page },
            captureDashboard: false, signal: AbortSignal.timeout(30000),
          }));
          if (page === 1) { totalPages = result.totalPages; totalItems = Number(result.totalItems); }
          if (totalPages > 20 || !Number.isInteger(totalItems) || totalItems < 0 || result.totalItems == null || result.totalPages !== totalPages || Number(result.totalItems) !== totalItems) throw Error('INVALID_BOOKING_PAGE_COUNTS');
          for (const booking of result.bookings) {
            const time = Date.parse(booking.startTime), number = String(booking.bookingNumber);
            if (!Number.isFinite(time) || time < from || time > end || seen.has(number)) throw Error('INVALID_BOOKING_PAGE_CONTENT');
            seen.add(number);
          }
          count += result.bookings.length;
          token = result.token || token;
          const done = page === totalPages;
          if (count > totalItems || done && count !== totalItems || !done && !token) throw Error('INCOMPLETE_BOOKING_COVERAGE');
          await save(db, result.bookings, id, page + 1, token, done);
          if (done) {
            await write(key, { ...progress, status: 'completed', completedAt: now() }); completed++; break;
          }
        }
      } catch (error) {
        const code = error.status ? 'HTTP_' + error.status : error.code || error.message;
        const retryMs = Math.max(3600000, (Number(error.retryAfter) || 0) * 1000);
        await db.execute("UPDATE dashboard_import_runs SET status='paused',error_code=?,updated_at_utc=UTC_TIMESTAMP(3) WHERE id=? AND status<>'completed'", [String(code).slice(0, 120), id]);
        await write(key, { ...progress, status: 'failed', errorCode: code, nextAttemptAt: now() + retryMs });
        if (error.status === 429) await write('throttle', { nextAllowedAt: now() + retryMs });
        await write('health', { status: 'failed', errorCode: code, calls, completed, checkedAt: now() });
        throw error;
      }
    }
    await db.query("DELETE FROM dashboard_sync_state WHERE state_key LIKE 'booking-coverage:20%' AND updated_at_utc<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 60 DAY)");
    const result = { status: pending ? 'pending' : 'ok', calls, completed, pending, checkedAt: now() };
    await write('health', result);
    return result;
  } finally { await db.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(),':bookeo-import'))"); }
}

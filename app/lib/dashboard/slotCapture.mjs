import { makeSlotPageJob, saveSlotPage } from './slotSnapshots.mjs';

const DAY = 86400000;
const localDay = time => new Date(time - 3 * 3600000).toISOString().slice(0, 10);
const midnight = date => Date.parse(date + 'T00:00:00-03:00');
const sqlTime = value => Date.parse(String(value).replace(' ', 'T') + 'Z');
const statePrefix = 'slot-capture:';

// Include the previous seven days at month boundaries so a short outage cannot
// strand the end of the previous month. Backfill only missing full-day ranges.
export function planSlotCaptures(snapshots, now = Date.now()) {
  const today = localDay(now);
  const first = midnight(today.slice(0, 7) + '-01') - 7 * DAY;
  const last = midnight(today);
  const tasks = [];
  let range;
  for (let start = first; start <= last; start += DAY) {
    const covered = snapshots.some(s => s.source_mode === 'backend' && !s.product_id &&
      sqlTime(s.range_start_utc) <= start && sqlTime(s.range_end_utc) >= start + DAY - 1 &&
      (Number(s.historical) === 1 || Number(s.captured_ms) <= start));
    if (covered) { range = null; continue; }
    if (!range || start - midnight(range.from) >= 7 * DAY) {
      range = { from: localDay(start), through: localDay(start), historical: true };
      tasks.push(range);
    } else range.through = localDay(start);
  }
  // One full backend search per local day, independent from page visits.
  // Capture the remaining month for the monthly capacity card. At month end,
  // still include tomorrow so its first turns have an advance observation.
  const [year,month]=today.split('-').map(Number);
  const monthEnd=new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
  const through=[monthEnd,localDay(last+DAY)].sort().at(-1);
  tasks.push({ from: today, through, historical: false });
  return tasks;
}

async function readState(db, key) {
  const [[row]] = await db.execute('SELECT state_value FROM dashboard_sync_state WHERE state_key=?', [statePrefix + key]);
  return row ? (typeof row.state_value === 'string' ? JSON.parse(row.state_value) : row.state_value) : null;
}
async function writeState(db, key, value) {
  await db.execute("INSERT INTO dashboard_sync_state (state_key,state_value,updated_at_utc) VALUES (?,?,UTC_TIMESTAMP(3)) AS incoming ON DUPLICATE KEY UPDATE state_value=incoming.state_value,updated_at_utc=incoming.updated_at_utc", [statePrefix + key, JSON.stringify(value)]);
}

// The caller owns the connection. A session lock also excludes manual imports.
// No API retries within a run; failures back off for >= 1 hour, at most 3/day.
export async function captureDashboardSlots({ db, request, now = Date.now, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), save = saveSlotPage, maxCalls = 20 }) {
  const [[lock]] = await db.query("SELECT GET_LOCK(CONCAT(DATABASE(),':bookeo-import'),0) AS acquired");
  if (Number(lock.acquired) !== 1) return { status: 'busy', calls: 0 };
  let calls = 0, completed = 0, pending = 0;
  try {
    const [[migration]] = await db.query("SELECT version FROM dashboard_schema_migrations WHERE version='006_slot_historical_imports.sql'");
    if (!migration) throw Error('RUN_DB_MIGRATE_FIRST');
    const [snapshots] = await db.query("SELECT s.range_start_utc,s.range_end_utc,s.product_id,s.source_mode,s.captured_ms,(h.snapshot_id IS NOT NULL) AS historical FROM dashboard_slot_snapshots s LEFT JOIN dashboard_slot_historical_imports h ON h.snapshot_id=s.snapshot_id WHERE s.status='completed' AND s.range_end_utc>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 45 DAY)");
    const runDay = localDay(now());
    const tasks = planSlotCaptures(snapshots, now());
    for (const task of tasks) {
      const key = (task.historical ? 'history:' : 'live:') + task.from + ':' + task.through;
      const old = await readState(db, key);
      const attempts = old?.attemptDay === runDay ? old.attempts || 0 : 0;
      if (old?.status === 'completed') continue;
      if (attempts >= 3 || (old?.nextAttemptAt || 0) > now()) { pending++; continue; }
      if (calls >= maxCalls) { pending++; continue; }
      const progress = { status: 'running', attemptDay: runDay, attempts: attempts + 1, from: task.from, through: task.through };
      await writeState(db, key, progress);
      try {
        const base = { startTime: new Date(midnight(task.from)).toISOString(), endTime: new Date(midnight(task.through) + DAY - 1).toISOString(), mode: 'backend', itemsPerPage: 300 };
        let token, snapshotId;
        for (let page = 1; page <= 20; page++) {
          if (calls >= maxCalls) throw Error('SLOT_CALL_BUDGET_REACHED');
          const throttle = await readState(db, 'throttle');
          const remaining = Math.max(0, (throttle?.nextAllowedAt || 0) - now());
          if (remaining > 60000) throw Object.assign(Error('BOOKEO_COOLDOWN_ACTIVE'), { retryAfter: Math.ceil(remaining / 1000) });
          if (remaining) await sleep(remaining);
          if (page > 1 && !token) throw Error('MISSING_SLOT_TOKEN');
          await writeState(db, 'throttle', { nextAllowedAt: now() + 20000 });
          const capturedAt = now();
          calls++;
          const payload = await request('/availability/slots', {
            query: page === 1 ? base : { pageNavigationToken: token, pageNumber: page },
            captureDashboard: false, signal: AbortSignal.timeout(30000),
          });
          const query = page === 1 ? base : { ...base, pageNavigationToken: token, pageNumber: page };
          const job = makeSlotPageJob(query, payload, capturedAt, { historical: task.historical });
          if (!job || job.slotPage.totalPages > 20) throw Error('INVALID_SLOT_PAGE_BUDGET');
          if (snapshotId && snapshotId !== job.slotPage.snapshotId) throw Error('SLOT_GENERATION_CHANGED');
          snapshotId = job.slotPage.snapshotId;
          token = payload.info.pageNavigationToken || token;
          const result = await save(db, job);
          if (page === job.slotPage.totalPages) {
            if (!['applied', 'stale'].includes(result)) throw Error('INCOMPLETE_SLOT_CAPTURE');
            await writeState(db, key, { ...progress, status: 'completed', snapshotId, completedAt: now() });
            completed++;
            break;
          }
        }
      } catch (error) {
        const retryMs = Math.max(3600000, (Number(error.retryAfter) || 0) * 1000);
        const code = error.status ? 'HTTP_' + error.status : error.code || error.message;
        await writeState(db, key, { ...progress, status: 'failed', errorCode: code, nextAttemptAt: now() + retryMs });
        if (error.status === 429) await writeState(db, 'throttle', { nextAllowedAt: now() + retryMs });
        await writeState(db, 'health', { status: 'failed', errorCode: code, calls, completed, checkedAt: now() });
        throw error;
      }
    }
    // Retain daily checkpoints for 60 days; never remove holidays or other state.
    await db.query("DELETE FROM dashboard_sync_state WHERE (state_key LIKE 'slot-capture:history:%' OR state_key LIKE 'slot-capture:live:%') AND updated_at_utc<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 60 DAY)");
    const result = { status: pending ? 'pending' : 'ok', calls, completed, pending, checkedAt: now() };
    await writeState(db, 'health', result);
    return result;
  } finally {
    await db.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(),':bookeo-import'))");
  }
}

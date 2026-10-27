export async function readReportRevision(connection) {
  const [[row]] = await connection.execute('SELECT revision FROM dashboard_report_revision WHERE id=1');
  if (!row) throw new Error('MISSING_DASHBOARD_REVISION');
  return String(row.revision);
}

// Call inside the SAME transaction as the bookings/coverage update.
export async function bumpReportRevision(connection) {
  await connection.execute('UPDATE dashboard_report_revision SET revision=revision+1,updated_at_utc=UTC_TIMESTAMP(3) WHERE id=1');
}

// One tiny indexed SQL read per process, shared by all connected dashboard tabs.
// No subscriptions means no background polling. Errors never trigger Bookeo.
export function createRevisionMonitor(read, { intervalMs = 3000, retryMs = 15000 } = {}) {
  const listeners = new Set();
  let timer, pending, revision, checkedAt = 0, errorAt = 0;
  const schedule = (delay) => {
    clearTimeout(timer);
    if (!listeners.size) return;
    timer = setTimeout(() => { timer = null; void tick(); }, delay);
    timer.unref?.();
  };
  const current = async () => {
    if (pending) return pending;
    if (errorAt && Date.now() - errorAt < retryMs) throw new Error('REVISION_UNAVAILABLE');
    if (revision != null && Date.now() - checkedAt < intervalMs) return revision;
    pending = Promise.resolve().then(read).then(value => {
      revision = String(value); checkedAt = Date.now(); errorAt = 0;
      return revision;
    }).catch(error => { errorAt = Date.now(); throw error; }).finally(() => { pending = null; });
    return pending;
  };
  const tick = async () => {
    try {
      const value = await current();
      for (const listener of [...listeners]) listener.onRevision(value);
      schedule(intervalMs);
    } catch {
      for (const listener of [...listeners]) listener.onError?.();
      schedule(retryMs);
    }
  };
  return {
    current,
    subscribe(onRevision, onError) {
      const listener = {onRevision, onError};
      listeners.add(listener);
      if (listeners.size === 1) void tick();
      else void current().then(value => {
        if (listeners.has(listener)) onRevision(value);
      }).catch(() => { if (listeners.has(listener)) onError?.(); });
      return () => { listeners.delete(listener); if (!listeners.size) clearTimeout(timer); };
    },
  };
}

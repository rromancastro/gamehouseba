import {bumpReportRevision} from './revision.mjs';
import {moneyCents} from './billing.mjs';
import {createHash} from 'node:crypto';

const prefix = 'billing-payments:';
// dashboard_sync_state.state_key is ASCII VARCHAR(80).
const paymentStateKey = row => prefix + createHash('sha256').update(String(row.booking_number)).digest('hex').slice(0,60);
export const paymentSignature = row => JSON.stringify([String(row.total_paid), row.source_updated_at_utc || null]);

export function attachBookingPayments(rows, states) {
  const snapshots = new Map(states.map(row => {
    let value = row.state_value;
    if (typeof value === 'string') {
      try { value = JSON.parse(value); } catch { value = null; }
    }
    return [row.state_key, value];
  }));
  return rows.map(row => {
    const snapshot = snapshots.get(paymentStateKey(row));
    const matches = snapshot?.signature === paymentSignature(row);
    return {...row, booking_payments: matches ? snapshot.payments : null,
      payment_retry_at: matches ? snapshot.retryAt || 0 : 0};
  });
}

// Bounded batches run after rendering. The report revision refreshes open
// dashboards as payment details arrive, without blocking page loads on Bookeo.
export async function refreshBookingPayments(pool, rows, request, {limit = 10, now = Date.now()} = {}) {
  const pending = rows.filter(row => Number(row.total_paid) > 0 && !Array.isArray(row.booking_payments) &&
    !row.canceled && row.accepted !== 0 && row.accepted !== false && !(row.payment_retry_at > now));
  let updated = 0;
  const startedAt = Date.now();
  for (const row of pending.slice(0, limit)) {
    if (Date.now() - startedAt >= 20000) break;
    const path = `/bookings/${encodeURIComponent(row.booking_number)}/payments`;
    let snapshot;
    try {
      const payments = [];
      let token;
      for (let page = 1; ; page++) {
        if (Date.now() - startedAt >= 20000) throw Error('PAYMENT_SYNC_TIME_LIMIT');
        const result = await request(path, {query: {itemsPerPage: 100, pageNumber: page, ...(token ? {pageNavigationToken: token} : {})},
          captureDashboard: false, signal: AbortSignal.timeout(5000)});
        const pages = Number(result?.info?.totalPages);
        if (!Array.isArray(result?.data) || !Number.isInteger(pages) || pages < page || pages > 100) throw Error('INVALID_PAYMENT_PAGE');
        payments.push(...result.data.map(payment => ({amount: payment.amount, paymentMethod: payment.paymentMethod,
          paymentMethodOther: payment.paymentMethodOther})));
        if (page === pages) break;
        token = result.info.pageNavigationToken;
        if (!token) throw Error('MISSING_PAYMENT_PAGE_TOKEN');
      }
      // A partial-permission response must not become a permanent cache hit.
      const total = payments.reduce((sum, payment) => {
        const amount = moneyCents(payment.amount?.amount);
        if (amount == null || payment.amount?.currency !== 'ARS') throw Error('INVALID_PAYMENT_AMOUNT');
        return sum + amount;
      }, 0);
      if (total !== moneyCents(row.total_paid)) throw Error('INCOMPLETE_PAYMENT_DETAILS');
      snapshot = {signature: paymentSignature(row), payments};
    } catch {
      snapshot = {signature: paymentSignature(row), retryAt: now + 300000};
    }
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute('INSERT INTO dashboard_sync_state (state_key,state_value,updated_at_utc) VALUES (?,?,UTC_TIMESTAMP(3)) AS incoming ON DUPLICATE KEY UPDATE state_value=incoming.state_value,updated_at_utc=UTC_TIMESTAMP(3)',
        [paymentStateKey(row), JSON.stringify(snapshot)]);
      await bumpReportRevision(connection);
      await connection.commit();
      updated++;
    } catch (error) {await connection.rollback(); throw error;}
    finally {connection.release();}
    // Respect Bookeo's backoff after any failed request.
    if (!snapshot.payments) break;
  }
  return updated;
}

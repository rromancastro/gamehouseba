import "server-only";
import { getDashboardDatabasePool } from "./database.mjs";
import { buildDashboardReport } from "./report.mjs";
import { getRevisionMonitor } from './realtime';
import { readReportRevision } from './revision.mjs';
import { CANCELLATION_FIELDS_SQL } from './cancellationFields.mjs';
import {hydrateSlotSnapshots} from './slotSnapshots.mjs';
import {after} from 'next/server';
import {requestBookeo} from '../bookeoClient.js';
import {attachBookingPayments, refreshBookingPayments} from './paymentSync.mjs';
let cached, pending;
let paymentRefresh;
async function dataset() {
  const revision = await getRevisionMonitor().current();
  if (cached && cached.data.revision === revision && Date.now() - cached.at < 30000) return cached.data;
  if (pending) return pending;
  pending = (async () => {
    const pool = getDashboardDatabasePool();
    const connection = await pool.getConnection();
    try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await connection.beginTransaction();
    const revision = await readReportRevision(connection);
    const [[settings]] = await connection.execute('SELECT monthly_room_target FROM dashboard_settings WHERE id=1');
    const [[sync]] = await connection.execute('SELECT MAX(synced_at_utc) AS latest FROM dashboard_bookings');
    const [holidayRows] = await connection.execute("SELECT state_key FROM dashboard_sync_state WHERE state_key LIKE 'holiday:%'");
    const [runs] = await connection.execute(
      "SELECT range_start_utc,range_end_utc,finished_at_utc FROM dashboard_import_runs WHERE status='completed' AND filter_type='startTime' ORDER BY range_start_utc",
    );
    const [products] = await connection.execute(
      "SELECT product_id,product_name,venue_id FROM dashboard_products ORDER BY product_name",
    );
    const [rows] = await connection.execute(
      "SELECT booking_number,product_id,product_name,creation_time_utc,start_time_utc,source_updated_at_utc,participants_count,canceled,accepted,no_show,is_event,adapted_for_children,experience,promotion_name,currency,total_gross,total_paid,JSON_EXTRACT(raw_payload, '$.options') AS booking_options," + CANCELLATION_FIELDS_SQL + " FROM dashboard_bookings",
    );
    const [paymentStates] = await connection.execute("SELECT state_key,state_value FROM dashboard_sync_state WHERE state_key LIKE 'billing-payments:%'");
    const [slotPages] = await connection.execute("SELECT s.snapshot_id,s.range_start_utc,s.range_end_utc,s.product_id,s.source_mode,s.captured_ms,p.page_number,p.data_json,(h.snapshot_id IS NOT NULL) AS historical FROM dashboard_slot_snapshots s JOIN dashboard_slot_pages p ON p.snapshot_id=s.snapshot_id LEFT JOIN dashboard_slot_historical_imports h ON h.snapshot_id=s.snapshot_id WHERE s.status='completed' ORDER BY s.captured_ms,p.page_number");
    if (rows.some((r) => r.currency && r.currency !== "ARS"))
      throw Error("UNSUPPORTED_REPORT_CURRENCY");
    await connection.commit();
    const data = { rows:attachBookingPayments(rows,paymentStates), runs, products, revision, dataUpdatedAt: sync.latest, monthlyRoomTarget: settings?.monthly_room_target ?? 143, slotSnapshots:hydrateSlotSnapshots(slotPages) };
    data.holidays=holidayRows.map(row=>row.state_key.slice(8));
    cached = { at: Date.now(), data };
    return data;
    } catch (error) {await connection.rollback(); throw error;}
    finally {connection.release();}
  })();
  try {
    return await pending;
  } finally {
    pending = null;
  }
}
export async function loadDashboardReport(query) {
  const data = await dataset();
    const report=buildDashboardReport({ ...data, query });
    after(async () => {
      if (paymentRefresh || process.env.LOCAL_SQL_MODE === 'true') return;
      // Fill the selected month first, then the remaining historical data.
      const month = report.filters.month;
      const prioritized = [...data.rows].sort((a,b) => Number(b.start_time_utc.startsWith(month)) - Number(a.start_time_utc.startsWith(month)));
      paymentRefresh = refreshBookingPayments(getDashboardDatabasePool(), prioritized, requestBookeo);
      try {if (await paymentRefresh) cached = null;}
      catch {console.warn('[DASHBOARD_PAYMENTS] No se pudo actualizar el detalle de pagos.');}
      finally {paymentRefresh = null;}
    });
    return {...report, charts:{...report.charts,holidays:data.holidays}, revision: data.revision};
}

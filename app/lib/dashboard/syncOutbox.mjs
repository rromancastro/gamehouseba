import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  writeFile,
  readFile,
  readdir,
  link,
  unlink,
  rename,
  open,
} from "node:fs/promises";
import path from "node:path";
import { openDashboardDatabase } from "./database.mjs";
import { normalizeBooking } from "./bookingImport.mjs";
import { bumpReportRevision } from './revision.mjs';
import {makeSlotPageJob,saveSlotPage} from './slotSnapshots.mjs';
export const syncEnabled = () => process.env.DASHBOARD_SYNC_ENABLED === "true";
const directory = () =>
  path.resolve(
    /* turbopackIgnore: true */
    process.env.DASHBOARD_SYNC_DIR ||
      path.join(process.cwd(), ".data/dashboard-sync"),
  );
const digest = (value) => createHash("sha256").update(value).digest("hex");
const validId = (value) =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 120 &&
  !value.includes("/");
const timestamp = (value, fallback) => {
  const parsed = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};
export function makeSyncJob(
  kind,
  { booking, bookingNumber, sourceTime, capturedAt = Date.now(), eventId } = {},
) {
  const id = String(booking?.bookingNumber || bookingNumber || "");
  if (kind !== "gap" && !validId(id)) throw Error("INVALID_BOOKING_NUMBER");
  const revisionMs = timestamp(
    booking?.lastChangeTime || booking?.lastUpdatedTime || sourceTime,
    capturedAt,
  );
  const value = {
    kind,
    bookingNumber: id,
    booking: booking || null,
    revisionMs,
    capturedMs: capturedAt,
  };
  const key = digest(eventId ? kind + ":" + eventId : JSON.stringify(value));
  return { ...value, key, attempts: 0, nextAttemptAt: 0 };
}
export async function enqueueSyncJob(job) {
  const dir = directory();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const name =
    String(job.revisionMs).padStart(16, "0") + "-" + job.key + ".json";
  const target = path.join(/* turbopackIgnore: true */ dir, name),
    temp = path.join(dir, "." + randomUUID() + ".tmp");
  try {
    const handle = await open(temp, "wx", 0o600);
    try {
      await handle.writeFile(JSON.stringify(job));
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      await link(temp, target);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  } finally {
    await unlink(temp).catch(() => {});
  }
  return name;
}
export async function captureSlotResponse(query,payload,capturedAt) {
  if(!syncEnabled())return 0;
  try {
    const job=makeSlotPageJob(query,payload,capturedAt);
    if(!job)return 0;
    await enqueueSyncJob(job);return 1;
  } catch(error){console.warn('[DASHBOARD_SLOTS] Captura pendiente: '+(error.code||error.message));return 0;}
}
export async function captureBookeoResponse(
  requestPath,
  { method = "GET", payload, capturedAt = Date.now() } = {},
) {
  if (!syncEnabled() || !/^\/bookings(?:\/[^/]+)?$/.test(requestPath)) return 0;
  try {
    if (method === "DELETE") {
      const id = decodeURIComponent(requestPath.split("/").at(-1));
      if (requestPath === "/bookings") return 0;
      await enqueueSyncJob(
        makeSyncJob("cancel", { bookingNumber: id, capturedAt }),
      );
      return 1;
    }
    const items = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload)
        ? payload
        : payload?.bookingNumber
          ? [payload]
          : [];
    let count = 0;
    for (const booking of items) {
      if (!booking?.bookingNumber) continue;
      await enqueueSyncJob(
        makeSyncJob("booking", {
          booking,
          capturedAt,
          eventId:
            "api:" +
            booking.bookingNumber +
            ":" +
            digest(JSON.stringify(booking)),
        }),
      );
      count++;
    }
    return count;
  } catch (error) {
    console.warn(
      "[DASHBOARD_SYNC] No se pudo guardar un cambio. Codigo: " +
        (error.code || "QUEUE_WRITE_FAILED"),
    );
    return 0;
  }
}
export async function captureBookeoWebhook(
  message,
  messageId,
  { previousMessageLost = false } = {},
) {
  if (!syncEnabled()) return 0;
  let count = 0;
  if (previousMessageLost) {
    await enqueueSyncJob(
      makeSyncJob("gap", {
        sourceTime: message?.timestamp,
        eventId: "gap:" + messageId,
      }),
    );
    count++;
  }
  if (message?.item?.bookingNumber) {
    await enqueueSyncJob(
      makeSyncJob("booking", {
        booking: message.item,
        sourceTime: message.timestamp,
        eventId: messageId,
      }),
    );
    count++;
  }
  return count;
}
const mergeBooking = (old, value) => ({
  ...old,
  ...value,
  customer: value.customer
    ? { ...old?.customer, ...value.customer }
    : old?.customer,
  participants: value.participants
    ? { ...old?.participants, ...value.participants }
    : old?.participants,
});
export async function applySyncJob(connection, job) {
  if(job.kind==='slots')return saveSlotPage(connection,job);
  if (job.kind === "gap") {
    await connection.execute(
      "INSERT INTO dashboard_sync_state (state_key,state_value,updated_at_utc) VALUES ('webhook_gap',?,UTC_TIMESTAMP(3)) AS incoming ON DUPLICATE KEY UPDATE state_value=incoming.state_value,updated_at_utc=UTC_TIMESTAMP(3)",
      [
        JSON.stringify({
          detectedAt: job.capturedMs,
          eventAt: job.revisionMs,
          requiresReview: true,
        }),
      ],
    );
    return "gap";
  }
  if (!validId(job.bookingNumber)) throw Error("INVALID_BOOKING_NUMBER");
  await connection.beginTransaction();
  try {
    await connection.execute(
      "INSERT INTO dashboard_booking_versions (booking_number,revision_ms,captured_ms,updated_at_utc) VALUES (?,0,0,UTC_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE booking_number=dashboard_booking_versions.booking_number",
      [job.bookingNumber],
    );
    const [[version]] = await connection.execute(
      "SELECT revision_ms,captured_ms FROM dashboard_booking_versions WHERE booking_number=? FOR UPDATE",
      [job.bookingNumber],
    );
    if (
      Number(version.revision_ms) > job.revisionMs ||
      (Number(version.revision_ms) === job.revisionMs &&
        Number(version.captured_ms) >= job.capturedMs)
    ) {
      await connection.rollback();
      return "stale";
    }
    const [[existing]] = await connection.execute(
      "SELECT raw_payload,payload_sha256 FROM dashboard_bookings WHERE booking_number=? FOR UPDATE",
      [job.bookingNumber],
    );
    const raw =
      typeof existing?.raw_payload === "string"
        ? JSON.parse(existing.raw_payload)
        : existing?.raw_payload || {};
    const oldRevision = timestamp(raw.lastChangeTime || raw.lastUpdatedTime, 0);
    if (oldRevision > job.revisionMs) {
      await connection.rollback();
      return "stale";
    }
    if (job.kind === "cancel" && !existing)
      throw Error("MISSING_BOOKING_FOR_CANCELLATION");
    const value =
      job.kind === "cancel"
        ? { ...raw, canceled: true }
        : mergeBooking(raw, job.booking);
    if (!value.price?.totalGross) throw Error("INCOMPLETE_BOOKING_PRICE");
    const row = normalizeBooking(value);
    if (row.payload_sha256 !== existing?.payload_sha256) {
      const keys = Object.keys(row);
      await connection.execute(
        "INSERT INTO dashboard_bookings (" +
          keys.join(",") +
          ",synced_at_utc) VALUES (" +
          keys.map(() => "?").join(",") +
          ",UTC_TIMESTAMP(3)) AS incoming ON DUPLICATE KEY UPDATE " +
          keys
            .filter((k) => k !== "booking_number")
            .map((k) => k + "=incoming." + k)
            .join(",") +
          ",synced_at_utc=UTC_TIMESTAMP(3)",
        Object.values(row),
      );
      await connection.execute(
        "INSERT INTO dashboard_products (product_id,product_name,synced_at_utc) VALUES (?,?,UTC_TIMESTAMP(3)) AS incoming ON DUPLICATE KEY UPDATE product_name=incoming.product_name,synced_at_utc=UTC_TIMESTAMP(3)",
        [row.product_id, row.product_name],
      );
      await bumpReportRevision(connection);
    }
    await connection.execute(
      "UPDATE dashboard_booking_versions SET revision_ms=?,captured_ms=?,updated_at_utc=UTC_TIMESTAMP(3) WHERE booking_number=?",
      [job.revisionMs, job.capturedMs, job.bookingNumber],
    );
    await connection.commit();
    return "applied";
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}
export async function drainSyncOutbox({ limit = 20 } = {}) {
  if (!syncEnabled()) return { disabled: true };
  const dir = directory();
  let names;
  try {
    names = (await readdir(/* turbopackIgnore: true */ dir))
      .filter((n) => /^\d{16}-[a-f0-9]{64}\.json$/.test(n))
      .sort();
  } catch (error) {
    if (error.code === "ENOENT") return { processed: 0, pending: 0 };
    throw error;
  }
  if (!names.length) return { processed: 0, pending: 0 };
  let connection,
    locked = false;
  const result = { processed: 0, pending: names.length, failed: 0, stale: 0 };
  try {
    connection = await openDashboardDatabase();
    const [[lock]] = await connection.query(
      "SELECT GET_LOCK(CONCAT(DATABASE(),':dashboard-sync'),0) AS acquired",
    );
    if (Number(lock.acquired) !== 1) return { ...result, busy: true };
    locked = true;
    let attempted = 0;
    for (const name of names) {
      if (attempted >= Math.max(1, Math.min(limit, 100))) break;
      const file = path.join(dir, name);
      let job;
      try {
        job = JSON.parse(
          await readFile(/* turbopackIgnore: true */ file, "utf8"),
        );
      } catch (error) {
        if (error.code === "ENOENT") continue;
        throw error;
      }
      if (job.nextAttemptAt > Date.now()) continue;
      attempted++;
      try {
        const state = await applySyncJob(connection, job);
        await unlink(file);
        result.processed++;
        result.pending--;
        if (state === "stale") result.stale++;
      } catch (error) {
        job.attempts = (job.attempts || 0) + 1;
        job.nextAttemptAt =
          Date.now() +
          Math.min(3600000, 30000 * 2 ** Math.min(job.attempts - 1, 7));
        job.errorCode = error.code || error.message || "SYNC_FAILED";
        const temp = file + ".tmp";
        await writeFile(temp, JSON.stringify(job), { mode: 0o600 });
        await rename(temp, file);
        result.failed++;
        console.warn(
          "[DASHBOARD_SYNC] Cambio pendiente. Codigo: " + job.errorCode,
        );
        if (error.code) break;
      }
    }
    return result;
  } finally {
    if (connection) {
      try {
        if (locked)
          await connection.query(
            "SELECT RELEASE_LOCK(CONCAT(DATABASE(),':dashboard-sync'))",
          );
      } finally {
        await connection.end();
      }
    }
  }
}

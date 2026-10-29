import { createHash } from "node:crypto";
import { bumpReportRevision } from './revision.mjs';
export function utcDate(value, required = false) {
  if (value == null || value === "") {
    if (required) throw new Error("MISSING_DATE");
    return null;
  }
  if (
    typeof value !== "string" ||
    !/(Z|[+-]\d{2}:\d{2})$/.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    throw new Error("INVALID_DATE");
  return new Date(value).toISOString().slice(0, 23).replace("T", " ");
}
export function decimalAmount(value) {
  if (value == null) return null;
  const text = String(value);
  if (!/^-?\d{1,13}(?:\.\d{1,2})?$/.test(text))
    throw new Error("INVALID_AMOUNT");
  return text;
}
const normalizeText = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function normalizeBooking(booking) {
  const id = String(booking?.bookingNumber || "");
  if (
    !id ||
    id.length > 120 ||
    !booking.productId ||
    !booking.productName ||
    typeof booking.canceled !== "boolean"
  )
    throw new Error("INCOMPLETE_BOOKING");
  if (!Array.isArray(booking.participants?.numbers))
    throw new Error("MISSING_PARTICIPANTS");
  const participants = booking.participants.numbers.reduce((sum, item) => {
    if (!Number.isInteger(item.number) || item.number < 0)
      throw new Error("INVALID_PARTICIPANTS");
    return sum + item.number;
  }, 0);
  const options = Array.isArray(booking.options) ? booking.options : [];
  const experience =
    options.find((option) => normalizeText(option.name).includes("experiencia"))
      ?.value ?? null;
  const adapted = options.find((option) =>
    /adaptada.*ninos/.test(normalizeText(option.name)),
  )?.value;
  const adultsOnly = options.some(option => /todos mayores de 14 anos/.test(normalizeText(option.name)) && ["si", "yes"].includes(normalizeText(option.value)));
  const adaptedValue =
    adapted == null
      ? (adultsOnly ? false : null)
      : ["si", "yes"].includes(normalizeText(adapted))
        ? true
        : ["no"].includes(normalizeText(adapted))
          ? false
          : null;
  const raw = JSON.stringify(booking);
  return {
    booking_number: id,
    product_id: String(booking.productId),
    product_name: booking.productName,
    customer_id: booking.customerId || booking.customer?.id || null,
    title: booking.title ?? null,
    creation_time_utc: utcDate(booking.creationTime, true),
    start_time_utc: utcDate(booking.startTime, true),
    end_time_utc: utcDate(booking.endTime),
    source_updated_at_utc: utcDate(
      booking.lastChangeTime || booking.lastUpdatedTime,
    ),
    participants_count: participants,
    canceled: booking.canceled,
    accepted: booking.accepted ?? null,
    no_show: booking.noShow ?? null,
    is_event: /^EV#/i.test(String(booking.title || "").trim()),
    adapted_for_children: adaptedValue,
    experience,
    promotion_name: booking.promotionName ?? null,
    currency: booking.price?.totalGross?.currency ?? null,
    total_gross: decimalAmount(booking.price?.totalGross?.amount),
    total_net: decimalAmount(booking.price?.totalNet?.amount),
    total_taxes: decimalAmount(booking.price?.totalTaxes?.amount),
    total_paid: decimalAmount(booking.price?.totalPaid?.amount),
    raw_payload: raw,
    payload_sha256: createHash("sha256").update(raw).digest("hex"),
  };
}
export function parseBookingPage(payload) {
  if (!payload || !Array.isArray(payload.data) || !payload.info)
    throw new Error("UNEXPECTED_BOOKEO_PAGE");
  const pages = Number(payload.info.totalPages);
  if (!Number.isInteger(pages) || pages < 1)
    throw new Error("INVALID_PAGE_COUNT");
  return {
    bookings: payload.data,
    totalPages: pages,
    token: payload.info.pageNavigationToken || null,
    totalItems: payload.info.totalItems ?? null,
  };
}
export async function saveBookingPage(
  connection,
  bookings,
  runId,
  nextPage,
  token,
  completed,
) {
  const rows = bookings.map(normalizeBooking);
  await connection.beginTransaction();
  try {
    for (const row of rows) {
      const revisionMs = Date.parse(
        (row.source_updated_at_utc || row.creation_time_utc).replace(" ", "T") +
          "Z",
      );
      await connection.execute(
        "INSERT INTO dashboard_booking_versions (booking_number,revision_ms,captured_ms,updated_at_utc) VALUES (?,0,0,UTC_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE booking_number=dashboard_booking_versions.booking_number",
        [row.booking_number],
      );
      const [[version]] = await connection.execute(
        "SELECT revision_ms FROM dashboard_booking_versions WHERE booking_number=? FOR UPDATE",
        [row.booking_number],
      );
      if (Number(version.revision_ms) > revisionMs) continue;
      const keys = Object.keys(row);
      const columns = keys;
      const updates = keys
        .filter((key) => key !== "booking_number")
        .map((key) => key + " = incoming." + key);
      await connection.execute(
        "INSERT INTO dashboard_bookings (" +
          columns.join(",") +
          ",synced_at_utc) VALUES (" +
          keys.map(() => "?").join(",") +
          ",UTC_TIMESTAMP(3)) AS incoming ON DUPLICATE KEY UPDATE " +
          updates.join(",") +
          ",synced_at_utc = UTC_TIMESTAMP(3)",
        Object.values(row),
      );
      await connection.execute(
        "INSERT INTO dashboard_products (product_id, product_name, synced_at_utc) VALUES (?, ?, UTC_TIMESTAMP(3)) AS incoming ON DUPLICATE KEY UPDATE product_name=incoming.product_name, synced_at_utc=UTC_TIMESTAMP(3)",
        [row.product_id, row.product_name],
      );
      await connection.execute(
        "UPDATE dashboard_booking_versions SET revision_ms=?,captured_ms=?,updated_at_utc=UTC_TIMESTAMP(3) WHERE booking_number=?",
        [revisionMs, Date.now(), row.booking_number],
      );
    }
    await connection.execute(
      "UPDATE dashboard_import_runs SET next_page=?, page_navigation_token=?, processed_count=processed_count+?, status=?, updated_at_utc=UTC_TIMESTAMP(3), finished_at_utc=IF(?,UTC_TIMESTAMP(3),NULL), error_code=NULL WHERE id=?",
      [
        nextPage,
        token,
        rows.length,
        completed ? "completed" : "running",
        completed,
        runId,
      ],
    );
    await bumpReportRevision(connection);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

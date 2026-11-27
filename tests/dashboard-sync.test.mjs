import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  makeSyncJob,
  enqueueSyncJob,
  captureBookeoResponse,
  captureBookeoWebhook,
  applySyncJob,
} from "../app/lib/dashboard/syncOutbox.mjs";
const booking = () => ({
  bookingNumber: "sample",
  productId: "room",
  productName: "EL OTRO LADO",
  canceled: false,
  creationTime: "2026-10-01T10:00:00-03:00",
  startTime: "2026-10-23T20:00:00-03:00",
  lastChangeTime: "2026-10-23T10:00:00-03:00",
  participants: { numbers: [{ number: 4 }] },
  options: [],
  price: { totalGross: { amount: "128000", currency: "ARS" } },
});
function database(initial = null) {
  let current = initial,
    version = { revision_ms: 0, captured_ms: 0 },
    snapshot,
    commits = 0,
    reportRevision = 0;
  const connection = {
    beginTransaction: async () => {
      snapshot = { current: structuredClone(current), version: { ...version }, reportRevision };
    },
    commit: async () => {
      commits++;
    },
    rollback: async () => {
      if (snapshot) {
        current = snapshot.current;
        version = snapshot.version;
        reportRevision = snapshot.reportRevision;
      }
    },
    execute: async (sql, args) => {
      if (sql.startsWith('UPDATE dashboard_report_revision')) reportRevision++;
      if (sql.startsWith("SELECT revision_ms")) return [[{ ...version }]];
      if (sql.startsWith("SELECT raw_payload")) return [[current]];
      if (sql.startsWith("INSERT INTO dashboard_bookings")) {
        const names = sql
          .slice(sql.indexOf("(") + 1, sql.indexOf(")"))
          .split(",");
        const row = Object.fromEntries(
          names.slice(0, -1).map((key, i) => [key, args[i]]),
        );
        current = {
          raw_payload: JSON.parse(row.raw_payload),
          payload_sha256: row.payload_sha256,
        };
      }
      if (sql.startsWith("UPDATE dashboard_booking_versions"))
        version = { revision_ms: args[0], captured_ms: args[1] };
      return [{}];
    },
  };
  return {
    connection,
    get raw() {
      return current?.raw_payload;
    },
    get commits() {
      return commits;
    },
    get reportRevision() { return reportRevision; },
  };
}
test('customer contacts survive partial sync without carrying over to a reassigned or removed customer', async () => {
  const baseline = { ...booking(), customerId: 'original',
    customer: { id: 'original', firstName: 'Original', phoneNumbers: [{ number: '+5491112345678', type: 'mobile' }] },
    customerPhone: '+5491112345678', customerDetails: { phone: '+5491112345678' },
    participants: { numbers: [{ number: 4 }], customer: { phone: '+5491112345678' } },
  };
  for (const update of [
    { customerId: 'original', customer: { id: 'original', firstName: 'Updated' }, participants: { people: [] } },
    { customerId: 'replacement', customer: { id: 'replacement', firstName: 'New' } },
    { customer: null },
  ]) {
    const db = database();
    await applySyncJob(db.connection, makeSyncJob('booking', { booking: baseline, capturedAt: 1000 }));
    await applySyncJob(db.connection, makeSyncJob('booking', {
      booking: { bookingNumber: baseline.bookingNumber, ...update }, capturedAt: 2000,
      sourceTime: '2026-10-23T11:00:00-03:00',
    }));
    assert.equal(db.raw.participants.numbers[0].number, 4);
    if (update.customerId === 'original') {
      assert.equal(db.raw.customer.firstName, 'Updated');
      assert.equal(db.raw.customer.phoneNumbers[0].number, '+5491112345678');
      assert.deepEqual(db.raw.participants.people, []);
    } else {
      assert.equal(db.raw.customer?.phoneNumbers, undefined);
      assert.equal(db.raw.customerPhone, undefined);
      assert.equal(db.raw.customerDetails, undefined);
      assert.equal(db.raw.participants.customer, undefined);
    }
  }
});

test("new booking, duplicate, reschedule and cancellation update one record in version order", async () => {
  const db = database(),
    raw = booking();
  const job = makeSyncJob("booking", {
    booking: raw,
    capturedAt: Date.parse("2026-10-23T14:00Z"),
  });
  assert.equal(await applySyncJob(db.connection, job), "applied");
  assert.equal(db.reportRevision, 1);
  assert.equal(db.raw.canceled, false);
  assert.equal(await applySyncJob(db.connection, job), "stale");
  assert.equal(db.reportRevision, 1);
  const changed = {
    ...raw,
    startTime: "2026-10-24T20:00:00-03:00",
    lastChangeTime: "2026-10-23T12:00:00-03:00",
  };
  await applySyncJob(
    db.connection,
    makeSyncJob("booking", {
      booking: changed,
      capturedAt: Date.parse("2026-10-23T15:01Z"),
    }),
  );
  assert.equal(db.raw.startTime, changed.startTime);
  await applySyncJob(
    db.connection,
    makeSyncJob("cancel", {
      bookingNumber: "sample",
      capturedAt: Date.parse("2026-10-23T16:00Z"),
    }),
  );
  assert.equal(db.raw.canceled, true);
  assert.equal(await applySyncJob(db.connection, job), "stale");
  assert.equal(db.raw.canceled, true);
});
test("partial observations preserve complete stored data; unknown cancellation remains pending", async () => {
  const db = database();
  const raw = booking();
  await applySyncJob(db.connection, makeSyncJob("booking", { booking: raw }));
  await applySyncJob(
    db.connection,
    makeSyncJob("booking", {
      booking: { bookingNumber: "sample", canceled: true },
      sourceTime: "2026-10-24T15:00Z",
    }),
  );
  assert.equal(db.raw.price.totalGross.amount, "128000");
  assert.equal(db.raw.canceled, true);
  await assert.rejects(
    applySyncJob(
      database().connection,
      makeSyncJob("cancel", { bookingNumber: "unknown" }),
    ),
    /MISSING_BOOKING/,
  );
});
test("durable capture ignores non-booking endpoints, deduplicates and performs no API fetch", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "gamehouse-sync-"));
  const oldDir = process.env.DASHBOARD_SYNC_DIR,
    oldFlag = process.env.DASHBOARD_SYNC_ENABLED,
    oldFetch = globalThis.fetch;
  process.env.DASHBOARD_SYNC_DIR = dir;
  process.env.DASHBOARD_SYNC_ENABLED = "true";
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw Error("Unexpected API call");
  };
  try {
    assert.equal(
      await captureBookeoResponse("/availability/slots", { payload: {} }),
      0,
    );
    await captureBookeoResponse("/bookings", {
      payload: { data: [booking()] },
    });
    await captureBookeoResponse("/bookings", {
      payload: { data: [booking()] },
    });
    assert.equal(
      (await readdir(dir)).filter((f) => f.endsWith(".json")).length,
      1,
    );
    await captureBookeoWebhook(
      { item: booking(), timestamp: "2026-10-23T13:00Z" },
      "event-1",
      { previousMessageLost: true },
    );
    await captureBookeoWebhook(
      { item: booking(), timestamp: "2026-10-23T13:00Z" },
      "event-1",
      { previousMessageLost: true },
    );
    assert.equal(
      (await readdir(dir)).filter((f) => f.endsWith(".json")).length,
      3,
    );
    assert.equal(calls, 0);
    const name = await enqueueSyncJob(
      makeSyncJob("cancel", {
        bookingNumber: "sample",
        capturedAt: Date.parse("2026-10-23T16:00Z"),
      }),
    );
    const data = JSON.parse(await readFile(path.join(dir, name), "utf8"));
    assert.equal(data.kind, "cancel");
  } finally {
    if (oldDir === undefined) delete process.env.DASHBOARD_SYNC_DIR;
    else process.env.DASHBOARD_SYNC_DIR = oldDir;
    if (oldFlag === undefined) delete process.env.DASHBOARD_SYNC_ENABLED;
    else process.env.DASHBOARD_SYNC_ENABLED = oldFlag;
    globalThis.fetch = oldFetch;
    const resolved = path.resolve(dir);
    assert.ok(resolved.startsWith(path.resolve(tmpdir()) + path.sep));
    await rm(resolved, { recursive: true, force: true });
  }
});
test("write failures rollback without treating the change as successful", async () => {
  const db = database();
  const execute = db.connection.execute;
  db.connection.execute = async (sql, args) => {
    if (sql.startsWith("INSERT INTO dashboard_bookings"))
      throw Object.assign(Error("unavailable"), {
        code: "ER_LOCK_WAIT_TIMEOUT",
      });
    return execute(sql, args);
  };
  await assert.rejects(
    applySyncJob(db.connection, makeSyncJob("booking", { booking: booking() })),
    /unavailable/,
  );
  assert.equal(db.commits, 0);
  assert.equal(db.raw, undefined);
});

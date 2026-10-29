import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeBooking,
  parseBookingPage,
  saveBookingPage,
} from "../app/lib/dashboard/bookingImport.mjs";
const booking = () => ({
  bookingNumber: "example",
  productId: "room",
  productName: "Sala",
  canceled: false,
  creationTime: "2026-10-01T23:30:00-03:00",
  startTime: "2026-10-02T20:00:00-03:00",
  participants: { numbers: [{ number: 4 }, { number: 1 }] },
  options: [
    { name: "Experiencia Previa", value: "Primera vez" },
    { name: "Sala adaptada para ni\u00f1os", value: "NO" },
  ],
  price: {
    totalGross: { amount: "128000.10", currency: "ARS" },
    totalPaid: { amount: "0", currency: "ARS" },
  },
});
test("preserves money, full payload, local date offset and option semantics", () => {
  const input = booking();
  const row = normalizeBooking(input);
  assert.equal(row.creation_time_utc, "2026-10-02 02:30:00.000");
  assert.equal(row.total_gross, "128000.10");
  assert.equal(row.total_paid, "0");
  assert.equal(row.total_net, null);
  assert.equal(row.participants_count, 5);
  assert.equal(row.adapted_for_children, false);
  assert.equal(row.experience, "Primera vez");
  assert.deepEqual(JSON.parse(row.raw_payload), input);
});
test("rejects incomplete dates and invalid amounts before writing", () => {
  assert.throws(
    () => normalizeBooking({ ...booking(), startTime: "2026-10-02T20:00:00" }),
    /INVALID_DATE/,
  );
  assert.throws(
    () =>
      normalizeBooking({
        ...booking(),
        price: { totalGross: { amount: "12.345" } },
      }),
    /INVALID_AMOUNT/,
  );
  assert.throws(
    () => parseBookingPage({ message: "error" }),
    /UNEXPECTED_BOOKEO_PAGE/,
  );
});
test("page and checkpoint are committed together; failures rollback", async () => {
  const events = [];
  const connection = {
    beginTransaction: async () => events.push("begin"),
    execute: async (sql) => {
      events.push(
        sql.startsWith("UPDATE dashboard_import_runs") ? "checkpoint" : "row",
      );
      return [[{ revision_ms: 0 }]];
    },
    commit: async () => events.push("commit"),
    rollback: async () => events.push("rollback"),
  };
  await saveBookingPage(connection, [booking()], "run", 2, "token", false);
  assert.deepEqual(events, [
    "begin",
    "row",
    "row",
    "row",
    "row",
    "row",
    "checkpoint",
    "row",
    "commit",
  ]);
  events.length = 0;
  connection.execute = async () => {
    throw Error("WRITE_FAILED");
  };
  await assert.rejects(
    saveBookingPage(connection, [booking()], "run", 2, "token", false),
    /WRITE_FAILED/,
  );
  assert.deepEqual(events, ["begin", "rollback"]);
});

test('adult confirmation counts as no child adaptation; missing confirmation remains unknown',()=>{
 const input={...booking(),productName:'LA GRAN ESTAFA',options:[{name:'Confirmo que somos todos mayores de 14 a\u00f1os',value:'SI'}]};
 assert.equal(normalizeBooking(input).adapted_for_children,false);
 assert.equal(normalizeBooking({...input,options:[]}).adapted_for_children,null);
 assert.equal(normalizeBooking({...input,options:[{...input.options[0],value:'NO'}]}).adapted_for_children,null);
});

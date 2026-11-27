import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SourceTextModule, SyntheticModule } from "node:vm";
import * as crypto from "node:crypto";
import * as bookingJournal from '../app/lib/bookingChangeJournal.mjs';

// Exercise the server modules without contacting Firestore, Bookeo or WhatsApp.
async function setup({ expandCustomerOnly = false } = {}) {
    const records = new Map();
    let booking = { bookingNumber: "123", startTime: new Date(Date.now() + 3600000).toISOString(), customerPhone: "1112345678", customerName: "Cliente" };
    const ref = (path) => ({
        path,
        get: async () => ({ exists: records.has(path), data: () => records.get(path) }),
        set: async (data) => records.set(path, { ...records.get(path), ...data }),
    });
    const db = {
        collection: (name) => ({ doc: (id) => ref(`${name}/${id}`) }),
        doc: ref,
        runTransaction: async (run) => run({
            get: (doc) => doc.get(), set: (doc, data) => doc.set(data),
            create: (doc, data) => { if (records.has(doc.path)) throw Error('ALREADY_EXISTS'); return doc.set(data); },
        }),
    };
    const mocks = {
        "@/app/lib/firebaseAdmin": { getAdminDb: () => db },
        "@/app/lib/bookeoClient": { requestBookeo: async (_path, { query } = {}) => expandCustomerOnly && query?.expandCustomer !== "true"
            ? { bookingNumber: booking.bookingNumber, startTime: booking.startTime, productName: booking.productName, title: booking.customerName }
            : booking },
        "node:crypto": crypto,
        "./bookingPhotoMessage": { isBarberPhotoBooking: () => false },
        './bookingChangeJournal.mjs': bookingJournal,
    };
    const modules = new Map();
    async function load(name) {
        if (modules.has(name)) return modules.get(name);
        let loadedModule;
        if (mocks[name]) {
            const values = mocks[name];
            loadedModule = new SyntheticModule(Object.keys(values), function () {
                for (const [key, value] of Object.entries(values)) this.setExport(key, value);
            });
        } else {
            const file = name.split("/").at(-1);
            loadedModule = new SourceTextModule(await readFile(new URL(`../app/lib/${file}.js`, import.meta.url), "utf8"));
        }
        modules.set(name, loadedModule);
        await loadedModule.link(load);
        return loadedModule;
    }
    const loadedModule = await load("./whatsappBookingConfirmation");
    await loadedModule.evaluate();
    const snapshots = modules.get("@/app/lib/bookeoBookingSnapshots").namespace;
    const confirmationPath = `whatsapp-booking-confirmations/${crypto.createHash("sha256").update("123").digest("hex")}`;
    return { api: loadedModule.namespace, snapshots, records, booking, confirmationPath, setBooking: (next) => { booking = next; } };
}

test("corrected phone persists through polling and webhook synchronization", async () => {
    const { api, snapshots, records, booking, confirmationPath } = await setup();
    const result = await api.updateBookingPhone("123", "+54 9 11 8765 4321");
    assert.equal(result.phone, "5491187654321");
    assert.equal(records.get(confirmationPath).correctedPhone, result.phone);
    await snapshots.saveBookeoBookingSnapshot(booking);
    await snapshots.processBookeoWebhookMessage({ item: booking }, "event-1");
    const snapshot = await snapshots.getBookeoBookingSnapshot("123");
    assert.equal(snapshot.customerPhone, result.phone);
    assert.equal(snapshot.customerPhoneKey, "541187654321");
});

test('enabled journal records phone/snapshot changes together and skips duplicate webhook events', async () => {
    const previous = process.env.BOOKING_CHANGE_JOURNAL_ENABLED;
    process.env.BOOKING_CHANGE_JOURNAL_ENABLED = 'true';
    try {
        const { api, snapshots, records, booking, confirmationPath } = await setup();
        const journals = () => [...records.entries()].filter(([path]) => path.startsWith('booking-change-journal/')).map(([, value]) => value);
        await api.updateBookingPhone('123', '5491187654321');
        const correction = journals().find(entry => entry.mutationCount === 2);
        assert.ok(correction);
        assert.deepEqual(Object.values(correction.mutations).map(change => change.path).sort(), [confirmationPath, 'bookeo-booking-snapshots/123'].sort());
        assert.equal(records.get(confirmationPath).correctedPhone, '5491187654321');
        assert.equal(await snapshots.processBookeoWebhookMessage({ item: booking }, 'event-journal'), true);
        const beforeRetry = journals().length;
        assert.equal(await snapshots.processBookeoWebhookMessage({ item: booking }, 'event-journal'), false);
        assert.equal(journals().length, beforeRetry);
        assert.equal((await snapshots.getBookeoBookingSnapshot('123')).phoneOverride, '5491187654321');
    } finally {
        if (previous === undefined) delete process.env.BOOKING_CHANGE_JOURNAL_ENABLED;
        else process.env.BOOKING_CHANGE_JOURNAL_ENABLED = previous;
    }
});

test("invalid phone and edits during sending are rejected", async () => {
    const { api, records, confirmationPath } = await setup();
    await assert.rejects(api.updateBookingPhone("123", "abc123"), /teléfono válido/);
    records.set(confirmationPath, { status: "sending" });
    await assert.rejects(api.updateBookingPhone("123", "5491187654321"), /termine el envío/);
    assert.equal(records.get(confirmationPath).correctedPhone, undefined);
});

test("saving a phone before the first automatic confirmation does not block it", async () => {
    const { api, booking } = await setup();
    await api.updateBookingPhone("123", "5491187654321");
    assert.equal(await api.claimConfirmation(booking), true);
    assert.equal(await api.claimConfirmation(booking, { resend: true }), false);
});

test("resend clears old delivery state and respects cooldown and booking status", async () => {
    const { api, records, booking, confirmationPath } = await setup();
    records.set(confirmationPath, { status: "sent", sentAt: Date.now() - 120000, messageId: "old", deliveryStatus: "failed" });
    assert.equal(await api.claimConfirmation(booking, { resend: true }), true);
    assert.equal(records.get(confirmationPath).messageId, "");
    assert.equal(records.get(confirmationPath).deliveryStatus, "");
    assert.equal(await api.claimConfirmation(booking, { resend: true }), false);
    records.set(confirmationPath, { status: "sent", sentAt: Date.now() });
    assert.equal(await api.claimConfirmation(booking, { resend: true }), false);
    records.set("reservas-admin-status/123", { estado: "confirmado" });
    records.set(confirmationPath, { status: "error" });
    assert.equal(await api.claimConfirmation(booking, { resend: true }), false);
});

test("manual resend rejects canceled and past bookings before claiming", async () => {
    const { api, booking, setBooking } = await setup();
    setBooking({ ...booking, canceled: true });
    await assert.rejects(api.resendBookingConfirmation("123"), /reservas futuras activas/);
    setBooking({ ...booking, startTime: "2020-01-01T00:00:00Z" });
    await assert.rejects(api.resendBookingConfirmation("123"), /reservas futuras activas/);
});

async function withMockMessages(run, response = { ok: true, json: async () => ({ messages: [{ id: "new-message" }] }) }) {
    const previousFetch = globalThis.fetch;
    const config = { WHATSAPP_ACCESS_TOKEN: "test-token", WHATSAPP_PHONE_NUMBER_ID: "test-number", WHATSAPP_TEMPLATE_NAME: "test-template" };
    const previous = Object.fromEntries(Object.keys(config).map(key => [key, process.env[key]]));
    const messages = [];
    Object.assign(process.env, config);
    globalThis.fetch = async (_url, options) => { messages.push(JSON.parse(options.body)); return response; };
    try { await run(messages); } finally {
        globalThis.fetch = previousFetch;
        for (const [key, value] of Object.entries(previous)) {
            if (value === undefined) delete process.env[key]; else process.env[key] = value;
        }
    }
}

test("manual resend expands the Bookeo customer before selecting the recipient", async () => {
    const { api } = await setup({ expandCustomerOnly: true });
    await withMockMessages(async messages => {
        assert.equal((await api.resendBookingConfirmation("123")).sent, true);
        assert.equal(messages.length, 1);
        assert.equal(messages[0].to, "5491112345678");
    });
});

test("missing and malformed booking phones never reach Meta", async () => {
    await withMockMessages(async messages => {
        for (const phone of ["", " ", "abc", "000", "1"]) {
            const { api, booking, setBooking } = await setup();
            const invalid = { ...booking, customerPhone: phone };
            setBooking(invalid);
            await assert.rejects(api.sendConfirmationTemplate(invalid), /tel[eé]fono/i);
        }
        assert.equal(messages.length, 0);
    });
});

test("Meta rejection preserves its specific reason and trace for diagnosis", async () => {
    const { api, booking, records, confirmationPath } = await setup();
    const response = { ok: false, status: 400, json: async () => ({ error: {
        code: 131009, message: "Parameter value is not valid", fbtrace_id: "test-trace",
        error_data: { details: "Recipient phone number is invalid" },
    } }) };
    await withMockMessages(async messages => {
        await api.claimConfirmation(booking);
        let rejection;
        try { await api.sendConfirmationTemplate(booking); } catch (error) { rejection = error; }
        assert.ok(rejection);
        await api.recordConfirmationError("123", rejection);
        const saved = records.get(confirmationPath);
        assert.match(saved.lastError, /Recipient phone number is invalid/);
        assert.equal(saved.lastErrorCode, 131009);
        assert.equal(saved.lastErrorDetails, "Recipient phone number is invalid");
        assert.equal(saved.lastErrorTraceId, "test-trace");
        assert.equal(messages.length, 1);
    }, response);
});

for (const [input, expected] of [
    ["5491187654321", "5491187654321"],
    ["56912345678", "56912345678"],
    ["+56 9 1234 5678", "56912345678"],
    ["0056 9 1234 5678", "56912345678"],
    ["+598 99 123 456", "59899123456"],
]) {
test(`manual resend preserves the saved international phone: ${input}`, async () => {
    const { api, records, confirmationPath } = await setup();
    const originalFetch = globalThis.fetch;
    const config = {
        WHATSAPP_ACCESS_TOKEN: "test-token",
        WHATSAPP_PHONE_NUMBER_ID: "test-number",
        WHATSAPP_TEMPLATE_NAME: "test-template",
    };
    const previousConfig = Object.fromEntries(Object.keys(config).map((key) => [key, process.env[key]]));
    const messages = [];
    Object.assign(process.env, config);
    globalThis.fetch = async (_url, options) => {
        messages.push(JSON.parse(options.body));
        return { ok: true, json: async () => ({ messages: [{ id: "new-message" }] }) };
    };
    try {
        const saved = await api.updateBookingPhone("123", input);
        assert.equal(saved.phone, expected);
        records.set(confirmationPath, { ...records.get(confirmationPath), status: "sent", sentAt: Date.now() - 120000 });
        assert.equal((await api.resendBookingConfirmation("123")).sent, true);
        assert.equal(messages.length, 1);
        assert.equal(messages[0].to, expected);
        assert.equal(records.get(confirmationPath).messageId, "new-message");
    } finally {
        globalThis.fetch = originalFetch;
        for (const [key, value] of Object.entries(previousConfig)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    }
});
}

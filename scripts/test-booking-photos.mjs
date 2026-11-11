// Run: node --experimental-vm-modules --test scripts/test-booking-photos.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SourceTextModule, SyntheticModule, createContext } from "node:vm";
import * as crypto from "node:crypto";
import * as bookingJournal from '../app/lib/bookingChangeJournal.mjs';

async function setup(mode = "success") {
    const records = new Map();
    const calls = [];
    let queue = Promise.resolve();
    const refFor = (path) => ({
        path,
        get: async () => ({ data: () => records.get(path), exists: records.has(path) }),
        set: async (value, options) => records.set(path, options?.merge ? { ...records.get(path), ...value } : value),
    });
    const db = {
        collection: (name) => ({
            doc: (id) => refFor(`${name}/${id}`),
            where: (field, op, value) => ({ limit: () => ({ get: async () => {
                const docs = [...records].filter(([key, record]) => key.startsWith(`${name}/`) && record[field] === value)
                    .map(([key]) => ({ ref: refFor(key) }));
                return { empty: !docs.length, docs };
            } }) }),
        }),
        runTransaction: (fn) => {
            const result = queue.then(() => fn({ get: (ref) => ref.get(), set: (ref, value, options) => ref.set(value, options) }));
            queue = result.catch(() => {});
            return result;
        },
    };
    const context = createContext({
        Buffer, Blob, FormData, AbortSignal, console,
        process: { env: { WHATSAPP_ACCESS_TOKEN: "test", WHATSAPP_PHONE_NUMBER_ID: "test" } },
        fetch: async (url, options) => {
            calls.push({ url, options });
            if (url.endsWith("/media")) {
                if (mode === "upload-auth") return { ok: false, status: 400, json: async () => ({ error: { message: "Authorization Error", code: 100 } }) };
                return { ok: true, json: async () => ({ id: "media-1" }) };
            }
            if (mode === "timeout") throw new Error("Network disconnected");
            if (mode === "rejected") return { ok: false, status: 400, json: async () => ({ error: { message: "Template rejected" } }) };
            return { ok: true, status: 200, json: async () => ({ messages: [{ id: "message-1" }] }) };
        },
    });
    const sourceModule = new SourceTextModule(await readFile(new URL("../app/lib/whatsappBookingConfirmation.js", import.meta.url), "utf8"), { context });
    await sourceModule.link(async (name) => {
        if (["./whatsappBookingMatch", "./bookingPhotoMessage"].includes(name)) {
            const dependency = new SourceTextModule(await readFile(new URL(`../app/lib/${name.slice(2)}.js`, import.meta.url), "utf8"), { context });
            await dependency.link(() => { throw new Error("Unexpected dependency"); });
            return dependency;
        }
        const values = name === "node:crypto" ? crypto : name.endsWith('bookingChangeJournal.mjs') ? bookingJournal : name.endsWith("firebaseAdmin") ? { getAdminDb: () => db }
            : name.endsWith("bookeoClient") ? { requestBookeo: async () => ({ bookingNumber: "123", startTime: "2026-09-19T12:00:00Z", customer: { phone: "5491155555555", fullName: mode === "event" ? "Cliente EV#123" : "Cliente" }, cancelled: mode === "cancelled" }) }
                : { getBookeoBookingSnapshot: async () => null, saveBookeoBookingSnapshot: async () => {} };
        return new SyntheticModule(Object.keys(values), function () {
            for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        }, { context });
    });
    await sourceModule.evaluate();
    return { api: sourceModule.namespace, calls, records, photo: new Blob([new Uint8Array([255, 216, 255, 224])], { type: "image/jpeg" }) };
}

test("sends the approved image template and blocks duplicate concurrent submissions", async () => {
    const { api, photo, calls } = await setup();
    const results = await Promise.allSettled([api.sendBookingPhoto("123", photo), api.sendBookingPhoto("123", photo)]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(calls.length, 3); // Media upload, photo template and the existing recommendation template.
    const body = JSON.parse(calls[1].options.body);
    assert.equal(body.template.name, "foto_post_visita");
    assert.equal(body.template.language.code, "es_AR");
    assert.equal(body.template.components[0].parameters[0].image.id, "media-1");
    assert.equal(body.to, "5491155555555");
    assert.equal(JSON.parse(calls[2].options.body).template.name, 'recomendanos_recoleta');
});

test("EV# bookings skip confirmation without database operations and still permit photos", async () => {
    const { api, records, calls, photo } = await setup("event");
    const booking = { bookingNumber: "123", customer: { fullName: "Cliente ev#123" } };
    assert.equal(await api.claimConfirmation(booking), false);
    assert.equal((await api.sendConfirmationTemplate(booking)).reason, "event_booking");
    assert.equal(records.size, 0);
    assert.equal(calls.length, 0);
    assert.equal(api.isConfirmationExcluded({ customerName: "Cliente regular" }), false);
    assert.equal((await api.sendBookingPhoto("123", photo)).sentAt > 0, true);
    assert.equal(calls.length, 3);
});

test("confirmation checks the current Bookeo name before sending", async () => {
    const { api, calls } = await setup("event");
    const result = await api.sendConfirmationTemplate({ bookingNumber: "123", customerName: "Nombre anterior" });
    assert.equal(result.reason, "event_booking");
    assert.equal(calls.length, 0);
});

test("confirmed and cancelled admin bookings cannot claim a confirmation", async () => {
    for (const estado of ["confirmado", "cancelado"]) {
        const { api, records, calls } = await setup();
        records.set("reservas-admin-status/123", { estado });
        assert.equal(await api.claimConfirmation({ bookingNumber: "123" }), false);
        assert.equal(records.size, 1);
        assert.equal(calls.length, 0);
    }
    const { api } = await setup();
    assert.equal(await api.claimConfirmation({ bookingNumber: "123" }), true);
});

test("confirmation skips a booking confirmed after it was claimed", async () => {
    const { api, records, calls } = await setup();
    const booking = { bookingNumber: "123" };
    assert.equal(await api.claimConfirmation(booking), true);
    records.set("reservas-admin-status/123", { estado: "confirmado" });
    const result = await api.sendConfirmationTemplate(booking);
    assert.equal(result.sent, false);
    assert.equal(result.reason, "booking_confirmed");
    assert.equal(calls.length, 0);
    const confirmation = [...records.entries()].find(([key]) => key.startsWith("whatsapp-booking-confirmations/"))[1];
    assert.equal(confirmation.status, "confirmado");
});

test("validates image contents and cancelled reservations before uploading", async () => {
    const { api, calls } = await setup();
    await assert.rejects(api.sendBookingPhoto("123", new Blob(["not an image"], { type: "image/jpeg" })));
    assert.equal(calls.length, 0);
    const cancelled = await setup("cancelled");
    await assert.rejects(cancelled.api.sendBookingPhoto("123", cancelled.photo));
    assert.equal(cancelled.calls.length, 0);
});

test("uncertain delivery blocks retry and webhook reconciles it without regressing read status", async () => {
    const { api, photo, records, calls } = await setup("timeout");
    await assert.rejects(api.sendBookingPhoto("123", photo));
    const record = [...records.values()][0];
    assert.equal(record.status, "unknown");
    await assert.rejects(api.sendBookingPhoto("123", photo));
    assert.equal(calls.length, 2);
    await api.recordWhatsAppStatus({ id: "message-1", status: "read", biz_opaque_callback_data: record.attemptId });
    await api.recordWhatsAppStatus({ id: "message-1", status: "sent" });
    assert.equal([...records.values()][0].deliveryStatus, "read");
    assert.equal([...records.values()][0].status, "sent");
});

test("explicit API rejection permits a retry", async () => {
    const { api, photo, records, calls } = await setup("rejected");
    await assert.rejects(api.sendBookingPhoto("123", photo));
    assert.equal([...records.values()][0].status, "error");
    await assert.rejects(api.sendBookingPhoto("123", photo));
    assert.equal(calls.length, 4);
});

test("upload authorization failure identifies Meta and never submits a message", async () => {
    const { api, photo, records, calls } = await setup("upload-auth");
    await assert.rejects(api.sendBookingPhoto("123", photo), /Meta rechazó la subida de la foto.*100/);
    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.endsWith("/media"));
    assert.equal([...records.values()][0].status, "error");
});

test("upload route rejects unauthorized users and oversized request bodies", async () => {
    let email = "customer@example.com";
    let sends = 0;
    const context = createContext({ Response, Buffer });
    const route = new SourceTextModule(await readFile(new URL("../app/api/admin/whatsapp-photos/route.js", import.meta.url), "utf8"), { context });
    await route.link(async (name) => {
        const values = name.endsWith("firebaseAdmin")
            ? { getAdminAuth: () => ({ verifyIdToken: async () => ({ email }) }) }
            : { sendBookingPhoto: async () => { sends++; } };
        return new SyntheticModule(Object.keys(values), function () {
            for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        }, { context });
    });
    await route.evaluate();
    const request = () => new Request("http://localhost/api/admin/whatsapp-photos", {
        method: "POST", headers: { authorization: "Bearer test", "content-length": String(7 * 1024 * 1024) }, body: "test",
    });
    assert.equal((await route.namespace.POST(request())).status, 403);
    email = "user@admin.example.com";
    assert.equal((await route.namespace.POST(request())).status, 413);
    const tooLarge = new Request("http://localhost/api/admin/whatsapp-photos", {
        method: "POST", headers: { authorization: "Bearer test" }, body: new Uint8Array(6 * 1024 * 1024),
    });
    assert.equal((await route.namespace.POST(tooLarge)).status, 413);
    assert.equal(sends, 0);
});

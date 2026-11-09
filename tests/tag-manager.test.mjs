import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { tagManagerBootstrap } from "../app/lib/tagManager.mjs";

function browser({ pathname = "/es", search = "", readyState = "loading", dataLayer = [] } = {}) {
    let now = 0, nextTimer = 0;
    const listeners = new Map(), timers = new Map(), scripts = [];
    const window = {
        location: { pathname, search }, dataLayer,
        addEventListener(name, callback) { listeners.set(name, callback); },
        removeEventListener(name, callback) { if (listeners.get(name) === callback) listeners.delete(name); },
        setTimeout(callback, delay) { const id = ++nextTimer; timers.set(id, { at: now + delay, callback }); return id; },
        clearTimeout(id) { timers.delete(id); },
    };
    const document = {
        readyState,
        createElement: () => ({}),
        head: { appendChild: script => scripts.push(script) },
    };
    const context = { window, document };
    runInNewContext(tagManagerBootstrap, context);
    return {
        window, scripts, listeners,
        rerun: () => runInNewContext(tagManagerBootstrap, context),
        dispatch: name => listeners.get(name)?.(),
        advance(ms) {
            const end = now + ms;
            for (;;) {
                const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
                if (!due) break;
                now = due[1].at;
                timers.delete(due[0]);
                due[1].callback();
            }
            now = end;
        },
    };
}

test("informational pages defer the container until two seconds after load", () => {
    const b = browser();
    assert.equal(b.scripts.length, 0);
    b.dispatch("load");
    b.advance(1999);
    assert.equal(b.scripts.length, 0);
    b.advance(1);
    assert.equal(b.scripts.length, 1);
    assert.equal(b.scripts[0].src, "https://www.googletagmanager.com/gtm.js?id=GTM-T4LTBQDC");
    assert.equal(b.scripts[0].async, true);
    assert.equal(b.listeners.size, 0);
});

test("the four-second deadline starts GTM even before window load", () => {
    const b = browser();
    b.advance(3999);
    assert.equal(b.scripts.length, 0);
    b.advance(1);
    assert.equal(b.scripts.length, 1);
});

for (const event of ["pointerdown", "keydown", "touchstart", "wheel"]) {
    test(`${event} starts the container once and cancels the timers`, () => {
        const b = browser();
        b.dispatch(event);
        b.window.gamehouseLoadTagManager();
        b.rerun();
        b.advance(10000);
        assert.equal(b.scripts.length, 1);
        assert.equal(b.window.dataLayer.filter(e => e.event === "gtm.js").length, 1);
        assert.equal(b.listeners.size, 0);
    });
}

test("reservations, gift cards and Tag Assistant start immediately", () => {
    for (const pathname of ["/es/reservar", "/es/reservar/datos", "/es/reservar/completada", "/en/book", "/en/book/details", "/en/book/completed", "/es/gift-card", "/en/gift-card/success"]) {
        assert.equal(browser({ pathname }).scripts.length, 1, pathname);
    }
    assert.equal(browser({ search: "?gtm_debug=x" }).scripts.length, 1);
    assert.equal(browser({ search: "?x=1&gtm_preview=env-1" }).scripts.length, 1);
});

test("preexisting and early booking events retain their queue and order", () => {
    const queue = [{ event: "existing" }];
    const b = browser({ dataLayer: queue });
    b.window.dataLayer.push({ event: "booking_step_view", booking_step: 3 });
    b.window.gamehouseLoadTagManager();
    assert.equal(b.window.dataLayer, queue);
    assert.deepEqual(queue.map(e => e.event), ["existing", "gtm.js", "booking_step_view"]);
    assert.equal(b.scripts.length, 1);
});

test("a bootstrap installed after window load still has a bounded delay", () => {
    const b = browser({ readyState: "complete" });
    b.advance(2000);
    assert.equal(b.scripts.length, 1);
    b.advance(4000);
    assert.equal(b.scripts.length, 1);
});

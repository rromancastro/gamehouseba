import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import { createReservationPdfElement } from '../app/lib/reservationPdf.mjs';

const details = (extra = {}) => ({ locale: 'es', siteAddress: 'Paran\u00e1 1022, CABA', basePrice: '$60.000',
    finalPrice: '$54.000', discountCode: 'PROMO10', logoUrl: '/logo-email.png', reservationNumber: 'ABC123',
    roomName: 'El otro lado', siteLabel: 'Recoleta', slotDate: 'S\u00e1bado 5, diciembre 2026', slotTime: '20:00', ...extra });

function elementFor(input) {
    const previous = globalThis.document;
    globalThis.document = { createElement: tag => { assert.equal(tag, 'div'); return { style: {}, innerHTML: '' }; } };
    try { return createReservationPdfElement(input); }
    finally { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; }
}

test('normal reservation PDFs retain their original size, confirmation details, discount and logo', () => {
    const element = elementFor(details());
    assert.equal(element.style.width, '493px'); assert.equal(element.style.height, '625px');
    for (const text of ['RESERVA\nCONFIRMADA', 'ABC123', 'Paran\u00e1 1022, CABA', 'Recoleta',
        'S\u00e1bado 5, diciembre 2026', '20:00', '$60.000', '$54.000', 'PROMO10', '/logo-email.png']) {
        assert.ok(element.innerHTML.includes(text), text);
    }
    assert.equal(element.innerHTML.includes('booking-download-pdf__payment'), false);
});

test('paid confirmation adds escaped payment rows in both languages and enough space for the footer', () => {
    for (const locale of ['es', 'en']) {
        const element = elementFor(details({ locale, depositPaid: '$3 <paid>', remainingBalance: '$53.997 & due',
            roomName: '<script>bad</script>', logoUrl: '/logo.png" onerror="bad' }));
        assert.equal(element.style.height, '705px');
        assert.match(element.innerHTML, /height: 697px/);
        assert.equal((element.innerHTML.match(/<p class="booking-download-pdf__payment">/g) || []).length, 2);
        assert.ok(element.innerHTML.includes(locale === 'es' ? 'Se\u00f1a pagada:' : 'Deposit paid:'));
        assert.ok(element.innerHTML.includes(locale === 'es' ? 'Saldo pendiente:' : 'Remaining balance:'));
        assert.ok(element.innerHTML.includes('$3 &lt;paid&gt;')); assert.ok(element.innerHTML.includes('$53.997 &amp; due'));
        assert.equal(element.innerHTML.includes('<script>'), false);
        assert.ok(element.innerHTML.includes('src="/logo.png&quot; onerror=&quot;bad"'));
        assert.ok(element.innerHTML.indexOf('booking-download-pdf__payment">') < element.innerHTML.indexOf('<img class="booking-download-pdf__logo"'));
    }
    assert.equal(elementFor(details({ depositPaid: '$3' })).style.height, '665px');
    assert.equal(elementFor(details({ depositPaid: null, remainingBalance: '' })).style.height, '625px');
    assert.ok(elementFor(details({ remainingBalance: 0 })).innerHTML.includes('Saldo pendiente: <strong>0</strong>'));
});

async function downloaderFixture() {
    const state = { appended: 0, removed: 0, failure: null };
    const document = {
        fonts: { ready: Promise.resolve() }, body: { appendChild: () => { state.appended++; } },
        createElement: () => ({ style: {}, innerHTML: '', querySelector: () => ({ complete: true }), remove: () => { state.removed++; } }),
    };
    const context = createContext({ document });
    const loadedModule = new SourceTextModule(await readFile(new URL('../app/lib/reservationPdf.mjs', import.meta.url), 'utf8'), {
        context,
        importModuleDynamically: async name => {
            const values = name === 'jspdf' ? { jsPDF: class {
                constructor(options) { state.pdf = options; }
                addImage(...args) { state.image = args; }
                save(filename) { state.filename = filename; }
            } } : { default: async (_element, options) => {
                assert.equal(name, 'html2canvas'); state.canvas = options;
                if (state.failure) throw state.failure;
                return { toDataURL: () => 'data:image/png;base64,fixture' };
            } };
            const dependency = new SyntheticModule(Object.keys(values), function () {
                for (const [key, value] of Object.entries(values)) this.setExport(key, value);
            }, { context });
            await dependency.link(() => {}); await dependency.evaluate(); return dependency;
        },
    });
    await loadedModule.link(() => {}); await loadedModule.evaluate();
    return { state, download: loadedModule.namespace.downloadReservationPdf };
}

test('download uses one consistent canvas, PDF page and image size for normal and paid confirmations', async () => {
    for (const payments of [{}, { depositPaid: '$3', remainingBalance: '$53.997' }]) {
        const { state, download } = await downloaderFixture();
        await download(details({ ...payments, reservationNumber: 'ABC/123?<script>' }));
        const height = payments.depositPaid ? 705 : 625;
        assert.equal(state.pdf.format[0], 493); assert.equal(state.pdf.format[1], height);
        assert.equal(state.canvas.height, height); assert.equal(state.canvas.windowHeight, height);
        assert.equal(state.image[4], 493); assert.equal(state.image[5], height);
        assert.equal(state.appended, 1); assert.equal(state.removed, 1);
        assert.equal(state.filename, 'reserva-game-house-ABC123script.pdf');
    }
});

test('failed PDF capture always removes the offscreen element and never saves a broken download', async () => {
    const { state, download } = await downloaderFixture(); state.failure = Error('capture failed');
    await assert.rejects(download(details({ depositPaid: '$3', remainingBalance: '$53.997' })), /capture failed/);
    assert.equal(state.appended, 1); assert.equal(state.removed, 1); assert.equal(state.filename, undefined);
});

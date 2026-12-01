import { randomUUID, randomBytes, timingSafeEqual } from 'node:crypto';
import { MercadoPagoConfig, Payment, Preference } from 'mercadopago';
import { getAdminDb } from '@/app/lib/firebaseAdmin';
import { requestDepositBookeo as requestBookeo, isLocalBookingPaymentTest } from '@/app/lib/bookingDepositBookeo';
import { invalidateBookeoCache } from '@/app/lib/bookeoCache';
import { saveBookeoBookingSnapshot } from '@/app/lib/bookeoBookingSnapshots';
import { captureBookeoResponse } from './dashboard/syncOutbox.mjs';
import { scheduleDashboardSync } from './dashboard/scheduleSync';
import { BOOKING_HOLD_SECONDS, formatBookingDepositAmount, publicBookingPayload, requiresBookingDeposit } from './bookingDepositPolicy.mjs';
import { areBookingDepositsEnabled, getBookingDepositAmount, getBookingDepositCheckoutMode, getBookingDepositSiteUrl, isValidBookingDepositAmount } from './bookingDepositConfig.mjs';
import { getBookingTotalAmount } from './bookingConfirmationDetails.mjs';

const COLLECTION = 'booking-deposits';
const REFERENCE = /^booking-deposit-[a-f0-9-]{36}$/;
let permissionsValidUntil = 0;
const fail = (message, status = 409) => { throw Object.assign(new Error(message), { status }); };
const NON_CREATING_BOOKEO_STATUSES = new Set([400, 401, 403, 404, 405, 409, 410, 413, 414, 415, 422, 429]);
const wasDefinitelyNotCreated = error => error.bookeoRequestNotSent === true || (
    error.bookeoResponseReceived === true && NON_CREATING_BOOKEO_STATUSES.has(error.status)
);
const retrySeconds = error => Math.max(Number(error.retryAfter) || (error.status === 429 ? 60 : 30), 1);
const paymentClient = () => {
    if (!process.env.MP_ACCESS_TOKEN) fail('Falta configurar Mercado Pago.', 503);
    return new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN });
};
const refFor = (reference) => {
    if (!REFERENCE.test(String(reference || ''))) fail('Referencia de reserva inválida.', 400);
    return getAdminDb().collection(COLLECTION).doc(reference);
};
const releaseHold = (id) => requestBookeo(`/holds/${encodeURIComponent(id)}`, {
    method: 'DELETE', captureDashboard: false,
}).catch(() => {});

// A date supplied by the browser is only a search hint. Match Bookeo's actual slot
// before deciding whether the customer must pay (including eventId-only bookings).
export async function resolvePublicBookingStart(input, hint) {
    const time = Date.parse(hint || input.startTime);
    if (!Number.isFinite(time)) fail('Seleccioná nuevamente el horario de la reserva.', 400);
    const now = Date.now();
    if (time <= now || time > now + 17 * 86400_000) fail('La fecha está fuera del período de reservas.', 400);
    const result = await requestBookeo('/availability/matchingslots', {
        method: 'POST', captureDashboard: false,
        query: { itemsPerPage: 300 },
        body: {
            productId: input.productId,
            startTime: new Date(time - 1000).toISOString(),
            endTime: new Date(time + 1000).toISOString(),
            peopleNumbers: input.participants.numbers,
            ...(input.options ? { options: input.options } : {}),
        },
    });
    const slot = result?.data?.find((item) => (
        Date.parse(item.startTime) === time && (!input.eventId || item.eventId === input.eventId)
    ));
    if (!slot) fail('Ese horario ya no está disponible. Elegí otro turno.');
    return slot.startTime;
}

export async function createBookingDeposit(req, input, startTime, locale = 'es') {
    if (!areBookingDepositsEnabled()) fail('Las señas de reservas están desactivadas.', 503);
    if (!requiresBookingDeposit(startTime)) fail('Este turno no requiere seña.', 400);
    const amount = getBookingDepositAmount();
    const checkoutMode = getBookingDepositCheckoutMode();
    const client = paymentClient();
    if (permissionsValidUntil <= Date.now()) {
        const info = await requestBookeo('/settings/apikeyinfo', { captureDashboard: false });
        if (!info?.permissions?.some((permission) => ['payments_rw_own', 'payments_rw_all'].includes(permission))) {
            fail('Bookeo necesita permiso para registrar pagos antes de poder cobrar señas. Contactanos para reservar.', 503);
        }
        permissionsValidUntil = Date.now() + 10 * 60_000;
    }
    const payload = publicBookingPayload(input);
    const hold = await requestBookeo('/holds', {
        method: 'POST', query: { holdDurationSeconds: BOOKING_HOLD_SECONDS },
        body: payload, captureDashboard: false,
    });
    if (!hold?.id) fail('No se pudo bloquear el horario.', 502);
    try {
        // Leave a minute for payment notification and booking creation.
        const expiresAt = Math.min(Date.parse(hold.expiration), Date.now() + BOOKING_HOLD_SECONDS * 1000) - 60_000;
        if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) fail('El bloqueo del horario venció. Intentá nuevamente.');
        const reference = `booking-deposit-${randomUUID()}`;
        const token = randomBytes(32).toString('hex');
        const ref = refFor(reference);
        const siteUrl = getBookingDepositSiteUrl(req);
        const returnUrl = `${siteUrl}/${locale === 'en' ? 'en' : 'es'}/reservar/pago?reference=${reference}&token=${token}`;
        await ref.set({
            token, payload, startTime, holdId: hold.id, holdExpiresAt: Date.parse(hold.expiration),
            expiresAt, createdAt: Date.now(), amount, checkoutMode, status: 'pending', testMode: isLocalBookingPaymentTest(),
        });
        const preferenceBody = {
            items: [{ id: 'booking-deposit', title: 'Seña de reserva Game House', quantity: 1,
                currency_id: 'ARS', unit_price: amount }],
            payer: { name: payload.customer.firstName, surname: payload.customer.lastName,
                email: checkoutMode === 'test' && process.env.MP_TEST_BUYER_EMAIL
                    ? process.env.MP_TEST_BUYER_EMAIL : payload.customer.emailAddress },
            external_reference: reference,
            metadata: { booking_deposit_reference: reference },
            back_urls: { success: returnUrl, failure: returnUrl, pending: returnUrl },
            binary_mode: true,
            payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }] },
            expires: true, expiration_date_from: new Date().toISOString(), expiration_date_to: new Date(expiresAt).toISOString(),
        };
        if (siteUrl.startsWith('https://')) {
            preferenceBody.auto_return = 'approved';
            preferenceBody.notification_url = `${siteUrl}/api/booking-deposit-webhook`;
        }
        const preference = await new Preference(client).create({ body: preferenceBody });
        const checkoutUrl = isLocalBookingPaymentTest() ? preference.sandbox_init_point : checkoutMode === 'test'
            ? preference.sandbox_init_point || preference.init_point : preference.init_point;
        if (!checkoutUrl) fail('Mercado Pago no devolvió una URL de pago.', 502);
        if (isLocalBookingPaymentTest() && !['sandbox.mercadopago.com', 'sandbox.mercadopago.com.ar'].includes(new URL(checkoutUrl).hostname)) {
            fail('El perfil local requiere una URL de checkout sandbox de Mercado Pago.', 503);
        }
        await ref.set({ preferenceId: preference.id, checkoutUrl }, { merge: true });
        return { requiresDeposit: true, checkout_url: checkoutUrl, reference, expiresAt, amount };
    } catch (error) {
        await releaseHold(hold.id);
        throw error;
    }
}

async function syncBooking(booking) {
    if (isLocalBookingPaymentTest()) return;
    const results = await Promise.allSettled([
        invalidateBookeoCache(), saveBookeoBookingSnapshot(booking),
        captureBookeoResponse('/bookings', { method: 'POST', payload: booking, capturedAt: Date.now() })
            .then((queued) => { if (queued) scheduleDashboardSync(); }),
    ]);
    for (const result of results) {
        if (result.status === 'rejected') console.error('No se pudo sincronizar la reserva con seña.', result.reason);
    }
}

async function findCreatedBooking(record, reference) {
    let query = {
        startTime: new Date(Date.parse(record.startTime) - 1000).toISOString(),
        endTime: new Date(Date.parse(record.startTime) + 1000).toISOString(),
        productId: record.payload.productId, itemsPerPage: 100, includeCanceled: true, expandCustomer: true,
    };
    for (let pageNumber = 1; pageNumber <= 50; pageNumber += 1) {
        const page = await requestBookeo('/bookings', { query, captureDashboard: false });
        const booking = page?.data?.find((item) => item.externalRef === reference);
        if (booking) return booking;
        if (pageNumber >= Number(page?.info?.totalPages || 1)) return null;
        if (!page?.info?.pageNavigationToken) fail('La búsqueda de confirmación quedó incompleta.', 503);
        query = { pageNavigationToken: page.info.pageNavigationToken, pageNumber: pageNumber + 1 };
    }
    fail('No se pudo completar la búsqueda de confirmación.', 503);
}

export async function confirmBookingDeposit(paymentId, expectedReference) {
    if (!/^[0-9]{1,30}$/.test(String(paymentId || ''))) fail('Identificador de pago inválido.', 400);
    const payment = await new Payment(paymentClient()).get({ id: paymentId });
    if (isLocalBookingPaymentTest() && payment.live_mode !== false) fail('El entorno local solo acepta pagos de prueba de Mercado Pago.', 422);
    const reference = payment.external_reference;
    const ref = refFor(reference);
    if (expectedReference && reference !== expectedReference) fail('El pago no corresponde a esta reserva.', 422);
    if (payment.status !== 'approved') return { status: payment.status || 'pending' };
    if (payment.currency_id !== 'ARS' ||
        payment.metadata?.booking_deposit_reference !== reference || Number(payment.transaction_amount_refunded || 0) > 0) {
        fail('El pago no corresponde a la seña de esta reserva.', 422);
    }
    const owner = randomUUID();
    const db = getAdminDb();
    const record = await db.runTransaction(async (tx) => {
        const snapshot = await tx.get(ref);
        if (!snapshot.exists) fail('No se encontró la reserva asociada al pago.', 404);
        const current = snapshot.data();
        if (!isValidBookingDepositAmount(current.amount) ||
            Number(payment.transaction_amount) !== current.amount) fail('El importe pagado no coincide con la seña de esta reserva.', 422);
        if (Boolean(current.testMode) !== isLocalBookingPaymentTest()) fail('La solicitud pertenece a otro entorno de pago.', 422);
        if (!current.testMode && current.checkoutMode === 'production' && payment.live_mode !== true) {
            fail('Esta reserva requiere un pago real aprobado por Mercado Pago.', 422);
        }
        if (current.paymentId && String(current.paymentId) !== String(payment.id)) fail('Esta reserva ya tiene otro pago asociado.', 422);
        if (current.booking) return current;
        if (current.lockUntil > Date.now() || current.nextBookeoAttemptAt > Date.now()) return {
            deferred: true, retryAfter: current.nextBookeoAttemptAt > Date.now()
                ? Math.max(1, Math.ceil((current.nextBookeoAttemptAt - Date.now()) / 1000)) : 5,
        };
        tx.set(ref, { owner, lockUntil: Date.now() + 120_000, nextBookeoAttemptAt: 0, paymentId: String(payment.id), status: 'processing' }, { merge: true });
        return current;
    });
    if (record.deferred) return { status: 'processing', retryAfter: record.retryAfter };
    if (record.booking) return { status: 'confirmed', booking: record.booking };

    let creatingBooking = false;
    try {
        let booking;
        if (record.createAttempted) {
            // A timeout may hide a successful POST. Reconcile by our reference;
            // never blindly repeat a booking/payment creation with an uncertain outcome.
            booking = await findCreatedBooking(record, reference);
            if (!booking) fail('Recibimos tu seña. Estamos verificando la reserva; no vuelvas a pagar.', 503);
        } else {
            let holdId = record.holdId;
            if (record.holdExpiresAt <= Date.now() + 15_000) {
                const hold = await requestBookeo('/holds', {
                    method: 'POST', body: record.payload, captureDashboard: false,
                    query: { holdDurationSeconds: BOOKING_HOLD_SECONDS,
                        ...(record.holdExpiresAt > Date.now() && holdId ? { previousHoldId: holdId } : {}) },
                });
                if (!hold?.id) fail('Recibimos tu seña, pero necesitamos verificar la disponibilidad del turno.', 503);
                holdId = hold.id;
                await ref.set({ holdId, holdExpiresAt: Date.parse(hold.expiration) }, { merge: true });
            }
            const note = `Seña de ${formatBookingDepositAmount(record.amount)} pagada por Mercado Pago. Pago ${payment.id}.`;
            await db.runTransaction(async (tx) => {
                const latest = (await tx.get(ref)).data();
                if (latest.owner !== owner || latest.createAttempted) fail('La reserva ya se está procesando.', 503);
                tx.set(ref, { createAttempted: true }, { merge: true });
            });
            creatingBooking = true;
            booking = await requestBookeo('/bookings', {
                method: 'POST', captureDashboard: false,
                signal: AbortSignal.timeout(30_000),
                query: { previousHoldId: holdId, notifyUsers: true, notifyCustomer: true },
                body: {
                    ...record.payload, ...(isLocalBookingPaymentTest() ? { startTime: record.startTime } : {}), externalRef: reference,
                    initialPayments: [{ amount: { amount: String(record.amount), currency: 'ARS' },
                        receivedTime: payment.date_approved || new Date().toISOString(),
                        reason: 'Seña de reserva', paymentMethod: 'other', paymentMethodOther: 'Mercado Pago', comment: note }],
                },
            });
            if (!booking?.bookingNumber) fail('Recibimos tu seña. Estamos verificando la confirmación de Bookeo.', 503);
        }
        // The accepted request carries contact details even when Bookeo returns
        // only customerId/title; explicit customer fields from Bookeo win.
        booking = { ...booking, customer: { ...record.payload.customer, ...booking.customer } };
        await ref.set({ booking, status: 'confirmed', lockUntil: 0, nextBookeoAttemptAt: 0, confirmedAt: Date.now(), lastError: null }, { merge: true });
        await syncBooking(booking);
        return { status: 'confirmed', booking };
    } catch (error) {
        const retryAfter = retrySeconds(error);
        await db.runTransaction(async (tx) => {
            const latest = (await tx.get(ref)).data();
            if (latest?.owner === owner && !latest.booking) {
                tx.set(ref, { status: 'verification_required', lockUntil: 0,
                    nextBookeoAttemptAt: Date.now() + retryAfter * 1000, lastError: error.message,
                    // Retry a known rejection; uncertain writes still reconcile by
                    // externalRef, so neither the booking nor its payment is duplicated.
                    ...(creatingBooking && wasDefinitelyNotCreated(error) ? { createAttempted: false } : {}),
                }, { merge: true });
            }
        });
        console.error('Error al confirmar reserva con seña', { reference, message: error.message });
        throw Object.assign(Error('Recibimos tu seña, pero la reserva todavía necesita confirmación. No vuelvas a pagar; contactanos con tu referencia si el problema continúa.'), { status: 503, retryAfter });
    }
}

async function confirmedDepositStatus(record, ref) {
    const analyticsDisabled = record.testMode === true || record.checkoutMode === 'test';
    if (!analyticsDisabled && getBookingTotalAmount(record.booking) === null) {
        // A successful booking POST may return only partial details. Keep the
        // confirmation visible and read its authoritative total without another POST.
        const lookup = await getAdminDb().runTransaction(async tx => {
            const current = (await tx.get(ref)).data();
            if (getBookingTotalAmount(current.booking) !== null || current.nextBookingDetailsAttemptAt > Date.now()) {
                return { record: current, fetch: false };
            }
            const nextBookingDetailsAttemptAt = Date.now() + 30_000;
            tx.set(ref, { nextBookingDetailsAttemptAt }, { merge: true });
            return { record: { ...current, nextBookingDetailsAttemptAt }, fetch: true };
        });
        record = lookup.record;
        if (lookup.fetch) {
            try {
                const details = await requestBookeo(`/bookings/${encodeURIComponent(record.booking.bookingNumber)}`, {
                    captureDashboard: false, signal: AbortSignal.timeout(10_000),
                });
                if (String(details?.bookingNumber) === String(record.booking.bookingNumber) && getBookingTotalAmount(details) !== null) {
                    const booking = { ...record.booking, ...details,
                        price: { ...record.booking.price, ...details.price },
                        customer: { ...record.booking.customer, ...details.customer } };
                    await ref.set({ booking, nextBookingDetailsAttemptAt: 0 }, { merge: true });
                    record = { ...record, booking, nextBookingDetailsAttemptAt: 0 };
                }
            } catch (error) {
                const nextBookingDetailsAttemptAt = Date.now() + retrySeconds(error) * 1000;
                await ref.set({ nextBookingDetailsAttemptAt }, { merge: true });
                record = { ...record, nextBookingDetailsAttemptAt };
                // Do not expose a provider error or turn an already-paid booking
                // into a failed confirmation just because its price is unavailable.
                console.error('No se pudo recuperar el total de la reserva confirmada.', { status: error.status || 503 });
            }
        }
    }
    const analyticsPending = !analyticsDisabled && getBookingTotalAmount(record.booking) === null;
    return { status: 'confirmed', booking: record.booking, amount: record.amount, testMode: record.testMode === true,
        ...(analyticsDisabled ? { analyticsDisabled: true } : {}),
        ...(analyticsPending ? { analyticsPending: true,
            retryAfter: Math.max(1, Math.ceil(((record.nextBookingDetailsAttemptAt || Date.now() + 30_000) - Date.now()) / 1000)) } : {}) };
}

export async function getBookingDepositStatus({ reference, token, paymentId }) {
    const ref = refFor(reference);
    const snapshot = await ref.get();
    const record = snapshot.data();
    const supplied = Buffer.from(String(token || ''));
    const expected = Buffer.from(String(record?.token || ''));
    if (!snapshot.exists || !expected.length || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
        fail('No se encontró esta solicitud de reserva.', 404);
    }
    if (record.booking) return confirmedDepositStatus(record, ref);
    if (record.paymentId && record.nextBookeoAttemptAt > Date.now()) return {
        status: 'processing', retryAfter: Math.max(1, Math.ceil((record.nextBookeoAttemptAt - Date.now()) / 1000)),
        amount: record.amount, testMode: record.testMode === true,
    };
    let id = record.paymentId || paymentId;
    if (!id) {
        const payments = await new Payment(paymentClient()).search({ options: {
            external_reference: reference, sort: 'date_created', criteria: 'desc', limit: 10,
        } });
        id = (payments.results?.find((item) => item.status === 'approved') || payments.results?.[0])?.id;
    }
    if (id) {
        const result = await confirmBookingDeposit(id, reference);
        if (result.status === 'confirmed') return confirmedDepositStatus({ ...record, booking: result.booking }, ref);
        if (result.status === 'processing') return { ...result, amount: record.amount, testMode: record.testMode === true };
        if (result.status !== 'pending' && result.status !== 'in_process') return { status: result.status,
            checkoutUrl: record.expiresAt > Date.now() ? record.checkoutUrl : null };
    }
    return { status: record.expiresAt <= Date.now() ? 'expired' : 'pending', testMode: record.testMode === true,
        checkoutUrl: record.expiresAt > Date.now() ? record.checkoutUrl : null };
}

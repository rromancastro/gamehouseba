import nextEnv from '@next/env';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isIP } from 'node:net';
import { areBookingDepositsEnabled, getBookingDepositAmount, getBookingDepositCheckoutMode,
    getBookingDepositSiteUrl } from '../app/lib/bookingDepositConfig.mjs';

const fail = (message, details = {}) => { throw Object.assign(Error(message), details); };

export function validateBookingDepositEnvironment(env) {
    if (!areBookingDepositsEnabled(env)) fail('BOOKING_DEPOSITS_ENABLED debe ser true.');
    const amount = getBookingDepositAmount(env);
    if (!Number.isSafeInteger(amount) || amount < 1) fail('La seña debe ser un entero positivo seguro.');
    if (getBookingDepositCheckoutMode(env) !== 'production') fail('El checkout de reservas debe usar production.');
    if (env.LOCAL_SQL_MODE === 'true' || env.LOCAL_BOOKING_PAYMENT_TEST === 'true') fail('Desactivá los perfiles locales de prueba.');
    if (env.DOCUMENT_STORE_BACKEND !== 'mysql' || env.SITE_CONTENT_MYSQL_ENABLED !== 'true') {
        fail('El VPS debe usar DOCUMENT_STORE_BACKEND=mysql y SITE_CONTENT_MYSQL_ENABLED=true.');
    }
    const configuredUrl = env.BOOKING_DEPOSIT_SITE_URL || env.NEXT_PUBLIC_SITE_URL;
    if (!configuredUrl) fail('Falta la URL pública del sitio para los retornos y webhook.');
    let siteUrl;
    try { siteUrl = getBookingDepositSiteUrl({ url: configuredUrl }, env); }
    catch { fail('La URL del sitio debe ser un dominio público HTTPS sin credenciales.'); }
    const url = new URL(siteUrl);
    const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (url.protocol !== 'https:' || isIP(hostname) || !hostname.includes('.') ||
        /(^|\.)(localhost|local|internal|test|invalid)\.?$/.test(hostname)) {
        fail('La URL del sitio debe usar HTTPS y un dominio público.');
    }
    for (const field of ['BOOKEO_API_KEY', 'BOOKEO_SECRET_KEY', 'MP_ACCESS_TOKEN']) {
        if (!String(env[field] || '').trim()) fail(`Falta configurar ${field}.`);
    }
    if (env.MP_ACCESS_TOKEN.startsWith('TEST-')) fail('MP_ACCESS_TOKEN debe ser de producción, no TEST-.');
    return { amountARS: amount, checkoutMode: 'production', siteUrl, backend: 'mysql' };
}

async function providerGet(fetchImpl, provider, url, headers) {
    let response;
    try {
        response = await fetchImpl(url, { method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(15_000) });
    } catch { fail(`No se pudo consultar ${provider}; revisá la conexión y volvé a ejecutar el diagnóstico.`, { provider }); }
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
        const details = { provider, status: response.status };
        let message = `${provider} respondió HTTP ${response.status}.`;
        if (response.status === 429) {
            const header = response.headers.get('retry-after');
            const seconds = Number(header) || Number(payload?.retryAfter) || (Date.parse(header) - Date.now()) / 1000;
            details.retryAfter = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60;
            message += ` Esperá ${details.retryAfter} segundos antes de repetir; no se hicieron reintentos.`;
        } else if ([401, 403].includes(response.status)) message += ' Revisá credenciales y permisos de esta integración.';
        fail(message, details);
    }
    return payload;
}

export function inspectPaymentMethods(methods, amountARS) {
    if (!Array.isArray(methods)) fail('Mercado Pago no devolvió una lista de medios de pago válida.');
    const numberOrNull = value => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
    const summary = methods.filter(method => method && (!method.status || method.status === 'active') &&
        !['ticket', 'atm'].includes(method.payment_type_id) && (!method.currency_id || method.currency_id === 'ARS') &&
        /^[a-zA-Z0-9_-]+$/.test(method.id) && /^[a-zA-Z0-9_-]+$/.test(method.payment_type_id))
        .map(method => {
            const minimumARS = numberOrNull(method.min_allowed_amount);
            const maximumARS = numberOrNull(method.max_allowed_amount);
            return { id: method.id, type: method.payment_type_id, minimumARS, maximumARS,
                acceptsAmount: minimumARS !== null && minimumARS >= 0 && amountARS >= minimumARS &&
                    (maximumARS === null || amountARS <= maximumARS) };
        }).sort((a, b) => (a.minimumARS ?? Infinity) - (b.minimumARS ?? Infinity) || a.id.localeCompare(b.id));
    if (!summary.some(method => method.acceptsAmount)) {
        const minimum = summary.find(method => method.minimumARS !== null)?.minimumARS;
        fail(`Mercado Pago no informó un medio activo compatible con $${amountARS} ARS.` +
            (minimum !== undefined ? ` Mínimo informado: $${minimum} ARS.` : ' No se pudo verificar el importe mínimo.'));
    }
    return summary;
}

// This diagnostic never creates preferences, holds, bookings or payments.
export async function checkBookingDeposits({ env = process.env, db, fetchImpl = globalThis.fetch } = {}) {
    const configuration = validateBookingDepositEnvironment(env);
    if (!db) fail('Falta el almacén SQL para verificar su estado.');
    // A missing document is fine: the SQL store checks schema/authority on read.
    // Do not inspect or print any existing document data.
    await db.collection('booking-deposits').doc('readiness-check').get();
    const apiKeyInfo = await providerGet(fetchImpl, 'Bookeo', 'https://api.bookeo.com/v2/settings/apikeyinfo', {
        'X-Bookeo-apiKey': env.BOOKEO_API_KEY, 'X-Bookeo-secretKey': env.BOOKEO_SECRET_KEY,
    });
    const permissions = Array.isArray(apiKeyInfo?.permissions) ? apiKeyInfo.permissions : [];
    const bookeo = {
        bookingWrite: permissions.some(permission => /^bookings_rwd?_(own|all)$/.test(permission)),
        availabilityRead: permissions.includes('availability_r'),
        paymentWrite: permissions.some(permission => ['payments_rw_own', 'payments_rw_all'].includes(permission)),
    };
    if (!bookeo.bookingWrite || !bookeo.availabilityRead || !bookeo.paymentWrite) {
        fail('Bookeo necesita permisos de escritura de reservas, availability_r y payments_rw_own o payments_rw_all.');
    }
    const methods = await providerGet(fetchImpl, 'Mercado Pago', 'https://api.mercadopago.com/v1/payment_methods', {
        Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`,
    });
    return { ok: true, readOnly: true, ...configuration, sqlReady: true, bookeo,
        mercadoPago: { tokenAccepted: true, methods: inspectPaymentMethods(methods, configuration.amountARS) },
        note: 'Este diagnóstico no cobra ni confirma reservas; todavía falta verificar un pago real aprobado.' };
}

export function bookingDepositCheckError(error, env = process.env) {
    let message = [error?.code, error?.message || error?.name || 'Error desconocido'].filter(Boolean).join(': ');
    const secrets = Object.entries(env).filter(([key, value]) => value && /(password|secret|token|api.?key|private.?key|credential|service.?account)/i.test(key))
        .map(([, value]) => String(value)).sort((a, b) => b.length - a.length);
    for (const secret of secrets) message = message.split(secret).join('[REDACTED]');
    return message.replace(/[\r\n\t]+/g, ' ').slice(0, 400);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
    let db;
    try {
        if (process.argv.length !== 2) fail('Usar: node scripts/check-booking-deposits.mjs (sin argumentos).');
        process.env.NODE_ENV = 'production';
        nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
        validateBookingDepositEnvironment(process.env);
        const { getAdminDb } = await import('../app/lib/firebaseAdmin.js');
        db = getAdminDb();
        console.log(JSON.stringify(await checkBookingDeposits({ db }), null, 2));
    } catch (error) {
        console.error('Diagnóstico de señas:', bookingDepositCheckError(error));
        process.exitCode = 1;
    } finally {
        try { await db?.terminate?.(); }
        catch (error) { console.error('Cierre del diagnóstico:', bookingDepositCheckError(error)); process.exitCode = 1; }
    }
}

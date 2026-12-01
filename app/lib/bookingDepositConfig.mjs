import { BOOKING_DEPOSIT_AMOUNT } from './bookingDepositPolicy.mjs';

export function areBookingDepositsEnabled(environment = process.env) {
    return environment.BOOKING_DEPOSITS_ENABLED === 'true';
}

export function isValidBookingDepositAmount(amount) {
    return Number.isSafeInteger(amount) && amount >= 1;
}

export function getBookingDepositAmount(environment = process.env) {
    const configured = environment.BOOKING_DEPOSIT_AMOUNT_ARS;
    if (configured === undefined || configured === '') return BOOKING_DEPOSIT_AMOUNT;
    const amount = Number(configured);
    if (!isValidBookingDepositAmount(amount)) {
        throw Object.assign(Error('BOOKING_DEPOSIT_AMOUNT_ARS debe ser un entero positivo de pesos ARS dentro del rango seguro.'), { status: 503 });
    }
    return amount;
}

export function getBookingDepositCheckoutMode(environment = process.env) {
    const mode = environment.BOOKING_DEPOSIT_CHECKOUT_MODE || environment.MP_CHECKOUT_MODE || 'production';
    if (!['production', 'test'].includes(mode)) throw Object.assign(Error('Modo de pago de reservas inválido.'), { status: 503 });
    return mode;
}

export function getBookingDepositSiteUrl(req, environment = process.env) {
    // A Vercel trial must return and notify this deployment, even if the global
    // website URL still points to the existing production hosting.
    const value = environment.BOOKING_DEPOSIT_SITE_URL || (environment.VERCEL === '1'
        ? new URL(req.url).origin : environment.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin);
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
        throw Object.assign(Error('URL de reservas inválida.'), { status: 503 });
    }
    return url.origin;
}

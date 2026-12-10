export const BOOKING_DEPOSIT_AMOUNT = 30_000;
export const BOOKING_HOLD_SECONDS = 600;

export function formatBookingDepositAmount(amount) {
    return `$${new Intl.NumberFormat('es-AR').format(amount)} ARS`;
}

// Use the business timezone, independently of the browser/server timezone.
export function requiresBookingDeposit(startTime) {
    const date = new Date(startTime);
    if (!startTime || Number.isNaN(date.getTime())) return false;
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Argentina/Buenos_Aires', weekday: 'short',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map(({ type, value }) => [type, value]));
    return ['Fri', 'Sat'].includes(parts.weekday) || (
        parts.weekday === 'Sun' && parts.hour === '01' && ['00', '15'].includes(parts.minute)
    );
}

// Payment fields, prices, credits and external references can only be set by the server.
export function publicBookingPayload(input) {
    const payload = {
        productId: input.productId,
        customer: input.customer,
        participants: input.participants,
    };
    if (input.eventId) payload.eventId = input.eventId;
    else payload.startTime = input.startTime;
    if (input.options) payload.options = input.options;
    if (input.promotionCodeInput) payload.promotionCodeInput = input.promotionCodeInput;
    return payload;
}

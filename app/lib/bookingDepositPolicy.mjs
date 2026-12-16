export const BOOKING_DEPOSIT_AMOUNT = 20_000;
export const BOOKING_HOLD_SECONDS = 600;

export function formatBookingDepositAmount(amount) {
    return `$${new Intl.NumberFormat('es-AR').format(amount)} ARS`;
}

// Every valid Bookeo slot requires a deposit, regardless of weekday or timezone.
export function requiresBookingDeposit(startTime) {
    const date = new Date(startTime);
    return Boolean(startTime) && !Number.isNaN(date.getTime());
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

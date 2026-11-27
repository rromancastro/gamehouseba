export function getBookeoErrorMessage(payload) {
    const details = payload?.details;
    if (Number(payload?.status) === 429) {
        return payload?.rateLimitSource === 'application'
            ? 'Alcanzaste el límite de intentos. Esperá antes de volver a intentar.'
            : 'Bookeo pidió una pausa temporal. Esperá antes de volver a intentar.';
    }
    if (typeof details === 'string') return details;
    if (details?.message) return details.message;
    if (details?.error) return details.error;
    if (Array.isArray(details?.validationErrors)) {
        return details.validationErrors.map((error) => error.message || error.code).filter(Boolean).join(' ');
    }
    return payload?.message || payload?.error || 'No se pudo crear la reserva en Bookeo.';
}

export function createBookeoRequestError(response, payload) {
    const status = response.status;
    const error = new Error(getBookeoErrorMessage({ ...payload, status }));
    error.status = status;
    error.retryAfter = Math.max(Number(response.headers.get('retry-after')) || Number(payload?.retryAfter) || 60, 1);
    return error;
}

export function shouldRefreshBookingAvailability(error) {
    return [400, 409, 422].includes(error?.status);
}

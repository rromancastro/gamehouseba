const REFERENCE = /^booking-deposit-[a-f0-9-]{36}$/;

export function bookingDepositCookieName(reference) {
    return typeof reference === 'string' && REFERENCE.test(reference) ? `gh_deposit_${reference.slice(16)}` : null;
}

// The proxy handles legacy and new MP returns before any HTML or GTM is served.
// Use one HttpOnly cookie per reservation so separate tabs cannot overwrite access.
export function getBookingDepositReturn(url) {
    if (!/^\/(?:(?:es|en)\/)?reservar\/pago\/?$/.test(url.pathname) || !url.searchParams.has('token')) return null;
    const reference = url.searchParams.get('reference');
    const token = url.searchParams.get('token');
    const name = bookingDepositCookieName(reference);
    const destination = new URL(url);
    destination.search = '';
    if (name) destination.searchParams.set('reference', reference);
    return {
        destination,
        cookie: name && /^[a-f0-9]{64}$/.test(token || '') ? {
            name, value: token, httpOnly: true, secure: url.protocol === 'https:',
            sameSite: 'lax', path: '/api/booking-deposit', maxAge: 7 * 86400,
        } : null,
    };
}

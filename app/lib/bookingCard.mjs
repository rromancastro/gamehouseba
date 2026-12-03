export const isBookingSlotAvailable = slot => slot.numSeatsAvailable === undefined || slot.numSeatsAvailable > 0;

export const getBookingCardSlotKey = slot => slot?.eventId || slot?.slotId || `${slot?.productId}-${slot?.startTime}`;

export function formatBookingCardDay(date, locale = 'es') {
    const language = locale === 'en' ? 'en-US' : 'es-AR';
    const weekday = new Intl.DateTimeFormat(language, { weekday: 'short' }).format(date).replace(/\./g, '');
    return `${weekday.charAt(0).toUpperCase() + weekday.slice(1)} ${new Intl.DateTimeFormat(language, { day: 'numeric' }).format(date)}`;
}

export function getNextBookingCardDate(date) {
    const next = new Date(date);
    next.setDate(next.getDate() + 1);
    return next;
}

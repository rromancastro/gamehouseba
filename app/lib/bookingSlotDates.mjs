const TIME_ZONE = 'America/Argentina/Buenos_Aires';
const slotDateFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function slotParts(time) {
    if (!time) return null;
    const date = new Date(time);
    if (!Number.isFinite(date.getTime())) return null;
    return Object.fromEntries(slotDateFormatter.formatToParts(date).map(({ type, value }) => [type, value]));
}

function isOvernight(parts) {
    return Boolean(parts && ['Sat', 'Sun', 'Mon'].includes(parts.weekday) && parts.hour === '01' && ['00', '15'].includes(parts.minute));
}

export function isBookingOvernightSlot(time) {
    return isOvernight(slotParts(time));
}

// Calendar grouping only: keep the original timestamp for booking, payment and Google Calendar.
export function getBookingSlotDisplayDate(time) {
    const parts = slotParts(time);
    if (!parts) return new Date(NaN);
    const date = new Date(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
    if (isOvernight(parts)) date.setDate(date.getDate() - 1);
    return date;
}

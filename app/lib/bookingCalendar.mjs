export function buildBookingCalendarUrl({ roomName, siteAddress, startTime, endTime, durationMinutes = 60, details = '' }) {
    if (!startTime) return null;
    const start = new Date(startTime);
    if (!Number.isFinite(start.getTime())) return null;
    const candidateEnd = endTime ? new Date(endTime) : null;
    const duration = Number.isFinite(durationMinutes) && durationMinutes > 0 ? durationMinutes : 60;
    const end = candidateEnd && candidateEnd > start ? candidateEnd : new Date(start.getTime() + duration * 60_000);
    const stamp = date => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const query = new URLSearchParams({ action: 'TEMPLATE', text: `Game House BA · ${roomName}`,
        dates: `${stamp(start)}/${stamp(end)}`, ctz: 'America/Argentina/Buenos_Aires', location: siteAddress || '', details });
    return `https://calendar.google.com/calendar/render?${query}`;
}

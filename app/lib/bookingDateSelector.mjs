export function bookingDateKey(value) {
    const date = new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getBookingDayOptions(today, maxDate) {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const end = new Date(maxDate.getFullYear(), maxDate.getMonth(), maxDate.getDate());
    const visibleEnd = new Date(end);
    visibleEnd.setDate(visibleEnd.getDate() + 2);
    const date = new Date(start);
    date.setDate(date.getDate() - 2);
    const days = [];
    while (date <= visibleEnd) {
        days.push({ date: new Date(date), key: bookingDateKey(date), past: date < start,
            beyond: date > end, today: date.getTime() === start.getTime(), saturday: date.getDay() === 6 });
        date.setDate(date.getDate() + 1);
    }
    return days;
}

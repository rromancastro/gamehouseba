// Canonical comparison key; this is not the phone number used to send messages.
export const bookingPhoneKey = (value) => {
    let phone = String(value || "").replace(/\D/g, "").replace(/^00/, "");
    const country = String(process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || "54").replace(/\D/g, "");
    if (country === "54") {
        if (!phone.startsWith("54")) phone = `54${phone.replace(/^0/, "").replace(/^(\d{2,4})15/, "$1")}`;
        phone = phone.replace(/^549/, "54");
    }
    return phone;
};

export const selectUpcomingWhatsAppBooking = (bookings, phone, receivedAt) => {
    const key = bookingPhoneKey(phone);
    const candidates = bookings.filter((booking) => (
        key && bookingPhoneKey(booking.customerPhone || booking.phone) === key &&
        !booking.canceled && !booking.cancelled &&
        !/cancel/i.test(String(booking.status || "")) &&
        new Date(booking.startTime).getTime() >= receivedAt
    )).sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
    // Do not guess when two reservations have the same start time.
    if (candidates.length > 1 && new Date(candidates[0].startTime).getTime() === new Date(candidates[1].startTime).getTime()) return null;
    return candidates[0] || null;
};

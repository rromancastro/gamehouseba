import {
    cancelUnansweredBookings,
    claimConfirmation,
    fetchTestBookings,
    getBookingNumber,
    recordConfirmationError,
    sendConfirmationTemplate,
} from "@/app/lib/whatsappBookingConfirmation";
import { cleanupOldReservasAdminStatuses } from "@/app/lib/reservasAdminStatusCleanup";

const isAuthorized = (req) => {
    const secret = process.env.CRON_SECRET;
    return Boolean(secret) && req.headers.get("authorization") === `Bearer ${secret}`;
};

export async function GET(req) {
    if (!isAuthorized(req)) return Response.json({ error: "No autorizado." }, { status: 401 });

    try {
        const reservasAdminStatusCleanup = await cleanupOldReservasAdminStatuses().catch((error) => ({
            deleted: 0,
            error: error?.message || String(error),
        }));
        const autoCancellations = await cancelUnansweredBookings();
        const bookings = await fetchTestBookings();
        const results = [];

        for (const booking of bookings) {
            const bookingNumber = getBookingNumber(booking);
            if (!bookingNumber || !await claimConfirmation(booking)) continue;

            try {
                results.push({ ...(await sendConfirmationTemplate(booking)), sent: true });
            } catch (error) {
                await recordConfirmationError(bookingNumber, error);
                results.push({ bookingNumber, sent: false, error: error.message });
            }
        }

        return Response.json({
            testMode: true,
            matched: bookings.length,
            processed: results.length,
            results,
            autoCancellations,
            reservasAdminStatusCleanup,
        });
    } catch (error) {
        return Response.json({ error: error.message }, { status: 500 });
    }
}

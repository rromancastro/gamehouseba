import {
    claimConfirmation,
    fetchUpcomingTargetRoomBookings,
    getBookingNumber,
    isWhatsAppAutomationEnabled,
    recordConfirmationError,
    sendConfirmationTemplate,
} from "@/app/lib/whatsappBookingConfirmation";
import { cleanupExpiredBookeoCache } from "@/app/lib/bookeoCache";
import { cleanupOldReservasAdminStatuses } from "@/app/lib/reservasAdminStatusCleanup";

const isAuthorized = (req) => {
    const secret = process.env.CRON_SECRET;
    return Boolean(secret) && req.headers.get("authorization") === `Bearer ${secret}`;
};

export async function GET(req) {
    if (!isAuthorized(req)) return Response.json({ error: "No autorizado." }, { status: 401 });
    if (!isWhatsAppAutomationEnabled()) {
        return Response.json({
            enabled: false,
            processed: 0,
            message: "La automatizacion de WhatsApp esta desactivada.",
        });
    }

    try {
        const reservasAdminStatusCleanup = await cleanupOldReservasAdminStatuses().catch((error) => ({
            deleted: 0,
            error: error?.message || String(error),
        }));
        const bookeoCacheCleanup = await cleanupExpiredBookeoCache().catch((error) => ({
            deleted: 0,
            error: error?.message || String(error),
        }));
        const bookings = await fetchUpcomingTargetRoomBookings();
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
            enabled: true,
            testMode: false,
            room: "EL GUARDIAN DE LA NOCHE",
            windowHours: 24,
            automaticCancellation: false,
            matched: bookings.length,
            processed: results.length,
            results,
            reservasAdminStatusCleanup,
            bookeoCacheCleanup,
        });
    } catch (error) {
        return Response.json({ error: error.message }, { status: 500 });
    }
}

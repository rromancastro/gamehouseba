import { getAdminAuth } from "@/app/lib/firebaseAdmin";
import { resendBookingConfirmation, updateBookingPhone } from "@/app/lib/whatsappBookingConfirmation";

export const runtime = "nodejs";

async function handle(req, resend) {
    try {
        const token = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
        const user = await getAdminAuth().verifyIdToken(token);
        const email = String(user.email || "").trim().toLowerCase();
        if (email !== "flucero.gamehouse@gmail.com" && !["@admin", "@staff", "@dev"].some((role) => email.includes(role))) {
            return Response.json({ error: "No autorizado." }, { status: 403 });
        }
    } catch {
        return Response.json({ error: "No autorizado." }, { status: 401 });
    }

    let body;
    try {
        body = await req.json();
    } catch {
        return Response.json({ error: "Solicitud inválida." }, { status: 400 });
    }
    const bookingNumber = String(body?.bookingNumber || "").trim();
    if (!bookingNumber || bookingNumber.length > 120 || bookingNumber.includes("/")) {
        return Response.json({ error: "Reserva inválida." }, { status: 400 });
    }
    try {
        return Response.json(resend
            ? await resendBookingConfirmation(bookingNumber)
            : await updateBookingPhone(bookingNumber, body.phone));
    } catch (error) {
        return Response.json({ error: error.message || "No se pudo completar la operación." }, { status: error.status || 500 });
    }
}

export const PATCH = (req) => handle(req, false);
export const POST = (req) => handle(req, true);

import { getAdminAuth } from "@/app/lib/firebaseAdmin";
import { sendBookingPhoto } from "@/app/lib/whatsappBookingConfirmation";

export const runtime = "nodejs";

export async function POST(req) {
    try {
        const token = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
        const user = await getAdminAuth().verifyIdToken(token);
        const email = String(user.email || "").toLowerCase();
        if (email !== "flucero.gamehouse@gmail.com" && !["@admin", "@staff", "@dev"].some((role) => email.includes(role))) {
            return Response.json({ error: "No autorizado." }, { status: 403 });
        }
    } catch {
        return Response.json({ error: "No autorizado." }, { status: 401 });
    }

    try {
        // Bound the actual body as well as Content-Length (which can be absent).
        const maxBodySize = 5 * 1024 * 1024 + 64 * 1024;
        if (Number(req.headers.get("content-length")) > maxBodySize) {
            return Response.json({ error: "La foto debe pesar hasta 5 MB." }, { status: 413 });
        }
        const reader = req.body?.getReader();
        if (!reader) return Response.json({ error: "Falta la foto." }, { status: 400 });
        const chunks = [];
        let size = 0;
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > maxBodySize) {
                await reader.cancel();
                return Response.json({ error: "La foto debe pesar hasta 5 MB." }, { status: 413 });
            }
            chunks.push(value);
        }
        const form = await new Response(Buffer.concat(chunks), {
            headers: { "Content-Type": req.headers.get("content-type") || "" },
        }).formData();
        const bookingNumber = String(form.get("bookingNumber") || "").trim();
        if (!bookingNumber || bookingNumber.length > 120 || bookingNumber.includes("/")) {
            return Response.json({ error: "Reserva inválida." }, { status: 400 });
        }
        return Response.json(await sendBookingPhoto(bookingNumber, form.get("photo")));
    } catch (error) {
        return Response.json({ error: error.message || "No se pudo enviar la foto." }, { status: error.status || 500 });
    }
}

import { getAdminAuth, getAdminDb } from "@/app/lib/firebaseAdmin";

const authenticatePanelUser = async (req) => {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return false;

    try {
        const decodedToken = await getAdminAuth().verifyIdToken(token);
        const email = String(decodedToken.email || "").trim().toLowerCase();
        return email.includes("@admin") || email.includes("@staff") || email.includes("@dev");
    } catch {
        return false;
    }
};

export async function GET(req) {
    if (!await authenticatePanelUser(req)) {
        return Response.json({ error: "No autorizado." }, { status: 401 });
    }

    try {
        const url = new URL(req.url);
        const startTime = url.searchParams.get("startTime") || "";
        const endTime = url.searchParams.get("endTime") || "";
        if (!startTime || !endTime || Number.isNaN(Date.parse(startTime)) || Number.isNaN(Date.parse(endTime))) {
            return Response.json({ error: "Rango de fechas invalido." }, { status: 400 });
        }

        const snapshot = await getAdminDb().collection("whatsapp-booking-confirmations")
            .where("startTime", ">=", startTime)
            .where("startTime", "<", endTime)
            .get();
        const items = snapshot.docs.map((document) => {
            const data = document.data();
            return {
                bookingNumber: data.bookingNumber || "",
                status: data.status || "",
                sentAt: data.sentAt || null,
                lastError: data.lastError || "",
                lastErrorAt: data.lastErrorAt || null,
                autoCancellationError: data.autoCancellationError || "",
                deliveryStatus: data.deliveryStatus || "",
                deliveryErrors: Array.isArray(data.deliveryErrors) ? data.deliveryErrors.slice(0, 1) : [],
            };
        });

        return Response.json({ items });
    } catch (error) {
        console.error("Error loading WhatsApp confirmation statuses", error);
        return Response.json({ error: "No se pudieron cargar los estados de WhatsApp." }, { status: 500 });
    }
}

import { getAdminAuth, getAdminDb } from "@/app/lib/firebaseAdmin";
import { sharedSnapshot } from '@/app/lib/sharedSnapshot.mjs';

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const authenticatePanelUser = async (req) => {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return false;

    try {
        const decodedToken = await getAdminAuth().verifyIdToken(token);
        const email = String(decodedToken.email || "").trim().toLowerCase();
        return email === "flucero.gamehouse@gmail.com" || email.includes("@admin") || email.includes("@staff") || email.includes("@dev");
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

        const query = getAdminDb().collection(url.searchParams.get("kind") === "photos"
            ? "whatsapp-booking-photos" : "whatsapp-booking-confirmations")
            .where("startTime", ">=", startTime)
            .where("startTime", "<", endTime);
        const getItems = (snapshot) => snapshot.docs.map((document) => {
            const data = document.data();
            return {
                bookingNumber: data.bookingNumber || "",
                correctedPhone: data.correctedPhone || "",
                status: data.status || "",
                sentAt: data.sentAt || null,
                lastError: data.lastError || "",
                lastErrorAt: data.lastErrorAt || null,
                autoCancellationError: data.autoCancellationError || "",
                deliveryStatus: data.deliveryStatus || "",
                deliveryErrors: Array.isArray(data.deliveryErrors) ? data.deliveryErrors.slice(0, 1) : [],
            };
        });

        if (url.searchParams.get("stream") !== "true") {
            return Response.json({ items: getItems(await query.get()) });
        }

        const encoder = new TextEncoder();
        let unsubscribe;
        let heartbeat;
        let lifetime;
        let closed = false;
        let close;
        const stream = new ReadableStream({
            start(controller) {
                close = () => {
                    if (closed) return;
                    closed = true;
                    clearInterval(heartbeat);
                    clearTimeout(lifetime);
                    unsubscribe?.();
                    req.signal.removeEventListener("abort", close);
                    controller.close();
                };
                req.signal.addEventListener("abort", close, { once: true });
                if (req.signal.aborted) {
                    close();
                    return;
                }
                unsubscribe = sharedSnapshot(query, JSON.stringify(['whatsapp-confirmations', url.searchParams.get('kind'), startTime, endTime]), (snapshot) => {
                    if (!closed) controller.enqueue(encoder.encode(
                        `data: ${JSON.stringify({ items: getItems(snapshot) })}\n\n`,
                    ));
                }, (error) => {
                    console.error("Error streaming WhatsApp confirmation statuses", error);
                    close();
                });
                // Keeps proxies from closing an idle connection; no Firestore reads.
                heartbeat = setInterval(() => {
                    if (!closed) controller.enqueue(encoder.encode(": keep-alive\n\n"));
                }, 25_000);
                lifetime = setTimeout(close, 55000);
            },
            cancel() {
                closed = true;
                clearInterval(heartbeat);
                clearTimeout(lifetime);
                unsubscribe?.();
                req.signal.removeEventListener("abort", close);
            },
        });
        return new Response(stream, {
            headers: {
                "Content-Type": "text/event-stream; charset=utf-8",
                "Cache-Control": "no-cache, no-transform",
                Connection: "keep-alive",
                "X-Accel-Buffering": "no",
            },
        });
    } catch (error) {
        console.error("Error loading WhatsApp confirmation statuses", error);
        return Response.json({ error: "No se pudieron cargar los estados de WhatsApp." }, { status: 500 });
    }
}

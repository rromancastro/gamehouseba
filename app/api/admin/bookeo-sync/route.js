import { getAdminAuth } from "@/app/lib/firebaseAdmin";
import { listenBookeoCacheRevision } from "@/app/lib/bookeoCache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const authenticate = async (req) => {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return false;

    try {
        await getAdminAuth().verifyIdToken(token);
        return true;
    } catch {
        return false;
    }
};

export async function GET(req) {
    if (!await authenticate(req)) {
        return Response.json({ error: "No autorizado." }, { status: 401 });
    }

    const encoder = new TextEncoder();
    let unsubscribe = null;
    let heartbeat = null;
    let closed = false;

    const stream = new ReadableStream({
        start(controller) {
            const close = () => {
                if (closed) return;
                closed = true;
                if (heartbeat) clearInterval(heartbeat);
                if (unsubscribe) unsubscribe();
                try {
                    controller.close();
                } catch {
                    // El navegador puede haber cerrado el stream primero.
                }
            };
            const send = (payload) => {
                if (closed) return;
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
            };

            unsubscribe = listenBookeoCacheRevision(
                (revision) => send({ revision }),
                (error) => {
                    console.error("Se interrumpio la escucha de sincronizacion de Bookeo.", error);
                    close();
                },
            );
            // Mantiene viva la conexion ante proxies; no realiza lecturas de Firestore.
            heartbeat = setInterval(() => {
                if (!closed) controller.enqueue(encoder.encode(": keep-alive\n\n"));
            }, 25_000);
            req.signal.addEventListener("abort", close, { once: true });
        },
        cancel() {
            closed = true;
            if (heartbeat) clearInterval(heartbeat);
            if (unsubscribe) unsubscribe();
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
}

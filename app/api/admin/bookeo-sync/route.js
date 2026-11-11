import { listenBookeoCacheRevision } from "@/app/lib/bookeoCache";
import { authenticateBookeoAdmin } from "@/app/lib/bookeoRouteSecurity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req) {
    if (!await authenticateBookeoAdmin(req)) {
        return Response.json({ error: "No autorizado." }, { status: 401 });
    }

    const encoder = new TextEncoder();
    let unsubscribe = null;
    let heartbeat = null;
    let lifetime = null;
    let close;
    let closed = false;

    const stream = new ReadableStream({
        start(controller) {
            close = () => {
                if (closed) return;
                closed = true;
                if (heartbeat) clearInterval(heartbeat);
                clearTimeout(lifetime);
                req.signal.removeEventListener('abort', close);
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
            lifetime = setTimeout(close, 55000);
            if (req.signal.aborted) close();
        },
        cancel() {
            closed = true;
            if (heartbeat) clearInterval(heartbeat);
            clearTimeout(lifetime);
            req.signal.removeEventListener('abort', close);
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

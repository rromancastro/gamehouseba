import { getAdminAuth, getAdminDb } from "@/app/lib/firebaseAdmin";
import { commitBookingMutations } from '@/app/lib/bookingChangeJournal.mjs';
import { sharedSnapshot } from '@/app/lib/sharedSnapshot.mjs';

const COLLECTION = "whatsapp-automated-replies";
const PAGE_SIZE = 30;

const authenticatePanelUser = async (req) => {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return null;

    const decodedToken = await getAdminAuth().verifyIdToken(token);
    const email = String(decodedToken.email || "").trim().toLowerCase();
    return email === "flucero.gamehouse@gmail.com" || email.includes("@admin") || email.includes("@staff") || email.includes("@dev")
        ? decodedToken
        : null;
};

const getAuthorizedAdmin = async (req) => {
    try {
        return await authenticatePanelUser(req);
    } catch {
        return null;
    }
};

const getCaseMessages = async ({ bookingNumber, phone }) => {
    const normalizedBookingNumber = String(bookingNumber || "").trim();
    const normalizedPhone = String(phone || "").replace(/\D/g, "");
    if (!normalizedBookingNumber && !normalizedPhone) return null;

    return getAdminDb().collection(COLLECTION)
        .where(normalizedBookingNumber ? "bookingNumber" : "phone", "==", normalizedBookingNumber || normalizedPhone)
        .get();
};

export async function GET(req) {
    const admin = await getAuthorizedAdmin(req);
    if (!admin) return Response.json({ error: "No autorizado." }, { status: 401 });

    try {
        const url = new URL(req.url);
        if (url.searchParams.get("stream") === "1") {
            const encoder = new TextEncoder();
            let unsubscribe;
            let heartbeat;
            let lifetime;
            let closed = false;
            const cleanup = () => {
                closed = true;
                unsubscribe?.();
                clearInterval(heartbeat);
                clearTimeout(lifetime);
                req.signal.removeEventListener("abort", abort);
            };
            let closeStream;
            const abort = () => { cleanup(); closeStream?.(); };
            const stream = new ReadableStream({
                start(controller) {
                    closeStream = () => { try { controller.close(); } catch {} };
                    const send = (data) => {
                        if (!closed) controller.enqueue(encoder.encode(`${JSON.stringify(data)}\n`));
                    };
                    let initial = true;
                    const query = getAdminDb().collection(COLLECTION)
                        .orderBy("receivedAt", "desc")
                        .limit(PAGE_SIZE + 1);
                    unsubscribe = sharedSnapshot(query, 'whatsapp-messages:latest:' + (PAGE_SIZE + 1), (snapshot) => {
                            const docs = snapshot.docs.slice(0, PAGE_SIZE);
                            const changes = initial ? docs : snapshot.docChanges()
                                .filter((change) => change.type !== "removed")
                                .map((change) => change.doc);
                            send({
                                items: changes.map((document) => ({ id: document.id, ...document.data() })),
                                ...(initial ? { nextCursor: snapshot.size > PAGE_SIZE ? docs.at(-1).id : "" } : {}),
                            });
                            initial = false;
                        }, () => {
                            send({ error: "Se interrumpió la actualización de mensajes. Reconectando…" });
                            abort();
                        });
                    heartbeat = setInterval(() => send({ heartbeat: true }), 25000);
                    lifetime = setTimeout(abort, 55000);
                    req.signal.addEventListener("abort", abort, { once: true });
                    if (req.signal.aborted) abort();
                },
                cancel() { cleanup(); },
            });
            return new Response(stream, { headers: {
                "Content-Type": "application/x-ndjson",
                "Cache-Control": "no-store, no-transform",
                "X-Accel-Buffering": "no",
            } });
        }
        const cursor = url.searchParams.get("cursor") || "";
        let query = getAdminDb().collection(COLLECTION)
            .orderBy("receivedAt", "desc")
            .limit(PAGE_SIZE + 1);

        if (cursor) {
            const cursorSnapshot = await getAdminDb().collection(COLLECTION).doc(cursor).get();
            if (cursorSnapshot.exists) query = query.startAfter(cursorSnapshot);
        }

        const snapshot = await query.get();
        const hasMore = snapshot.docs.length > PAGE_SIZE;
        const docs = snapshot.docs.slice(0, PAGE_SIZE);
        const items = docs.map((document) => ({ id: document.id, ...document.data() }));

        return Response.json({
            items,
            nextCursor: hasMore ? docs.at(-1)?.id || "" : "",
        });
    } catch (error) {
        console.error("Error loading WhatsApp messages", error);
        return Response.json({ error: "No se pudieron cargar los mensajes de WhatsApp." }, { status: 500 });
    }
}

export async function PATCH(req) {
    const admin = await getAuthorizedAdmin(req);
    if (!admin) return Response.json({ error: "No autorizado." }, { status: 401 });

    try {
        const body = await req.json();
        if (typeof body.reviewed !== "boolean") {
            return Response.json({ error: "Datos invalidos." }, { status: 400 });
        }
        const snapshot = await getCaseMessages(body);
        if (!snapshot || snapshot.empty) return Response.json({ error: "Caso no encontrado." }, { status: 404 });

        await commitBookingMutations(getAdminDb(), snapshot.docs.map(document => ({
            kind: 'set', ref: document.ref, data: {
                reviewed: body.reviewed,
                reviewedAt: body.reviewed ? Date.now() : null,
                reviewedBy: body.reviewed ? admin.email || admin.uid : null,
            }, options: { merge: true },
        })), 'whatsapp-admin-review');

        return Response.json({ updated: snapshot.size, reviewed: body.reviewed });
    } catch (error) {
        console.error("Error updating WhatsApp message", error);
        return Response.json({ error: "No se pudo actualizar el mensaje." }, { status: 500 });
    }
}

export async function DELETE(req) {
    const admin = await getAuthorizedAdmin(req);
    if (!admin) return Response.json({ error: "No autorizado." }, { status: 401 });

    try {
        const body = await req.json();
        const snapshot = await getCaseMessages(body);
        if (!snapshot || snapshot.empty) return Response.json({ error: "Caso no encontrado." }, { status: 404 });
        await commitBookingMutations(getAdminDb(), snapshot.docs.map(document => ({ kind: 'delete', ref: document.ref })), 'whatsapp-admin-delete');

        return Response.json({ deleted: snapshot.size });
    } catch (error) {
        console.error("Error deleting WhatsApp messages", error);
        return Response.json({ error: "No se pudo eliminar el caso." }, { status: 500 });
    }
}

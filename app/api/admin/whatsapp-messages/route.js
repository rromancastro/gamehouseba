import { getAdminAuth, getAdminDb } from "@/app/lib/firebaseAdmin";

const COLLECTION = "whatsapp-automated-replies";
const PAGE_SIZE = 30;

const authenticateAdmin = async (req) => {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return null;

    const decodedToken = await getAdminAuth().verifyIdToken(token);
    const email = String(decodedToken.email || "").trim().toLowerCase();
    return email.includes("@dev") ? decodedToken : null;
};

const getAuthorizedAdmin = async (req) => {
    try {
        return await authenticateAdmin(req);
    } catch {
        return null;
    }
};

export async function GET(req) {
    const admin = await getAuthorizedAdmin(req);
    if (!admin) return Response.json({ error: "No autorizado." }, { status: 401 });

    try {
        const url = new URL(req.url);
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
        const { id, reviewed } = await req.json();
        if (!/^[a-f0-9]{64}$/.test(String(id || "")) || typeof reviewed !== "boolean") {
            return Response.json({ error: "Datos invalidos." }, { status: 400 });
        }

        const ref = getAdminDb().collection(COLLECTION).doc(id);
        const snapshot = await ref.get();
        if (!snapshot.exists) return Response.json({ error: "Mensaje no encontrado." }, { status: 404 });

        await ref.set({
            reviewed,
            reviewedAt: reviewed ? Date.now() : null,
            reviewedBy: reviewed ? admin.email || admin.uid : null,
        }, { merge: true });

        return Response.json({ id, reviewed });
    } catch (error) {
        console.error("Error updating WhatsApp message", error);
        return Response.json({ error: "No se pudo actualizar el mensaje." }, { status: 500 });
    }
}

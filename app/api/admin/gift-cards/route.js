import { getAdminAuth, getAdminDb } from "@/app/lib/firebaseAdmin";

const normalizeEmail = (email = "") => email.toString().trim().toLowerCase();

const isAllowedAdminPanelEmail = (email = "") => {
    const normalizedEmail = normalizeEmail(email);

    return isAllowedGiftCardDelete(email) || normalizedEmail === "flucero.gamehouse@gmail.com" || normalizedEmail.includes("@admin") || normalizedEmail.includes("@staff");
};

// Preserve the exact policy previously enforced by the client Firestore rule.
const isAllowedGiftCardDelete = (email = '') => email === 'gamehouse@gmail.com' || /^.*@staff.*$/.test(email);

const serializeFirestoreValue = (value) => {
    if (value && typeof value.toDate === "function") {
        return value.toDate().toISOString();
    }

    if (Array.isArray(value)) return value.map(serializeFirestoreValue);

    if (value && typeof value === "object") {
        return Object.entries(value).reduce((acc, [key, nestedValue]) => {
            acc[key] = serializeFirestoreValue(nestedValue);
            return acc;
        }, {});
    }

    return value;
};

const getGiftCardSortValue = (giftCard) => {
    const value = giftCard?.["fecha-compra"] || giftCard?.createdAt || "";
    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? 0 : date.getTime();
};

const getGiftCardsSnapshot = async () => {
    const collectionRef = getAdminDb().collection("gift-cards");

    try {
        return await collectionRef.orderBy("fecha-compra", "desc").get();
    } catch (error) {
        console.error("Error loading ordered gift cards, retrying unordered", error);
        return collectionRef.get();
    }
};

export async function GET(req) {
    try {
        const authHeader = req.headers.get("authorization") || "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

        if (!token) {
            return Response.json({ error: "No autorizado." }, { status: 401 });
        }

        const decodedToken = await getAdminAuth().verifyIdToken(token, true);
        const email = decodedToken.email || "";

        if (!isAllowedAdminPanelEmail(email)) {
            return Response.json({ error: "No tenes permisos para ver las gift cards." }, { status: 403 });
        }

        const snapshot = await getGiftCardsSnapshot();
        const giftCards = snapshot.docs.map((doc) => ({
            id: doc.id,
            ...serializeFirestoreValue(doc.data()),
        })).sort((a, b) => getGiftCardSortValue(b) - getGiftCardSortValue(a));

        return Response.json({ items: giftCards });
    } catch (error) {
        console.error("Error loading admin gift cards", error?.code || 'READ_FAILED');
        const status = typeof error?.code === 'string' && error.code.startsWith("auth/") ? 401 : 503;
        return Response.json({ error: 'No se pudieron cargar las gift cards.' }, { status });
    }
}

export async function DELETE(req) {
    const header = req.headers.get('authorization') || '', token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token.trim()) return Response.json({ error: 'No autorizado.' }, { status: 401 });
    let identity;
    try { identity = await getAdminAuth().verifyIdToken(token, true); }
    catch { return Response.json({ error: 'Sesión inválida.' }, { status: 401 }); }
    if (!isAllowedGiftCardDelete(identity.email)) return Response.json({ error: 'No tenes permisos para eliminar esta gift card.' }, { status: 403 });
    let id;
    try { ({ id } = await req.json()); } catch {}
    if (typeof id !== 'string' || !id || id.includes('/') || id === '.' || id === '..' || new TextEncoder().encode(id).length > 1500) return Response.json({ error: 'Identificador inválido.' }, { status: 400 });
    try { await getAdminDb().collection('gift-cards').doc(id).delete(); return Response.json({ deleted: true }); }
    catch { return Response.json({ error: 'No se pudo eliminar la gift card.' }, { status: 503 }); }
}

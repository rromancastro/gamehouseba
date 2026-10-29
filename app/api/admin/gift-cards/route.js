import { getAdminAuth, getAdminDb } from "@/app/lib/firebaseAdmin";

const normalizeEmail = (email = "") => email.toString().trim().toLowerCase();

const isAllowedAdminPanelEmail = (email = "") => {
    const normalizedEmail = normalizeEmail(email);

    return normalizedEmail === "flucero.gamehouse@gmail.com" || normalizedEmail.includes("@admin") || normalizedEmail.includes("@staff");
};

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

        const decodedToken = await getAdminAuth().verifyIdToken(token);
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
        console.error("Error loading admin gift cards", error);
        const status = error?.code?.startsWith("auth/") ? 401 : 500;
        const details = error?.message ? ` Detalle: ${error.message}` : "";

        return Response.json({ error: `No se pudieron cargar las gift cards.${details}` }, { status });
    }
}

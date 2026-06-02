import { collection, getDocs, query, Timestamp, updateDoc, where } from "firebase/firestore";
import { db } from "@/app/lib/firebase";
import { sendRecipientGiftCardEmail } from "@/app/lib/giftCardEmails";

const isAuthorized = (req) => {
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret) return true;

    return req.headers.get("authorization") === `Bearer ${cronSecret}`;
};

export async function GET(req) {
    if (!isAuthorized(req)) {
        return Response.json(
            { error: "No autorizado." },
            { status: 401 }
        );
    }

    const giftCardsQuery = query(
        collection(db, "gift-cards"),
        where("email-destinatario-enviado", "==", false),
        where("fecha-entrega", "<=", Timestamp.now())
    );
    const snapshot = await getDocs(giftCardsQuery);
    const results = [];

    for (const document of snapshot.docs) {
        const giftCard = document.data();

        try {
            await sendRecipientGiftCardEmail(giftCard);
            await updateDoc(document.ref, {
                "email-destinatario-enviado": true,
                "email-destinatario-error": null,
            });
            results.push({ id: document.id, sent: true });
        } catch (error) {
            await updateDoc(document.ref, {
                "email-destinatario-error": error.message,
            });
            results.push({ id: document.id, sent: false, error: error.message });
        }
    }

    return Response.json({
        processed: results.length,
        results,
    });
}

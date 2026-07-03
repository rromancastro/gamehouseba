import { getAdminDb } from "@/app/lib/firebaseAdmin";
import { sendConfirmationEmails } from "@/app/lib/giftCardPayments";

const isAuthorized = (req) => {
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret) return false;

    return req.headers.get("authorization") === `Bearer ${cronSecret}`;
};

export async function GET(req) {
    if (!isAuthorized(req)) {
        return Response.json(
            { error: "No autorizado." },
            { status: 401 }
        );
    }

    const [recipientEmailsSnapshot, buyerEmailsSnapshot] = await Promise.all([
        getAdminDb()
            .collection("gift-cards")
            .where("email-destinatario-enviado", "==", false)
            .get(),
        getAdminDb()
            .collection("gift-cards")
            .where("email-comprador-enviado", "==", false)
            .get(),
    ]);
    const documentsById = new Map();

    recipientEmailsSnapshot.docs.forEach((document) => documentsById.set(document.id, document));
    buyerEmailsSnapshot.docs.forEach((document) => documentsById.set(document.id, document));

    const results = [];

    for (const document of documentsById.values()) {
        const giftCard = document.data();
        const pendingEmails = [];

        if (!giftCard["email-comprador-enviado"]) {
            pendingEmails.push("comprador");
        }

        if (!giftCard["email-destinatario-enviado"]) {
            pendingEmails.push("destinatario");
        }

        await sendConfirmationEmails(document.ref, giftCard, { onlyPending: true });

        pendingEmails.forEach((email) => {
            results.push({ id: document.id, email, processed: true });
        });
    }

    return Response.json({
        processed: results.length,
        results,
    });
}

import { collection, getDocs, query, updateDoc, where } from "firebase/firestore";
import { db } from "@/app/lib/firebase";
import { sendBuyerGiftCardEmail, sendRecipientGiftCardEmail } from "@/app/lib/giftCardEmails";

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

    const recipientEmailsQuery = query(
        collection(db, "gift-cards"),
        where("email-destinatario-enviado", "==", false)
    );
    const buyerEmailsQuery = query(
        collection(db, "gift-cards"),
        where("email-comprador-enviado", "==", false)
    );
    const [recipientEmailsSnapshot, buyerEmailsSnapshot] = await Promise.all([
        getDocs(recipientEmailsQuery),
        getDocs(buyerEmailsQuery),
    ]);
    const documentsById = new Map();

    recipientEmailsSnapshot.docs.forEach((document) => documentsById.set(document.id, document));
    buyerEmailsSnapshot.docs.forEach((document) => documentsById.set(document.id, document));

    const results = [];

    for (const document of documentsById.values()) {
        const giftCard = document.data();
        const emailTasks = [];

        if (!giftCard["email-comprador-enviado"]) {
            emailTasks.push({
                errorField: "email-comprador-error",
                label: "comprador",
                send: () => sendBuyerGiftCardEmail(giftCard),
                sentField: "email-comprador-enviado",
            });
        }

        if (!giftCard["email-destinatario-enviado"]) {
            emailTasks.push({
                errorField: "email-destinatario-error",
                label: "destinatario",
                send: () => sendRecipientGiftCardEmail(giftCard),
                sentField: "email-destinatario-enviado",
            });
        }

        const emailResults = await Promise.allSettled(emailTasks.map((task) => task.send()));
        const updates = {};

        emailResults.forEach((emailResult, index) => {
            const task = emailTasks[index];

            if (emailResult.status === "fulfilled") {
                updates[task.sentField] = true;
                updates[task.errorField] = null;
                results.push({ id: document.id, email: task.label, sent: true });
            } else {
                updates[task.errorField] = emailResult.reason?.message || "No se pudo enviar el email.";
                results.push({ id: document.id, email: task.label, sent: false, error: updates[task.errorField] });
            }
        });

        if (Object.keys(updates).length) {
            await updateDoc(document.ref, updates);
        }
    }

    return Response.json({
        processed: results.length,
        results,
    });
}

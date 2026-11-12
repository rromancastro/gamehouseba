import { handleExpenseWhatsAppMessage } from '@/app/lib/expenses/notifications.mjs';
import { createHmac, timingSafeEqual } from "node:crypto";
import {
    fetchBooking,
    findConfirmationByMessageId,
    isConfirmationExcluded,
    isWhatsAppAutomationEnabled,
    recordBookingAnswer,
    recordWhatsAppStatus,
    sendAutomatedReply,
} from "@/app/lib/whatsappBookingConfirmation";

const verifySignature = (rawBody, signature) => {
    const secret = process.env.WHATSAPP_APP_SECRET;
    if (!secret || !signature?.startsWith("sha256=")) return false;

    const received = Buffer.from(signature.slice(7), "hex");
    const expected = createHmac("sha256", secret).update(rawBody).digest();
    return received.length === expected.length && timingSafeEqual(received, expected);
};

const getAnswer = (message) => {
    const value = `${message?.button?.payload || ""} ${message?.button?.text || ""} ${message?.interactive?.button_reply?.id || ""} ${message?.interactive?.button_reply?.title || ""}`.toLowerCase();
    if (value.includes("confirm")) return "confirmado";
    if (value.includes("cancel")) return "cancelado";
    return "";
};

export async function GET(req) {
    const url = new URL(req.url);
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");

    if (mode === "subscribe" && token && token === process.env.WHATSAPP_VERIFY_TOKEN) {
        return new Response(challenge, { status: 200 });
    }
    return new Response("Forbidden", { status: 403 });
}

export async function POST(req) {
    const rawBody = await req.text();
    if (!verifySignature(rawBody, req.headers.get("x-hub-signature-256"))) {
        return Response.json({ error: "Firma invalida." }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const statuses = payload?.entry?.flatMap((entry) => entry?.changes || [])
        .flatMap((change) => change?.value?.statuses || []) || [];
    const messages = payload?.entry?.flatMap((entry) => entry?.changes || [])
        .flatMap((change) => change?.value?.messages || []) || [];

    await Promise.all(statuses.map(recordWhatsAppStatus));

    const bookingMessages = [];
    for (const message of messages) {
        if (!await handleExpenseWhatsAppMessage(message)) bookingMessages.push(message);
    }

    if (!isWhatsAppAutomationEnabled()) {
        return Response.json({ received: true, automationEnabled: false });
    }

    for (const message of bookingMessages) {
        const answer = getAnswer(message);
        const contextMessageId = message?.context?.id;
        if (!answer) {
            await sendAutomatedReply(message);
            continue;
        }
        if (!contextMessageId) continue;

        const confirmation = await findConfirmationByMessageId(contextMessageId);
        if (!confirmation || confirmation.data()?.status !== "sent") continue;

        const booking = await fetchBooking(confirmation.data().bookingNumber);
        if (!booking || isConfirmationExcluded(booking)) continue;

        await recordBookingAnswer(confirmation, booking, answer);
    }

    return Response.json({ received: true, automationEnabled: true });
}

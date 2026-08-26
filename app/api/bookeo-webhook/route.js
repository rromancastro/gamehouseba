import { createHmac, timingSafeEqual } from "node:crypto";
import { processBookeoWebhookMessage } from "@/app/lib/bookeoBookingSnapshots";

export const runtime = "nodejs";

const isValidSignature = (req, rawBody) => {
    const timestamp = req.headers.get("x-bookeo-timestamp") || "";
    const messageId = req.headers.get("x-bookeo-messageid") || "";
    const signature = req.headers.get("x-bookeo-signature") || "";
    const secret = process.env.BOOKEO_SECRET_KEY || "";
    const webhookUrl = process.env.BOOKEO_WEBHOOK_URL || req.url;
    const timestampNumber = Number(timestamp);

    if (!messageId || !signature || !secret || !Number.isFinite(timestampNumber)) return false;
    if (Math.abs(Date.now() - timestampNumber) > 120_000) return false;

    const expected = createHmac("sha256", secret)
        .update(`${timestamp}${messageId}${webhookUrl}${rawBody}`)
        .digest("hex");
    const expectedBuffer = Buffer.from(expected, "utf8");
    const signatureBuffer = Buffer.from(signature, "utf8");
    return expectedBuffer.length === signatureBuffer.length && timingSafeEqual(expectedBuffer, signatureBuffer);
};

export async function POST(req) {
    const rawBody = await req.text();
    if (!isValidSignature(req, rawBody)) {
        return Response.json({ error: "Firma de Bookeo invalida." }, { status: 401 });
    }

    const messageId = req.headers.get("x-bookeo-messageid");
    let message = null;
    try {
        message = rawBody ? JSON.parse(rawBody) : null;
    } catch {
        return Response.json({ error: "Contenido del webhook invalido." }, { status: 400 });
    }

    const processed = await processBookeoWebhookMessage(message, messageId);
    return Response.json({ received: true, duplicate: !processed });
}

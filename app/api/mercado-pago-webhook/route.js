import { confirmGiftCardPayment } from "@/app/lib/giftCardPayments";

const getWebhookPaymentId = async (req) => {
    const url = new URL(req.url);
    let body = {};

    try {
        body = await req.json();
    } catch {
        body = {};
    }

    const type = body.type || body.topic || url.searchParams.get("type") || url.searchParams.get("topic");
    const paymentId = body.data?.id || body.id || url.searchParams.get("data.id") || url.searchParams.get("id");

    return {
        paymentId,
        isPaymentNotification: !type || type === "payment",
    };
};

export async function POST(req) {
    try {
        const { paymentId, isPaymentNotification } = await getWebhookPaymentId(req);

        if (!isPaymentNotification) {
            return Response.json({ received: true, ignored: true });
        }

        if (!paymentId) {
            return Response.json(
                { error: "Falta paymentId." },
                { status: 400 }
            );
        }

        const result = await confirmGiftCardPayment(paymentId);

        return Response.json({
            received: true,
            ...result,
        });
    } catch (error) {
        console.error("ERROR MP WEBHOOK:", error);

        return Response.json(
            {
                error: error.message || "No se pudo procesar el webhook.",
                status: error.paymentStatus,
            },
            { status: error.status || 500 }
        );
    }
}

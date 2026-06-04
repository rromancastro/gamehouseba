import { confirmGiftCardPayment } from "@/app/lib/giftCardPayments";

export async function POST(req) {
    try {
        const { paymentId } = await req.json();

        if (!paymentId) {
            return Response.json(
                { error: "Falta paymentId." },
                { status: 400 }
            );
        }

        const result = await confirmGiftCardPayment(paymentId);

        return Response.json(result);
    } catch (error) {
        console.error("ERROR CONFIRM GIFT CARD:", error);

        return Response.json(
            {
                error: error.message || "No se pudo confirmar la gift card.",
                status: error.paymentStatus,
            },
            { status: error.status || 500 }
        );
    }
}

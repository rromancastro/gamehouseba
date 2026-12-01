import { confirmBookingDeposit } from '@/app/lib/bookingDeposits';

export const maxDuration = 60;

export async function POST(req) {
    try {
        const url = new URL(req.url);
        let body = {};
        try { body = await req.json(); } catch { /* Legacy notifications use query parameters. */ }
        const type = body.type || body.topic || url.searchParams.get('type') || url.searchParams.get('topic');
        if (type && type !== 'payment') return Response.json({ received: true, ignored: true });
        const paymentId = body.data?.id || body.id || url.searchParams.get('data.id') || url.searchParams.get('id');
        // Never trust the notification's status, amount or reference: fetch the payment from MP.
        const result = await confirmBookingDeposit(paymentId);
        if (result.status === 'processing') {
            const retryAfter = Number.isFinite(result.retryAfter) && result.retryAfter > 0 ? Math.ceil(result.retryAfter) : 5;
            return Response.json({ received: false }, { status: 503, headers: { 'Retry-After': String(retryAfter) } });
        }
        return Response.json({ received: true, status: result.status });
    } catch (error) {
        console.error('Error en webhook de señas', error.message);
        const retryAfter = Number.isFinite(error.retryAfter) && error.retryAfter > 0 ? Math.ceil(error.retryAfter) : null;
        return Response.json({ received: false }, { status: error.status || 500,
            ...(retryAfter ? { headers: { 'Retry-After': String(retryAfter) } } : {}),
        });
    }
}

import { getBookingDepositStatus } from '@/app/lib/bookingDeposits';
import { checkBookeoRateLimit, rateLimitResponse } from '@/app/lib/bookeoRouteSecurity';
import { bookingDepositCookieName } from '@/app/lib/bookingDepositReturn.mjs';

export const maxDuration = 60;

export async function POST(req) {
    const rate = checkBookeoRateLimit(req, 'booking-deposit-status', { limit: 90, windowMs: 5 * 60_000 });
    if (!rate.allowed) return rateLimitResponse(rate.retryAfter);
    try {
        let body;
        try { body = await req.json(); }
        catch { return Response.json({ error: 'Solicitud inválida.' }, { status: 400 }); }
        const cookieName = bookingDepositCookieName(body?.reference);
        const token = (cookieName && req.cookies?.get(cookieName)?.value) || body?.token;
        const result = await getBookingDepositStatus({ ...body, token });
        return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        const retryAfter = Number.isFinite(error.retryAfter) && error.retryAfter > 0 ? Math.ceil(error.retryAfter) : null;
        return Response.json({ error: error.message, ...(retryAfter ? { retryAfter } : {}) }, {
            status: error.status || 500,
            headers: { 'Cache-Control': 'no-store', ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}) },
        });
    }
}

import { randomUUID } from 'node:crypto';
import { getAdminDb } from '@/app/lib/firebaseAdmin';
import { requestBookeo } from '@/app/lib/bookeoClient';

export function isLocalBookingPaymentTest() {
    if (process.env.LOCAL_BOOKING_PAYMENT_TEST !== 'true') return false;
    if (process.env.LOCAL_SQL_MODE !== 'true' || process.env.NODE_ENV !== 'development' ||
        process.env.DOCUMENT_STORE_BACKEND !== 'mysql' || process.env.MYSQL_HOST !== '127.0.0.1' ||
        process.env.MYSQL_DATABASE !== 'gamehouse_local_sql' || process.env.MP_CHECKOUT_MODE !== 'test') {
        throw Object.assign(Error('El perfil de pagos de prueba requiere la base SQL local aislada.'), { status: 503 });
    }
    return true;
}

// This adapter is exclusive to deposit testing. All real Bookeo writes remain
// blocked by the local network guard, including writes from other application code.
export async function requestDepositBookeo(path, options = {}) {
    if (!isLocalBookingPaymentTest()) return requestBookeo(path, options);
    const method = options.method || 'GET';
    if (path === '/settings/apikeyinfo') return { permissions: ['payments_rw_own'] };
    if (path === '/availability/matchingslots' && method === 'POST') {
        const { productId, startTime, endTime } = options.body;
        return requestBookeo('/availability/slots', { query: { productId, startTime, endTime, itemsPerPage: 300 }, captureDashboard: false });
    }
    if (path === '/holds' && method === 'POST') {
        return { id: `local-hold-${randomUUID()}`, expiration: new Date(Date.now() + 600_000).toISOString() };
    }
    if (path.startsWith('/holds/local-hold-') && method === 'DELETE') return null;
    const db = getAdminDb();
    if (db.kind !== 'mysql') throw Error('LOCAL_PAYMENT_TEST_REQUIRES_MYSQL');
    if (path === '/bookings' && method === 'POST') {
        const body = options.body;
        if (!/^booking-deposit-[a-f0-9-]{36}$/.test(body.externalRef)) throw Error('INVALID_LOCAL_BOOKING_REFERENCE');
        const ref = db.collection('booking-deposits').doc(`local-${body.externalRef}`);
        return db.runTransaction(async (tx) => {
            const previous = await tx.get(ref);
            if (previous.exists) return previous.data().booking;
            const booking = {
                ...body, bookingNumber: `TEST-${body.externalRef.slice(-12)}`,
                productName: 'Reserva de prueba (Bookeo simulado)',
                price: { totalPaid: { amount: String((body.initialPayments || []).reduce((sum, item) => sum + Number(item.amount?.amount || 0), 0)), currency: 'ARS' } },
            };
            tx.set(ref, { recordType: 'local-test-booking', startTime: body.startTime, booking });
            return booking;
        });
    }
    if (path === '/bookings' && method === 'GET') {
        const records = await db.collection('booking-deposits')
            .where('startTime', '>=', options.query.startTime).where('startTime', '<=', options.query.endTime).get();
        return { info: { totalPages: 1 }, data: records.docs.map((item) => item.data())
            .filter((item) => item.recordType === 'local-test-booking').map((item) => item.booking) };
    }
    throw Error('LOCAL_BOOKEO_ACTION_DISABLED');
}

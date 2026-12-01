import nextEnv from '@next/env';
nextEnv.loadEnvConfig(process.cwd(), false, {info() {}, error() {}});
const productId = '3150EPU34C183399888E9';
const startTime = '2026-12-12T00:00:00-03:00';
const endTime = '2026-12-13T00:00:00-03:00';
async function get(path, extra = {}) {
    const url = new URL('https://api.bookeo.com/v2' + path);
    for (const [key, value] of Object.entries({productId, startTime, endTime, itemsPerPage: '100', ...extra})) url.searchParams.set(key, value);
    const response = await fetch(url, {headers: {'X-Bookeo-apiKey': process.env.BOOKEO_API_KEY, 'X-Bookeo-secretKey': process.env.BOOKEO_SECRET_KEY}, signal: AbortSignal.timeout(20000)});
    if (!response.ok) throw Error('Bookeo HTTP ' + response.status + '; Retry-After: ' + response.headers.get('retry-after'));
    const payload = await response.json();
    return {data: payload.data || [], info: payload.info};
}
try {
    if (!process.env.BOOKEO_API_KEY || !process.env.BOOKEO_SECRET_KEY) throw Error('Faltan credenciales Bookeo.');
    const slots = await get('/availability/slots');
    const bookings = await get('/bookings', {includeCanceled: 'true'});
    console.log(JSON.stringify({readOnly: true, source: 'Bookeo directo, sin cache de la web', slots: slots.data.filter(x => /T(11:30|12:45):/.test(x.startTime)).map(x => ({startTime:x.startTime, numSeatsAvailable:x.numSeatsAvailable, eventId:x.eventId})), bookings: bookings.data.map(x => ({bookingNumber:x.bookingNumber, startTime:x.startTime, status:x.status, canceled:x.canceled, cancelled:x.cancelled})), pagination: {slots:slots.info, bookings:bookings.info}}, null, 2));
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}

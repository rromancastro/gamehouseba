import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getBookingConfirmationDetails, formatBookingConfirmationPrice } from '../app/lib/bookingConfirmationDetails.mjs';

const rooms = [
    { key: 'operacionMedellin', nombre: 'Operación Medellín', sede: 'recoleta' },
    { key: 'elOtroLado', nombre: 'El Otro Lado', sede: 'recoleta' },
    { key: 'laGranEstafa', nombre: 'La Gran Estafa', sede: 'recoleta' },
    { key: 'infiltrados', nombre: 'Infiltrados en la Casa Blanca', sede: 'recoleta' },
    { key: 'paranaAirlines', nombre: 'Paraná Airlines', sede: 'recoleta' },
    { key: 'guardian', nombre: 'El Guardián de la Noche', sede: 'recoleta' },
    { key: 'theBarberShop', nombre: 'The Barber Shop', sede: 'palermo' },
];
const booking = extra => ({ bookingNumber: '15067890344', productName: 'PARANA AIRLINES', startTime: '2026-12-05T23:30:00-03:00',
    customer: { emailAddress: 'cliente@example.com' }, price: { totalGross: { amount: '96000' }, totalPaid: { amount: '30000' } }, ...extra });

test('confirmed detail mapping uses every current room and aliases without fetching catalog data', () => {
    const aliases = ['OPERATION MEDELLIN', 'THE OTHER SIDE', 'THE BIG HEIST', 'WHITE HOUSE INFILTRATION', 'PARANÁ AIRLINES', 'THE GUARDIAN OF THE SHADOWS', 'BARBER SHOP'];
    for (let index = 0; index < rooms.length; index += 1) {
        const details = getBookingConfirmationDetails({ booking: booking({ productName: aliases[index] }), depositAmount: 30000, rooms });
        assert.equal(details.roomKey, rooms[index].key); assert.equal(details.roomName, rooms[index].nombre);
        assert.equal(details.siteKey, rooms[index].sede);
        assert.equal(details.siteAddress, index === 6 ? 'Av. Santa Fe 4569, CABA' : 'Paraná 1022, CABA');
        assert.equal(details.reservationNumber, '15067890344'); assert.equal(details.customerEmail, 'cliente@example.com');
    }
    const englishRooms = rooms.map(room => ({ ...room, nombre: room.key === 'infiltrados' ? 'White House Infiltration' : room.nombre }));
    assert.equal(getBookingConfirmationDetails({ booking: booking({ productName: 'INFILTRADOS EN LA CASA BLANCA' }), rooms: englishRooms, locale: 'en' }).roomName, 'White House Infiltration');
    // Barber is appended to the normal room catalog at render time; identifying
    // it still must not falsely use Recoleta when that optional entry is absent.
    assert.equal(getBookingConfirmationDetails({ booking: booking({ productName: 'THE BARBER SHOP' }), rooms: rooms.slice(0, 6) }).siteKey, 'palermo');
});

test('saved deposit is shown independently of total paid and the current configuration', () => {
    for (const depositAmount of [3, 30000, 50000]) {
        const details = getBookingConfirmationDetails({ booking: booking({ price: { totalGross: { amount: '96000' }, totalPaid: { amount: '60000' } } }), depositAmount, rooms });
        assert.equal(details.depositAmount, depositAmount); assert.equal(details.totalAmount, 96000); assert.equal(details.balanceAmount, 36000);
    }
    const noPaid = getBookingConfirmationDetails({ booking: booking({ price: { totalGross: { amount: '96000' } } }), depositAmount: 3, rooms });
    assert.equal(noPaid.balanceAmount, 95997);
    assert.equal(getBookingConfirmationDetails({ booking: booking({ price: { totalGross: { amount: '96000' }, totalPaid: { amount: '0' } } }), depositAmount: 3 }).balanceAmount, 96000);
    assert.equal(getBookingConfirmationDetails({ booking: booking({ price: { totalGross: { amount: '3' }, totalPaid: { amount: '5' } } }), depositAmount: 3 }).balanceAmount, 0);
});

test('missing or invalid financial fields stay unknown rather than becoming a fake zero', () => {
    for (const amount of [undefined, null, '', 'invalid', 'Infinity', -1]) {
        const details = getBookingConfirmationDetails({ booking: booking({ price: { totalGross: { amount } } }), depositAmount: 3 });
        assert.equal(details.totalAmount, null); assert.equal(details.balanceAmount, null);
    }
    const noPayment = getBookingConfirmationDetails({ booking: booking({ price: { totalGross: { amount: '96000' } } }) });
    assert.equal(noPayment.depositAmount, null); assert.equal(noPayment.balanceAmount, null);
    const free = getBookingConfirmationDetails({ booking: booking({ price: { totalGross: { amount: '0' }, totalPaid: { amount: '0' } } }), depositAmount: 3 });
    assert.equal(free.totalAmount, 0); assert.equal(free.balanceAmount, 0);
});

test('date labels and downloadable PDF labels use Buenos Aires in either locale and any host timezone', () => {
    const old = process.env.TZ;
    try {
        for (const timeZone of ['UTC', 'America/Los_Angeles', 'Asia/Tokyo']) {
            process.env.TZ = timeZone;
            const es = getBookingConfirmationDetails({ booking: booking({ startTime: '2026-12-06T04:15:00Z' }), locale: 'es' });
            assert.equal(es.timeLabel, '01:15'); assert.equal(es.dateLabel, 'domingo, 6 de diciembre de 2026');
            assert.equal(es.pdfTime, 'TRASNOCHE 1:15 am'); assert.equal(es.pdfDate, 'Domingo 6, Diciembre 2026');
            const en = getBookingConfirmationDetails({ booking: booking({ startTime: '2026-12-06T04:15:00Z' }), locale: 'en' });
            assert.equal(en.timeLabel, '01:15'); assert.equal(en.dateLabel, 'Sunday, December 6, 2026');
            assert.equal(en.pdfTime, 'TRASNOCHE 1:15 AM'); assert.equal(en.pdfDate, 'Sunday, December 6, 2026');
            const beforeMidnight = getBookingConfirmationDetails({ booking: booking({ startTime: '2026-12-06T01:30:00Z' }) });
            assert.equal(beforeMidnight.timeLabel, '22:30'); assert.equal(beforeMidnight.pdfTime, '10:30 pm'); assert.equal(beforeMidnight.pdfDate, 'Sábado 5, Diciembre 2026');
        }
    } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; }
});

test('invalid dates, missing rooms and missing contact do not crash or invent a location', () => {
    for (const startTime of [undefined, null, '', 'not-a-date']) {
        const details = getBookingConfirmationDetails({ booking: { startTime, productName: 'A new room' }, rooms });
        assert.equal(details.timeLabel, ''); assert.equal(details.dateLabel, ''); assert.equal(details.pdfTime, ''); assert.equal(details.pdfDate, '');
        assert.equal(details.roomName, 'A new room'); assert.equal(details.siteKey, null); assert.equal(details.siteAddress, '');
        assert.equal(details.reservationNumber, ''); assert.equal(details.customerEmail, '');
    }
    assert.equal(getBookingConfirmationDetails({ booking: null }).roomName, 'Sala');
    assert.equal(getBookingConfirmationDetails({ locale: 'en' }).roomName, 'Room');
});

test('money formatting matches the normal confirmation for small deposits and full prices', () => {
    assert.equal(formatBookingConfirmationPrice(3), '3 ARS');
    assert.equal(formatBookingConfirmationPrice(30000), '30.000 ARS');
    assert.equal(formatBookingConfirmationPrice('96000'), '96.000 ARS');
    assert.equal(formatBookingConfirmationPrice(1234.5), '1.234,5 ARS');
    for (const missing of [undefined, null, '', Number.NaN, -1]) assert.equal(formatBookingConfirmationPrice(missing), '');
});

import { isBookingOvernightSlot } from './bookingSlotDates.mjs';

const TIME_ZONE = 'America/Argentina/Buenos_Aires';
const ROOM_ALIASES = {
    operacionMedellin: ['operacion medellin', 'operation medellin'],
    elOtroLado: ['el otro lado', 'the other side', 'the upside down', 'upside down', 'stranger'],
    laGranEstafa: ['la gran estafa', 'the big heist', 'big heist'],
    infiltrados: ['infiltrados', 'infiltrados en la casa blanca', 'white house infiltration', 'infiltration'],
    paranaAirlines: ['parana airlines'],
    guardian: ['guardian', 'el guardian de la noche', 'the guardian of the shadows', 'guardian of the shadows', 'the dark knight', 'dark knight'],
    theBarberShop: ['the barber shop', 'barber shop'],
};

const normalized = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const text = value => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
const firstText = (...values) => values.map(text).find(Boolean) || '';
const capitalize = value => value ? value[0].toUpperCase() + value.slice(1) : '';

function moneyAmount(value) {
    if ((typeof value !== 'number' && typeof value !== 'string') || text(value) === '') return null;
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function getBookingTotalAmount(booking) {
    return moneyAmount(booking?.price?.totalGross?.amount ?? booking?.totalGross?.amount);
}

// Match the existing reservation confirmation: no currency symbol and ARS
// after the locale-formatted amount. Missing values must not become zero.
export function formatBookingConfirmationPrice(value) {
    const amount = moneyAmount(value);
    return amount === null ? '' : `${new Intl.NumberFormat('es-AR').format(amount)} ARS`;
}

function dateDetails(value, locale) {
    const date = value === undefined || value === null || value === '' ? null : new Date(value);
    if (!date || !Number.isFinite(date.getTime())) return { timeLabel: '', dateLabel: '', pdfTime: '', pdfDate: '' };
    const language = locale === 'en' ? 'en-US' : 'es-AR';
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE,
        weekday: 'short', year: 'numeric', month: '2-digit', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map(part => [part.type, part.value]));
    const hours = Number(parts.hour);
    const hour12 = hours % 12 || 12;
    const period = hours >= 12 ? 'pm' : 'am';
    const overnight = isBookingOvernightSlot(value);
    const pdfTime = `${overnight ? 'TRASNOCHE ' : ''}${hour12}:${parts.minute} ${locale === 'en' ? period.toUpperCase() : period}`;
    const dateLabel = new Intl.DateTimeFormat(language, { timeZone: TIME_ZONE,
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    }).format(date);
    const weekday = new Intl.DateTimeFormat('es-AR', { timeZone: TIME_ZONE, weekday: 'long' }).format(date);
    const month = new Intl.DateTimeFormat('es-AR', { timeZone: TIME_ZONE, month: 'long' }).format(date);
    return {
        timeLabel: `${parts.hour}:${parts.minute}`,
        dateLabel,
        pdfTime,
        pdfDate: locale === 'en' ? dateLabel : `${capitalize(weekday)} ${Number(parts.day)}, ${capitalize(month)} ${parts.year}`,
    };
}

export function getBookingConfirmationDetails({ booking = {}, depositAmount, rooms = [], locale = 'es' } = {}) {
    booking = booking || {};
    const productName = firstText(booking.productName, booking.product?.name, booking.event?.productName, booking.slot?.productName);
    const names = [productName, booking.productCode, booking.product?.productCode].map(normalized).filter(Boolean);
    const productId = firstText(booking.productId, booking.product?.productId, booking.product?.id);
    const catalog = Array.isArray(rooms) ? rooms : [];
    let room = catalog.find(item => productId && firstText(item.productId, item.id) === productId);
    if (!room) room = catalog.find(item => [item.key, item.nombre, item.name, ...(ROOM_ALIASES[item.key] || [])]
        .some(name => normalized(name) && names.includes(normalized(name))));
    const roomKey = room?.key || Object.keys(ROOM_ALIASES).find(key => [key, ...ROOM_ALIASES[key]]
        .some(name => names.includes(normalized(name)))) || null;
    if (!room && roomKey) room = catalog.find(item => item.key === roomKey);
    const siteKey = ['recoleta', 'palermo'].includes(room?.sede) ? room.sede
        : roomKey === 'theBarberShop' ? 'palermo' : roomKey ? 'recoleta' : null;
    const totalAmount = getBookingTotalAmount(booking);
    const savedDeposit = moneyAmount(depositAmount);
    const paidAmount = moneyAmount(booking.price?.totalPaid?.amount ?? booking.totalPaid?.amount) ?? savedDeposit;
    return {
        roomKey,
        roomName: firstText(room?.nombre, room?.name, productName) || (locale === 'en' ? 'Room' : 'Sala'),
        siteKey,
        siteAddress: siteKey === 'palermo' ? 'Av. Santa Fe 4569, CABA' : siteKey === 'recoleta' ? 'Paraná 1022, CABA' : '',
        reservationNumber: firstText(booking.bookingNumber, booking.booking?.bookingNumber, booking.id),
        customerEmail: firstText(booking.customer?.emailAddress, booking.customer?.email, booking.customerDetails?.emailAddress,
            booking.customerDetails?.email, booking.participants?.customer?.emailAddress, booking.customerEmail, booking.email),
        ...dateDetails(booking.startTime || booking.event?.startTime || booking.slot?.startTime, locale),
        totalAmount,
        depositAmount: savedDeposit,
        balanceAmount: totalAmount === null || paidAmount === null ? null : Math.max(totalAmount - paidAmount, 0),
    };
}

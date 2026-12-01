// Measurement of the purchase journey. Analytics must never break a booking,
// so every push is wrapped and nothing personal (name, email, phone) is sent.
const ROOM_NAMES = {
    operacionMedellin: 'Operación Medellín',
    elOtroLado: 'El Otro Lado',
    laGranEstafa: 'La Gran Estafa',
    infiltrados: 'Infiltrados en la Casa Blanca',
    paranaAirlines: 'Paraná Airlines',
    guardian: 'El Guardián de la Noche',
    theBarberShop: 'The Barber Shop',
};
const JOURNEY_EVENTS = new Set(['view_item', 'add_to_cart', 'begin_checkout']);
const viewedRooms = new Set();
const sentKeys = new Set();

const positive = value => Number.isFinite(value) && value > 0 ? value : undefined;

function push(target, ...entries) {
    try {
        target.dataLayer = target.dataLayer || [];
        entries.forEach(entry => target.dataLayer.push(entry));
        return true;
    } catch { return false; }
}

// Same names as the GA4 "Purchase journey" report expects. `onceKey` avoids
// counting a retry of the same slot as a new step.
export function trackJourney(event, { roomKey, roomName, value, onceKey } = {}, target = globalThis.window) {
    if (!target || !JOURNEY_EVENTS.has(event)) return false;
    if (!roomKey && !roomName) return false;
    const room = roomKey || roomName;
    const key = onceKey ? event + ':' + onceKey : null;
    if (event === 'view_item' && viewedRooms.has(room)) return false;
    if (key && sentKeys.has(key)) return false;
    const amount = positive(value);
    const sent = push(target, { ecommerce: null }, {
        event,
        ecommerce: {
            currency: 'ARS',
            ...(amount === undefined ? {} : { value: amount }),
            items: [{
                item_id: roomKey || roomName,
                item_name: ROOM_NAMES[roomKey] || roomName,
                ...(amount === undefined ? {} : { price: amount }),
                quantity: 1,
            }],
        },
    });
    if (sent) {
        if (event === 'view_item') viewedRooms.add(room);
        if (key) sentKeys.add(key);
    }
    return sent;
}

// Booking confirmed after paying the deposit. Reloading the return page must
// not send the purchase again.
export function trackDepositPurchase({ bookingNumber, value, roomName, players, testMode } = {}, target = globalThis.window) {
    // An incomplete Bookeo response must remain retryable, including after reload.
    if (!target || testMode || !bookingNumber || !Number.isFinite(value) || value < 0) return false;
    const key = 'gh_purchase_' + bookingNumber;
    if (sentKeys.has(key)) return false;
    try { if (target.localStorage.getItem(key)) return false; } catch { /* storage blocked */ }
    const sent = push(target, {
        event: 'booking_purchase',
        event_id: 'bk_' + bookingNumber,
        transaction_id: String(bookingNumber),
        value,
        currency: 'ARS',
        content_name: roomName,
        num_items: positive(players),
        payment_type: 'deposit',
    });
    if (sent) {
        sentKeys.add(key);
        try { target.localStorage.setItem(key, '1'); } catch { /* storage blocked */ }
    }
    return sent;
}

export function countPlayers(booking) {
    const numbers = booking?.participants?.numbers;
    return Array.isArray(numbers) ? numbers.reduce((sum, item) => sum + (Number(item?.number) || 0), 0) : 0;
}

export function resetBookingAnalyticsForTests() {
    viewedRooms.clear();
    sentKeys.clear();
}

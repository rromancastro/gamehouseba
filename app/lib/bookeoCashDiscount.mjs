const CODE = 'SOLO_EFECTIVO';

function cents(money) {
    if (money?.currency !== 'ARS' || !/^\d+(?:\.\d{1,2})?$/.test(String(money.amount))) return null;
    const value = Math.round(Number(money.amount) * 100);
    return Number.isSafeInteger(value) ? value : null;
}

// Bookeo exposes promotion amounts through holds, not a promotion-settings API.
// Check two group sizes so a flat or percentage discount is not advertised as
// a fixed per-player discount. No bookings, customers or payments are created.
export async function discoverBookeoCashDiscount(request, now = Date.now()) {
    const call = (path, options = {}) => request(path, {
        captureDashboard: false, signal: AbortSignal.timeout(8000), ...options,
    });
    const [products, availability] = await Promise.all([
        call('/settings/products', { query: { itemsPerPage: 100 } }),
        call('/availability/slots', { query: {
            startTime: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
            endTime: new Date(now + 8 * 24 * 60 * 60 * 1000).toISOString(),
            itemsPerPage: 300,
        } }),
    ]);
    let sample;
    for (const product of products?.data || []) {
        if (product.type !== 'fixed' || product.shownToCustomers === false || product.apiBookingsAllowed === false) continue;
        const categories = (product.bookingLimits || []).filter(limit => limit.peopleCategoryId);
        if (categories.length !== 1) continue;
        const category = categories[0];
        const min = Math.max(2, category.min || 2);
        const max = min + 1;
        if (max > (category.max ?? max)) continue;
        const slot = availability?.data?.find(slot => slot.productId === product.productId &&
            slot.eventId && slot.numSeatsAvailable >= max && Date.parse(slot.startTime) > now);
        if (slot) { sample = { product, category, slot, counts: [min, max] }; break; }
    }
    if (!sample) return null;

    const discounts = [];
    for (const count of sample.counts) {
        let hold;
        try {
            hold = await call('/holds', {
                method: 'POST', query: { holdDurationSeconds: 30 },
                body: {
                    productId: sample.product.productId, eventId: sample.slot.eventId,
                    participants: { numbers: [{ peopleCategoryId: sample.category.peopleCategoryId, number: count }] },
                    promotionCodeInput: CODE,
                },
            });
            if (!hold?.id) throw Error('BOOKEO_DISCOUNT_HOLD_MISSING');
            const amount = cents(hold.appliedPromotionDiscount);
            if (hold.promotionApplicable !== true || amount == null || amount <= 0 || amount % count !== 0) return null;
            discounts.push(amount / count);
        } finally {
            if (hold?.id) {
                // Await cleanup before probing another size. A failed cleanup
                // stops the probe; the hold still expires after 30 seconds.
                await call(`/holds/${encodeURIComponent(hold.id)}`, { method: 'DELETE' });
            }
        }
    }
    return discounts[0] === discounts[1] ? { code: CODE, perPerson: discounts[0] / 100 } : null;
}

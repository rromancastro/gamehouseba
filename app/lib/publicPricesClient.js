export const fetchPublicPricing = async (signal) => {
    const response = await fetch("/api/prices", { signal, cache: 'no-store' });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data?.error || "No se pudieron cargar los precios.");
    }

    const discount = data?.cashDiscount;
    const cashDiscount = discount?.code === "SOLO_EFECTIVO" &&
        typeof discount.perPerson === "number" && Number.isFinite(discount.perPerson) && discount.perPerson > 0
        ? { code: "SOLO_EFECTIVO", perPerson: discount.perPerson }
        : null;

    return { prices: Array.isArray(data?.items) ? data.items : [], cashDiscount };
};

export const fetchPublicPrices = async (signal) => (await fetchPublicPricing(signal)).prices;


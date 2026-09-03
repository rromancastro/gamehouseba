export const fetchPublicPrices = async (signal) => {
    const response = await fetch("/api/prices", { signal });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data?.error || "No se pudieron cargar los precios.");
    }

    return Array.isArray(data?.items) ? data.items : [];
};


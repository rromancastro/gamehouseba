import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { getSiteContentContext, readSitePrices, readSiteCashDiscount } from './siteContentServer';
import { readBookeoCashDiscount } from './bookeoCashDiscount';

export const PUBLIC_PRICES_TAG = 'public-prices';
const options = { revalidate: 43200, tags: [PUBLIC_PRICES_TAG] };

// Both arguments form part of the Next cache key, including across PM2 workers.
const cachedPrices = unstable_cache((backend, _revision) => readSitePrices(backend), ['public-prices-v2'], options);
const cachedDiscount = unstable_cache((backend, _revision) => readSiteCashDiscount(backend), ['public-cash-discount-v3'], options);
const cachedBookeoDiscount = unstable_cache(readBookeoCashDiscount, ['public-bookeo-cash-discount-v1'], {
    revalidate: 900, tags: [PUBLIC_PRICES_TAG],
});

export async function getCachedPublicPrices() {
    const { backend, revision } = await getSiteContentContext();
    return cachedPrices(backend, revision);
}

export const getPublicPricesForRender = cache(async () => {
    let timer;
    try {
        return await Promise.race([
            getCachedPublicPrices().catch(() => []),
            new Promise(resolve => { timer = setTimeout(() => resolve([]), 2500); }),
        ]);
    } finally {
        clearTimeout(timer);
    }
});

export async function getCachedPublicCashDiscount() {
    // The isolated local profile forbids Bookeo writes, including holds.
    if (process.env.LOCAL_SQL_MODE !== 'true') return cachedBookeoDiscount();
    const { backend, revision } = await getSiteContentContext();
    return cachedDiscount(backend, revision);
}


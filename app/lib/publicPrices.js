import "server-only";
import { unstable_cache } from "next/cache";
import { getSiteContentContext, readSitePrices, readSiteCashDiscount } from './siteContentServer';

export const PUBLIC_PRICES_TAG = 'public-prices';
const options = { revalidate: 43200, tags: [PUBLIC_PRICES_TAG] };

// Both arguments form part of the Next cache key, including across PM2 workers.
const cachedPrices = unstable_cache((backend, _revision) => readSitePrices(backend), ['public-prices-v2'], options);
const cachedDiscount = unstable_cache((backend, _revision) => readSiteCashDiscount(backend), ['public-cash-discount-v2'], options);

export async function getCachedPublicPrices() {
    const { backend, revision } = await getSiteContentContext();
    return cachedPrices(backend, revision);
}
export async function getCachedPublicCashDiscount() {
    const { backend, revision } = await getSiteContentContext();
    return cachedDiscount(backend, revision);
}


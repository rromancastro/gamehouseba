import "server-only";
import { unstable_cache } from "next/cache";
import { getAdminDb } from "@/app/lib/firebaseAdmin";

const PUBLIC_PRICES_TTL_SECONDS = 12 * 60 * 60;

export const getCachedPublicPrices = unstable_cache(
    async () => {
        const snapshot = await getAdminDb().collection("precios").get();

        return snapshot.docs.map((document) => {
            const data = document.data();
            return {
                id: document.id,
                cantidad: data.cantidad ?? "",
                precio: data.precio ?? "",
            };
        });
    },
    ["public-prices-v1"],
    { revalidate: PUBLIC_PRICES_TTL_SECONDS, tags: ["public-prices"] },
);


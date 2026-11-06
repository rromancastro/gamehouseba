import { getCachedPublicCashDiscount, getCachedPublicPrices } from "@/app/lib/publicPrices";

export const revalidate = 43200;

export async function GET() {
    try {
        const [items, cashDiscount] = await Promise.all([
            getCachedPublicPrices(),
            getCachedPublicCashDiscount().catch((error) => {
                console.warn("No se pudo cargar el descuento público en efectivo.", error?.code || "READ_FAILED");
                return null;
            }),
        ]);

        return Response.json(
            { items, cashDiscount },
            { headers: { "Cache-Control": "public, s-maxage=43200, stale-while-revalidate=86400" } },
        );
    } catch (error) {
        console.error("No se pudieron cargar los precios publicos.", error);
        return Response.json({ error: "No se pudieron cargar los precios." }, { status: 500 });
    }
}

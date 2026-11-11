import { getCachedPublicCashDiscount, getCachedPublicPrices } from "@/app/lib/publicPrices";
import { getSiteContentBackend } from '@/app/lib/siteContentModel.mjs';

export const dynamic = "force-dynamic";

export async function GET() {
    try {
        const [items, cashDiscount] = await Promise.all([
            getCachedPublicPrices(),
            getCachedPublicCashDiscount().catch((error) => {
                if (getSiteContentBackend() === 'mysql') throw error;
                console.warn("No se pudo cargar el descuento público en efectivo.", error?.code || "READ_FAILED");
                return null;
            }),
        ]);

        return Response.json(
            { items, cashDiscount },
            { headers: { "Cache-Control": "no-store" } },
        );
    } catch (error) {
        console.error("No se pudieron cargar los precios publicos.", error);
        return Response.json({ error: "No se pudieron cargar los precios." }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
    }
}

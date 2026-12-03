import { getCachedPopupConfig } from "@/app/lib/popupConfigServer";
import { selectActivePopup } from "@/app/lib/popupConfig";

// Resolve settings at request time while retaining the shared Data Cache.
export const dynamic = "force-dynamic";

export async function GET() {
    try {
        const config = selectActivePopup(await getCachedPopupConfig());
        return Response.json(config || { enabled: false }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        console.error("Error loading popup", error);
        return Response.json({ enabled: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
}

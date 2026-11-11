import { revalidateTag } from "next/cache";
import { getAdminAuth } from "@/app/lib/firebaseAdmin";
import { canManagePopup, validatePopupConfig } from "@/app/lib/popupConfig";
import { isSiteContentWritePaused } from '@/app/lib/siteContentModel.mjs';
import { writePopupConfig, readPopupConfig, POPUP_CACHE_TAG } from "@/app/lib/popupConfigServer";

async function authorize(req) {
    const header = req.headers.get("authorization") || "";
    if (!header.startsWith("Bearer ")) return Response.json({ error: "No autorizado." }, { status: 401 });
    try {
        const token = await getAdminAuth().verifyIdToken(header.slice(7), true);
        if (!canManagePopup(token.email)) return Response.json({ error: "No tenés permisos para configurar el popup." }, { status: 403 });
        return token;
    } catch {
        return Response.json({ error: "Sesión inválida." }, { status: 401 });
    }
}
export async function GET(req) {
    const auth = await authorize(req);
    if (auth instanceof Response) return auth;
    try {
        return Response.json(await readPopupConfig(), { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        console.error("Error reading admin popup", error);
        return Response.json({ error: "No se pudo cargar el popup." }, { status: 500 });
    }
}
export async function PUT(req) {
    const auth = await authorize(req);
    if (auth instanceof Response) return auth;
    if (isSiteContentWritePaused()) return Response.json({ error: 'Estamos actualizando la configuración. Intentá nuevamente en un momento.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    let config;
    try { config = validatePopupConfig(await req.json()); }
    catch (error) { return Response.json({ error: error.message }, { status: 400 }); }
    try {
        await writePopupConfig({ ...config, updatedAt: new Date().toISOString(), updatedBy: auth.uid });
        revalidateTag(POPUP_CACHE_TAG, { expire: 0 });
        return Response.json(config, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        console.error("Error saving popup", error);
        return Response.json({ error: "No se pudo guardar el popup." }, { status: 500 });
    }
}

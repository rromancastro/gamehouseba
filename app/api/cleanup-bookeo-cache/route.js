import { cleanupExpiredBookeoCache } from "@/app/lib/bookeoCache";

export const runtime = "nodejs";

export async function GET(req) {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
        return Response.json({ error: "No autorizado." }, { status: 401 });
    }
    try {
        return Response.json(await cleanupExpiredBookeoCache());
    } catch (error) {
        console.error("Bookeo cache cleanup failed", error);
        return Response.json({ error: "No se pudo limpiar la cache de Bookeo." }, { status: 500 });
    }
}

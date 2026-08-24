import { getAdminDb } from "@/app/lib/firebaseAdmin";

const COLLECTION = "reservas-admin-status";
const RETENTION_MS = 24 * 60 * 60 * 1000;
const BATCH_SIZE = 450;

export const cleanupOldReservasAdminStatuses = async (now = Date.now()) => {
    const cutoff = new Date(now - RETENTION_MS).toISOString();
    const db = getAdminDb();
    const snapshot = await db.collection(COLLECTION)
        .where("startTime", "<", cutoff)
        .limit(BATCH_SIZE)
        .get();

    if (snapshot.empty) return { deleted: 0, cutoff };

    const batch = db.batch();
    snapshot.docs.forEach((document) => batch.delete(document.ref));
    await batch.commit();

    return { deleted: snapshot.size, cutoff };
};

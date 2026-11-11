import { getAdminDb } from "@/app/lib/firebaseAdmin";
import { commitBookingMutations } from './bookingChangeJournal.mjs';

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

    await commitBookingMutations(db, snapshot.docs.map(document => ({ kind: 'delete', ref: document.ref })), 'booking-status-cleanup');

    return { deleted: snapshot.size, cutoff };
};

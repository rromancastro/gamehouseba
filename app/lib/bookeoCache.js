import { createHash } from "node:crypto";
import { getAdminDb } from "./firebaseAdmin.js";
import { runBookingTransaction, setBookingDocument } from './bookingChangeJournal.mjs';
import { sharedSnapshot } from './sharedSnapshot.mjs';

const CACHE_COLLECTION = "bookeo-api-cache";
const META_DOCUMENT = "bookeo-api-cache-meta/state";
const CLEANUP_BATCH_SIZE = 450;
const revisionListenerState = globalThis.__GAMEHOUSE_BOOKEO_REVISION_LISTENER__ || {
    initialized: false,
    revision: null,
};
globalThis.__GAMEHOUSE_BOOKEO_REVISION_LISTENER__ = revisionListenerState;

const cacheId = (path, query) => createHash("sha256")
    .update(`${path}?${Object.keys(query || {}).sort().map((key) => `${key}=${query[key]}`).join("&")}`)
    .digest("hex");

const getInvalidatedAt = (meta, namespace) => Number(meta?.[`${namespace}InvalidatedAt`] || 0);

export const readBookeoCache = async (path, query, namespace) => {
    const db = getAdminDb();
    const [entrySnapshot, metaSnapshot] = await Promise.all([
        db.collection(CACHE_COLLECTION).doc(cacheId(path, query)).get(),
        db.doc(META_DOCUMENT).get(),
    ]);
    if (!entrySnapshot.exists) return null;

    const entry = entrySnapshot.data();
    if(process.env.DASHBOARD_SYNC_ENABLED === 'true' && path === '/bookings' && !Number.isFinite(entry.result?.requestedAt)) return null;
    const invalidatedAt = getInvalidatedAt(metaSnapshot.data(), namespace);
    // SQL applies webhook changes to complete booking searches. Keep the API
    // baseline for its minimum TTL rather than fetching it for every webhook.
    const protectedBookingCache = process.env.DASHBOARD_SYNC_ENABLED === 'true' && path === '/bookings' && Number.isFinite(entry.result?.requestedAt) && Number(entry.expiresAt) > Date.now();
    const protectedSlotCache = path === '/availability/slots' && Number(entry.expiresAt) > Date.now();
    if (Number(entry.createdAt) < invalidatedAt && !protectedBookingCache && !protectedSlotCache) return null;

    return entry;
};

export const writeBookeoCache = async (path, query, namespace, result, ttlMs, staleTtlMs) => {
    const now = Date.now();
    await getAdminDb().collection(CACHE_COLLECTION).doc(cacheId(path, query)).set({
        namespace,
        result,
        createdAt: now,
        expiresAt: now + ttlMs,
        staleUntil: now + staleTtlMs,
        refreshLeaseUntil: 0,
    });
};

export const cleanupExpiredBookeoCache = async (now = Date.now(), { maxBatches = 20 } = {}) => {
    const db = getAdminDb();
    const query = db.collection(CACHE_COLLECTION)
        .where("staleUntil", "<", now)
        .orderBy("staleUntil")
        .limit(CLEANUP_BATCH_SIZE);
    let deleted = 0;
    let skipped = 0;
    let cursor;
    for (let page = 0; page < maxBatches; page += 1) {
        const snapshot = await (cursor ? query.startAfter(cursor) : query).get();
        if (snapshot.empty) return { deleted, skipped, cutoff: now, hasMore: false };
        const writer = db.bulkWriter();
        const results = snapshot.docs.map((document) => {
            // Do not delete a cache entry refreshed or claimed since the query.
            if (Number(document.data().refreshLeaseUntil || 0) > now) {
                skipped += 1;
                return Promise.resolve();
            }
            return writer.delete(document.ref, { lastUpdateTime: document.updateTime })
                .then(() => { deleted += 1; })
                .catch((error) => {
                    if (error.code === 9 || error.code === 5) {
                        skipped += 1;
                        return;
                    }
                    throw error;
                });
        });
        const pendingResults = Promise.allSettled(results);
        await writer.close();
        const settled = await pendingResults;
        const failed = settled.find((result) => result.status === "rejected");
        if (failed) throw failed.reason;
        cursor = snapshot.docs.at(-1);
        if (snapshot.size < CLEANUP_BATCH_SIZE) return { deleted, skipped, cutoff: now, hasMore: false };
    }
    return { deleted, skipped, cutoff: now, hasMore: true };
};

export const claimBookeoCacheRefresh = async (path, query, leaseMs = 15_000) => {
    const ref = getAdminDb().collection(CACHE_COLLECTION).doc(cacheId(path, query));

    return getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        const refreshLeaseUntil = Number(snapshot.data()?.refreshLeaseUntil || 0);

        if (refreshLeaseUntil > Date.now()) return false;

        transaction.set(ref, { refreshLeaseUntil: Date.now() + leaseMs }, { merge: true });
        return true;
    });
};

export const releaseBookeoCacheRefresh = async (path, query) => {
    await getAdminDb().collection(CACHE_COLLECTION).doc(cacheId(path, query)).set({
        refreshLeaseUntil: 0,
    }, { merge: true });
};

export const invalidateBookeoCache = async (namespaces = ["bookings", "slots"]) => {
    const now = Date.now();
    const update = { revision: now };
    namespaces.forEach((namespace) => {
        update[`${namespace}InvalidatedAt`] = now;
    });
    const db = getAdminDb();
    await setBookingDocument(db, db.doc(META_DOCUMENT), update, { merge: true }, 'bookeo-cache-invalidation');
    globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();
};

export const listenBookeoCacheRevision = (onRevision, onError) => (
    sharedSnapshot(getAdminDb().doc(META_DOCUMENT), 'doc:' + META_DOCUMENT,
        (snapshot) => onRevision(Number(snapshot.data()?.revision || 0)),
        onError,
    )
);

export const ensureBookeoCacheRevisionListener = () => {
    if (revisionListenerState.initialized) return;
    revisionListenerState.initialized = true;

    revisionListenerState.unsubscribe = listenBookeoCacheRevision(
        (revision) => {
            if (revisionListenerState.revision !== null && revision !== revisionListenerState.revision) {
                globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();
            }
            revisionListenerState.revision = revision;
        },
        (error) => {
            revisionListenerState.initialized = false;
            revisionListenerState.unsubscribe = null;
            console.error("Se interrumpio la invalidacion compartida de la cache de Bookeo.", error);
        },
    );
};

export const markBookeoWebhookProcessed = async (messageId) => {
    const ref = getAdminDb().doc(META_DOCUMENT);
    return runBookingTransaction(getAdminDb(), async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (snapshot.data()?.lastWebhookMessageId === messageId) return false;
        transaction.set(ref, { lastWebhookMessageId: messageId, lastWebhookAt: Date.now() }, { merge: true });
        return true;
    });
};

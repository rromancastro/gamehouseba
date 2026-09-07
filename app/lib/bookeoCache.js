import { createHash } from "node:crypto";
import { getAdminDb } from "@/app/lib/firebaseAdmin";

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
    const invalidatedAt = getInvalidatedAt(metaSnapshot.data(), namespace);
    if (Number(entry.createdAt) < invalidatedAt) return null;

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

export const cleanupExpiredBookeoCache = async (now = Date.now()) => {
    const db = getAdminDb();
    const snapshot = await db.collection(CACHE_COLLECTION)
        .where("staleUntil", "<", now)
        .limit(CLEANUP_BATCH_SIZE)
        .get();

    if (snapshot.empty) return { deleted: 0, cutoff: now };

    const batch = db.batch();
    snapshot.docs.forEach((document) => batch.delete(document.ref));
    await batch.commit();

    return { deleted: snapshot.size, cutoff: now };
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
    await getAdminDb().doc(META_DOCUMENT).set(update, { merge: true });
    globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();
};

export const listenBookeoCacheRevision = (onRevision, onError) => (
    getAdminDb().doc(META_DOCUMENT).onSnapshot(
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
    return getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (snapshot.data()?.lastWebhookMessageId === messageId) return false;
        transaction.set(ref, { lastWebhookMessageId: messageId, lastWebhookAt: Date.now() }, { merge: true });
        return true;
    });
};

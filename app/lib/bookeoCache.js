import { createHash } from "node:crypto";
import { getAdminDb } from "@/app/lib/firebaseAdmin";

const CACHE_COLLECTION = "bookeo-api-cache";
const META_DOCUMENT = "bookeo-api-cache-meta/state";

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
    });
};

export const invalidateBookeoCache = async (namespaces = ["bookings", "slots"]) => {
    const update = {};
    const now = Date.now();
    namespaces.forEach((namespace) => {
        update[`${namespace}InvalidatedAt`] = now;
    });
    await getAdminDb().doc(META_DOCUMENT).set(update, { merge: true });
    globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();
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

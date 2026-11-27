import { hasAdminPermission } from './adminPermissions.mjs';
import { createHash } from "node:crypto";
import { getAdminAuth, getAdminDb } from "@/app/lib/firebaseAdmin";

const rateLimitBuckets = globalThis.__GAMEHOUSE_BOOKEO_RATE_LIMITS__ || new Map();
globalThis.__GAMEHOUSE_BOOKEO_RATE_LIMITS__ = rateLimitBuckets;

const getClientIp = (req) => (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
);

const rateLimitDocumentId = (scope, ip) => createHash("sha256").update(`${scope}:${ip}`).digest("hex");

const isLocalDevelopment = (req) => {
    if (process.env.NODE_ENV !== 'development') return false;
    try {
        return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(req.url).hostname);
    } catch { return false; }
};

export const authenticateBookeoAdmin = async (req) => {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return null;

    try {
        const decodedToken = await getAdminAuth().verifyIdToken(token);
        const email = String(decodedToken.email || "").trim().toLowerCase();
        return hasAdminPermission(email, "reservas")
            ? decodedToken
            : null;
    } catch {
        return null;
    }
};

export const checkBookeoRateLimit = (req, scope, { limit, windowMs }) => {
    const now = Date.now();
    const local = isLocalDevelopment(req);
    const key = `${local ? 'local-development:' : ''}${scope}:${getClientIp(req)}`;
    const effectiveLimit = local ? limit * 20 : limit;
    const current = rateLimitBuckets.get(key);
    const bucket = !current || current.resetAt <= now
        ? { count: 0, resetAt: now + windowMs }
        : current;

    bucket.count += 1;
    rateLimitBuckets.set(key, bucket);

    // Prevent abandoned IP buckets from growing forever.
    if (rateLimitBuckets.size > 10_000) {
        for (const [bucketKey, value] of rateLimitBuckets) {
            if (value.resetAt <= now) rateLimitBuckets.delete(bucketKey);
        }
    }

    return {
        allowed: bucket.count <= effectiveLimit,
        retryAfter: Math.max(Math.ceil((bucket.resetAt - now) / 1000), 1),
    };
};

export const checkSharedBookeoRateLimit = async (req, scope, { limit, windowMs }) => {
    // Local testing must not consume persisted production quotas for the "unknown" IP.
    if (isLocalDevelopment(req)) return checkBookeoRateLimit(req, scope, { limit, windowMs });
    const now = Date.now();
    const ref = getAdminDb().collection("bookeo-api-rate-limits")
        .doc(rateLimitDocumentId(scope, getClientIp(req)));

    return getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        const current = snapshot.data();
        const bucket = !current || Number(current.resetAt) <= now
            ? { count: 0, resetAt: now + windowMs }
            : { count: Number(current.count || 0), resetAt: Number(current.resetAt) };
        bucket.count += 1;
        transaction.set(ref, { ...bucket, scope, updatedAt: now });

        return {
            allowed: bucket.count <= limit,
            retryAfter: Math.max(Math.ceil((bucket.resetAt - now) / 1000), 1),
        };
    });
};

export const rateLimitResponse = (retryAfter) => Response.json(
    { error: "Demasiadas solicitudes. Intenta nuevamente en unos minutos.", status: 429, retryAfter, rateLimitSource: 'application' },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
);

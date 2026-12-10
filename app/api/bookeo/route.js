import {captureBookeoResponse,captureSlotResponse} from "@/app/lib/dashboard/syncOutbox.mjs";
import {scheduleDashboardSync} from "@/app/lib/dashboard/scheduleSync";
import {overlayBookingSearch} from "@/app/lib/dashboard/liveBookingSearch.mjs";
import {
    claimBookeoCacheRefresh,
    ensureBookeoCacheRevisionListener,
    invalidateBookeoCache,
    readBookeoCache,
    releaseBookeoCacheRefresh,
    writeBookeoCache,
} from "@/app/lib/bookeoCache";
import { saveBookeoBookingSnapshot } from "@/app/lib/bookeoBookingSnapshots";
import { logBookeoApiCall } from "@/app/lib/bookeoApiLogger";
import {
    authenticateBookeoAdmin,
    checkBookeoRateLimit,
    checkSharedBookeoRateLimit,
    rateLimitResponse,
} from "@/app/lib/bookeoRouteSecurity";
import { after } from "next/server";
import { getBookingPhoneError, normalizeBookingPhone } from "@/app/lib/bookingPhone";
import { createBookingDeposit, resolvePublicBookingStart } from "@/app/lib/bookingDeposits";
import { publicBookingPayload, requiresBookingDeposit } from "@/app/lib/bookingDepositPolicy.mjs";
import { areBookingDepositsEnabled } from "@/app/lib/bookingDepositConfig.mjs";

export const maxDuration = 60;

const BOOKEO_API_URL = "https://api.bookeo.com/v2";
const bookeoGetCache = globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__ || new Map();
globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__ = bookeoGetCache;
const bookeoThrottleState = globalThis.__GAMEHOUSE_BOOKEO_THROTTLE__ || { blockedUntil: 0 };
globalThis.__GAMEHOUSE_BOOKEO_THROTTLE__ = bookeoThrottleState;
const PUBLIC_BOOKING_WINDOW_DAYS = 15;

const getBookeoCacheTtl = (action) => {
    if (["products", "peopleCategories", "customerFields", "apikeyinfo"].includes(action)) return 10 * 60 * 1000;
    if (action === "slots") return 5 * 60 * 1000;
    if (action === "bookings") return 30 * 60 * 1000;
    return 0;
};

const getBookeoStaleTtl = (action) => {
    if (["products", "peopleCategories", "customerFields", "apikeyinfo"].includes(action)) return 30 * 60 * 1000;
    if (action === "slots") return 15 * 60 * 1000;
    if (action === "bookings") return 60 * 60 * 1000;
    return 0;
};

const getBookeoCacheKey = (path, query = {}) => {
    const normalizedQuery = Object.keys(query)
        .sort()
        .map((key) => `${key}=${query[key]}`)
        .join("&");

    return `${path}?${normalizedQuery}`;
};

const getBookeoConfig = () => {
    const apiKey = process.env.BOOKEO_API_KEY;
    const secretKey = process.env.BOOKEO_SECRET_KEY;

    if (!apiKey || !secretKey) {
        throw new Error("Faltan BOOKEO_API_KEY y/o BOOKEO_SECRET_KEY en el entorno.");
    }

    return { apiKey, secretKey };
};

const jsonResponse = (body, status = 200, headers = {}) => {
    if (status === 204 || status === 205) {
        return new Response(null, { status, headers });
    }

    return Response.json(body, { status, headers });
};

const appendAllowedParams = (url, source, allowedParams) => {
    allowedParams.forEach((param) => {
        const value = source.get(param);

        if (value !== null && value !== "") {
            url.searchParams.set(param, value);
        }
    });
};

const collectAllowedParams = (source, allowedParams) => {
    const url = new URL("https://local.test");
    appendAllowedParams(url, source, allowedParams);

    return Object.fromEntries(url.searchParams);
};

const getPublicBookingRange = () => {
    const argentinaNow = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const year = argentinaNow.getUTCFullYear();
    const month = argentinaNow.getUTCMonth();
    const day = argentinaNow.getUTCDate();

    return {
        startTime: new Date(Date.UTC(year, month, day, 3)).toISOString(),
        endTime: new Date(Date.UTC(year, month, day + PUBLIC_BOOKING_WINDOW_DAYS + 1, 5)).toISOString(),
    };
};

const isReasonablePayload = (body) => (
    Boolean(body) &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    JSON.stringify(body).length <= 30_000
);

const isValidBookeoId = (value) => /^[A-Za-z0-9_-]{6,200}$/.test(String(value || ""));
const isSafeString = (value, maxLength = 200) => typeof value === "string" && value.length > 0 && value.length <= maxLength;
const hasValidParticipants = (body) => (
    Array.isArray(body?.participants?.numbers) &&
    body.participants.numbers.length > 0 &&
    body.participants.numbers.length <= 10 &&
    body.participants.numbers.every((participant) => (
        isSafeString(participant?.peopleCategoryId, 200) &&
        Number.isInteger(Number(participant?.number)) &&
        Number(participant.number) > 0 &&
        Number(participant.number) <= 50
    ))
);

const isValidPublicBookingPayload = (body) => (
    isSafeString(body?.productId) &&
    (isSafeString(body?.eventId, 500) || !Number.isNaN(Date.parse(body?.startTime))) &&
    isSafeString(body?.customer?.firstName, 100) &&
    isSafeString(body?.customer?.lastName, 100) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body?.customer?.emailAddress || "")) &&
    hasValidParticipants(body)
);

const isValidPublicHoldPayload = (body) => (
    isSafeString(body?.productId) &&
    (isSafeString(body?.eventId, 500) || !Number.isNaN(Date.parse(body?.startTime))) &&
    hasValidParticipants(body)
);

const parseBookeoResponse = async (response) => {
    const text = await response.text();

    if (!text) return null;

    try {
        return JSON.parse(text);
    } catch {
        return { message: text };
    }
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getRetryDelay = (response, attempt) => {
    const retryAfter = Number(response?.headers?.get("retry-after"));

    if (Number.isFinite(retryAfter) && retryAfter > 0) {
        return Math.min(retryAfter * 1000, 3000);
    }

    return [450, 1000, 1800][attempt] || 1800;
};

const shouldRetryBookeoResponse = (response) => (
    response?.status === 502 ||
    response?.status === 503 ||
    response?.status === 504
);

const bookeoFetch = async (path, { method = "GET", query, body, retries = 0, captureSlots = false, captureDashboard = true } = {}) => {
    const observedAt = Date.now();
    if (bookeoThrottleState.blockedUntil > Date.now()) {
        return {
            ok: false,
            status: 429,
            payload: {
                error: "BOOKEO_THROTTLED",
                status: 429,
                rateLimitSource: 'bookeo',
                retryAfter: Math.ceil((bookeoThrottleState.blockedUntil - Date.now()) / 1000),
            },
        };
    }

    const { apiKey, secretKey } = getBookeoConfig();
    const url = new URL(`${BOOKEO_API_URL}${path}`);

    if (query) {
        Object.entries(query).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "") {
                url.searchParams.set(key, String(value));
            }
        });
    }

    let response;
    let fetchError;

    for (let attempt = 0; attempt <= retries; attempt += 1) {
        const startedAt = Date.now();
        try {
            response = await fetch(url, {
                method,
                headers: {
                    "Content-Type": "application/json",
                    "X-Bookeo-apiKey": apiKey,
                    "X-Bookeo-secretKey": secretKey,
                },
                body: body ? JSON.stringify(body) : undefined,
                cache: "no-store",
            });
            fetchError = null;
            logBookeoApiCall({
                source: "bookeoRoute",
                method,
                path,
                query,
                attempt: attempt + 1,
                status: response.status,
                durationMs: Date.now() - startedAt,
                retryAfter: response.headers.get("retry-after"),
            });
        } catch (error) {
            fetchError = error;
            logBookeoApiCall({
                source: "bookeoRoute",
                method,
                path,
                query,
                attempt: attempt + 1,
                durationMs: Date.now() - startedAt,
                error: error?.message || "Network error",
            });

            if (attempt === retries) break;

            await wait(getRetryDelay(null, attempt));
            continue;
        }

        if (!shouldRetryBookeoResponse(response) || attempt === retries) break;

        await wait(getRetryDelay(response, attempt));
    }

    if (!response) {
        return {
            ok: false,
            status: 503,
            payload: {
                error: "BOOKEO_REQUEST_FAILED",
                status: 503,
                details: { message: fetchError?.message || "No se pudo conectar con Bookeo." },
            },
        };
    }

    let data = await parseBookeoResponse(response);
    const location = response.headers.get("location");

    if (!response.ok) {
        // Keep the diagnostic reference, not the payload, code or customer data.
        if(path === '/holds')console.warn('[BOOKEO_HOLD_ERROR] '+JSON.stringify({status:response.status,errorId:typeof data?.errorId==='string'?data.errorId.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,120):null}));
        if (response.status === 429) {
            const retryAfter = Math.max(Number(response.headers.get("retry-after")) || 60, 1);
            bookeoThrottleState.blockedUntil = Date.now() + retryAfter * 1000;
        }
        return {
            ok: false,
            status: response.status,
            payload: {
                error: "BOOKEO_REQUEST_FAILED",
                status: response.status,
                ...(response.status === 429 ? {
                    rateLimitSource: 'bookeo',
                    retryAfter: Math.max(Math.ceil((bookeoThrottleState.blockedUntil - Date.now()) / 1000), 1),
                } : {}),
                details: data,
            },
        };
    }

    // Creation responses may omit the expanded customer. Keep the contact that
    // Bookeo just accepted so new SQL/admin records have it without a second GET.
    if (path === '/bookings' && method === 'POST' && data?.bookingNumber && body?.customer) {
        data = { ...data, customer: { ...body.customer, ...data.customer } };
    }
    const queued = captureDashboard ? await captureBookeoResponse(path, {method, payload:data, capturedAt:observedAt}) : 0;
    const slotObservedAt = Date.now();
    const queuedSlots = captureSlots && path === '/availability/slots' ? await captureSlotResponse(query,data,slotObservedAt) : 0;
    if (queued || queuedSlots) scheduleDashboardSync();
    return {
        requestedAt: observedAt,
        observedAt:slotObservedAt,
        ok: true,
        status: response.status,
        payload: location ? { ...data, location } : data,
    };
};

const cachedBookeoFetch = async (path, { query, ttlMs = 0, staleTtlMs = 0, namespace = "settings", captureSlots = false, loadResult } = {}) => {
    if (!ttlMs) return loadResult ? loadResult() : bookeoFetch(path, { query, retries: 2, captureSlots });

    ensureBookeoCacheRevisionListener();

    const cacheKey = getBookeoCacheKey(path, query);
    const now = Date.now();
    let cached = bookeoGetCache.get(cacheKey);

    // Avoid two Firestore reads on every request while this process already has
    // a fresh value. Cross-process invalidations are picked up after the TTL.
    if (cached?.result && cached.expiresAt > now) {
        return cached.result;
    }

    if (cached?.promise && cached?.result && cached.staleUntil > now) {
        return cached.result;
    }

    if (cached?.promise) {
        return cached.promise;
    }

    try {
        const shared = await readBookeoCache(path, query, namespace);
        if (shared) {
            cached = shared;
            bookeoGetCache.set(cacheKey, shared);
        } else if (!cached?.promise) {
            cached = null;
            bookeoGetCache.delete(cacheKey);
        }
    } catch (error) {
        console.warn("No se pudo leer la cache compartida de Bookeo.", error);
    }

    if (cached?.result && cached.expiresAt > Date.now()) {
        return cached.result;
    }

    if (cached?.promise && cached?.result && cached.staleUntil > Date.now()) {
        return cached.result;
    }

    if (cached?.promise) {
        return cached.promise;
    }

    let ownsSharedRefresh = true;
    try {
        ownsSharedRefresh = await claimBookeoCacheRefresh(path, query);
    } catch (error) {
        console.warn("No se pudo coordinar la actualizacion compartida de Bookeo.", error);
        return {ok:false,status:503,payload:{error:'BOOKEO_CACHE_COORDINATION_UNAVAILABLE'}};
    }

    if (!ownsSharedRefresh) {
        if (cached?.result && cached.staleUntil > Date.now()) return cached.result;

        // Otra instancia de PM2 ya esta actualizando esta misma consulta.
        for (let attempt = 0; attempt < 10; attempt += 1) {
            await wait(250);
            const shared = await readBookeoCache(path, query, namespace).catch(() => null);
            if (shared?.result && shared.expiresAt > Date.now()) {
                bookeoGetCache.set(cacheKey, shared);
                return shared.result;
            }
        }

        return {
            ok: false,
            status: 503,
            payload: { error: "BOOKEO_CACHE_REFRESH_IN_PROGRESS", status: 503 },
        };
    }

    const promise = (loadResult ? loadResult() : bookeoFetch(path, { query, retries: 0, captureSlots })).then(async (result) => {
        const currentCached = bookeoGetCache.get(cacheKey);

        if (result.ok) {
            bookeoGetCache.set(cacheKey, {
                result,
                expiresAt: Date.now() + ttlMs,
                staleUntil: Date.now() + staleTtlMs,
            });
            await writeBookeoCache(path, query, namespace, result, ttlMs, staleTtlMs).catch((error) => {
                console.warn("No se pudo guardar la cache compartida de Bookeo.", error);
            });
            return result;
        }

        if ((result.status === 429 || result.status >= 500) && currentCached?.result && currentCached.staleUntil > Date.now()) {
            return currentCached.result;
        }

        bookeoGetCache.delete(cacheKey);
        return result;
    }).finally(async () => {
        await releaseBookeoCacheRefresh(path, query).catch(() => {});
        const latestCached = bookeoGetCache.get(cacheKey);

        if (latestCached?.promise === promise) {
            if (latestCached.result) {
                delete latestCached.promise;
            } else {
                bookeoGetCache.delete(cacheKey);
            }
        }
    });

    bookeoGetCache.set(cacheKey, {
        ...(cached || {}),
        promise,
    });

    if (cached?.result && cached.staleUntil > Date.now()) {
        // Keep the request fast while Next.js keeps the refresh alive after
        // sending the stale-but-usable response to the visitor.
        after(async () => {
            await promise;
        });
        return cached.result;
    }

    return promise;
};

const getPayloadItems = (payload) => {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.items)) return payload.items;
    return [];
};

const fetchCompleteBookeoSearch = async (path, query, { captureDashboard = true } = {}) => {
    const firstResult = await bookeoFetch(path, { query, captureDashboard });
    if (!firstResult.ok) return firstResult;

    const firstPayload = firstResult.payload || {};
    const pageNavigationToken = firstPayload?.info?.pageNavigationToken || firstPayload?.pageNavigationToken || "";
    const totalPages = Math.min(Math.max(Number(firstPayload?.info?.totalPages || firstPayload?.totalPages || 1), 1), 50);
    if(Number(firstPayload?.info?.totalPages || firstPayload?.totalPages || 1)>50)return {ok:false,status:503,payload:{error:'BOOKEO_TOO_MANY_PAGES'}};
    const items = [...getPayloadItems(firstPayload)];
    let requestedAt=firstResult.requestedAt;

    if(totalPages>1&&!pageNavigationToken)return {ok:false,status:503,payload:{error:'BOOKEO_INCOMPLETE_PAGINATION'}};

    if (pageNavigationToken) {
        for (let pageNumber = 2; pageNumber <= totalPages; pageNumber += 1) {
            const pageResult = await bookeoFetch(path, {
                query: { pageNavigationToken, pageNumber: String(pageNumber) },
                captureDashboard,
            });
            if (!pageResult.ok) return pageResult;
            requestedAt=Math.min(requestedAt||0,pageResult.requestedAt||0);
            items.push(...getPayloadItems(pageResult.payload));
        }
    }

    const normalizedInfo = {
        ...(firstPayload.info || {}),
        totalItems: items.length,
        totalPages: 1,
        currentPage: 1,
    };
    delete normalizedInfo.pageNavigationToken;

    return {
        ...firstResult,
        requestedAt,
        payload: Array.isArray(firstPayload)
            ? items
            : {
                ...firstPayload,
                ...(Array.isArray(firstPayload.data) ? { data: items } : { items }),
                info: normalizedInfo,
            },
    };
};

// Cache one complete search, never independent pages. A cached first page may
// contain an expired token, particularly after rotating the Bookeo API key.
// Use a new cache key so old partial searches are not reused during rollout.
const aggregateBookeoPages = (path, { query, ttlMs, staleTtlMs, namespace }) => cachedBookeoFetch(path, {
    query: { ...query, __completeSearch: "v1" },
    ttlMs, staleTtlMs, namespace,
    loadResult: () => fetchCompleteBookeoSearch(path, query),
});

const SYNC_SEARCH_ERRORS = new Set(['BOOKING_SYNC_PENDING', 'BOOKING_LIVE_DATA_UNAVAILABLE',
    'BOOKING_CACHE_TIMESTAMP_MISSING', 'INCOMPLETE_BOOKING_OVERLAY']);

// A reporting backlog must not stop public bookings. If its overlay is unusable,
// read a complete authoritative Bookeo search, without feeding the failed queue.
// Coordinate in memory so visitors share one recovery search for 30 seconds.
const publicOccupiedBookingSearch = async (result, query) => {
    if (!result.ok) return result;
    try { return await overlayBookingSearch(result, query); }
    catch (error) {
        console.warn('[PUBLIC_BOOKING_SYNC_FALLBACK]',
            SYNC_SEARCH_ERRORS.has(error?.message) ? error.message : 'BOOKING_OVERLAY_FAILED');
        const key = getBookeoCacheKey('/bookings', { ...query, __publicRecovery: 'v1' });
        const cached = bookeoGetCache.get(key);
        if (cached?.result && cached.expiresAt > Date.now()) return cached.result;
        if (cached?.promise) return cached.promise;
        const promise = fetchCompleteBookeoSearch('/bookings', query, { captureDashboard: false })
            .then(fresh => {
                if (fresh.ok) bookeoGetCache.set(key, { result: fresh, expiresAt: Date.now() + 30_000 });
                return fresh;
            }).finally(() => {
                if (bookeoGetCache.get(key)?.promise === promise) bookeoGetCache.delete(key);
            });
        bookeoGetCache.set(key, { promise });
        return promise;
    }
};

const handleBookeoResult = (result) => {
    return jsonResponse(result.payload, result.status, result.status === 429
        ? { 'Retry-After': String(result.payload?.retryAfter || 60) } : {});
};

const sanitizeOccupiedBookingsResult = (result) => {
    if (!result.ok) return result;

    const payload = result.payload || {};
    const bookings = Array.isArray(payload) ? payload : (
        Array.isArray(payload.data) ? payload.data :
            Array.isArray(payload.items) ? payload.items : []
    );
    const sanitizedBookings = bookings.map((booking) => ({
        productId:
            booking?.productId ||
            booking?.product?.productId ||
            booking?.event?.productId ||
            booking?.slot?.productId ||
            "",
        startTime:
            booking?.startTime ||
            booking?.event?.startTime ||
            booking?.slot?.startTime ||
            "",
    })).filter((booking) => booking.productId && booking.startTime);

    return {
        ...result,
        payload: Array.isArray(payload)
            ? sanitizedBookings
            : {
                ...payload,
                ...(Array.isArray(payload.data) ? { data: sanitizedBookings } : { items: sanitizedBookings }),
            },
    };
};

const getActionConfig = {
    apikeyinfo: {
        path: "/settings/apikeyinfo",
        params: [],
    },
    products: {
        path: "/settings/products",
        params: ["itemsPerPage", "pageNavigationToken", "pageNumber"],
    },
    peopleCategories: {
        path: "/settings/peoplecategories",
        params: [],
    },
    customerFields: {
        path: "/settings/customercustomfields",
        params: [],
    },
    slots: {
        path: "/availability/slots",
        params: ["productId", "startTime", "endTime", "itemsPerPage", "pageNavigationToken", "pageNumber", "mode"],
    },
    bookings: {
        path: "/bookings",
        params: [
            "startTime",
            "endTime",
            "lastUpdatedStartTime",
            "lastUpdatedEndTime",
            "productId",
            "includeCanceled",
            "expandCustomer",
            "expandParticipants",
            "itemsPerPage",
            "pageNavigationToken",
            "pageNumber",
        ],
    },
};

const postActionConfig = {
    matchingSlots: {
        path: "/availability/matchingslots",
        params: ["itemsPerPage", "mode"],
    },
    hold: {
        path: "/holds",
        params: ["holdDurationSeconds", "previousHoldId"],
    },
    booking: {
        path: "/bookings",
        params: ["previousHoldId", "notifyUsers", "notifyCustomer"],
    },
};

export async function GET(req) {
    try {
        const requestUrl = new URL(req.url);
        const action = requestUrl.searchParams.get("action") || "apikeyinfo";
        const admin = await authenticateBookeoAdmin(req);

        if (action === "publicSlots" || action === "publicOccupiedSlots") {
            const rateLimit = checkBookeoRateLimit(req, "public-availability", { limit: 10, windowMs: 60_000 });
            if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter);

            const occupied = action === "publicOccupiedSlots";
            const query = { ...getPublicBookingRange(), itemsPerPage: occupied ? "100" : "300" };
            if (occupied) query.includeCanceled = "false";
            const result = await aggregateBookeoPages(occupied ? "/bookings" : "/availability/slots", {
                query,
                ttlMs: getBookeoCacheTtl(occupied ? "bookings" : "slots"),
                staleTtlMs: getBookeoStaleTtl(occupied ? "bookings" : "slots"),
                namespace: occupied ? "bookings" : "slots",
            });
            return handleBookeoResult(occupied ? sanitizeOccupiedBookingsResult(await publicOccupiedBookingSearch(result,query)) : result);
        }

        if (action === "products" || action === "peopleCategories") {
            const rateLimit = checkBookeoRateLimit(req, "public-settings", { limit: 30, windowMs: 60_000 });
            if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter);
            const config = getActionConfig[action];
            return handleBookeoResult(await cachedBookeoFetch(config.path, {
                query: action === "products" ? { itemsPerPage: "100" } : {},
                ttlMs: getBookeoCacheTtl(action),
                staleTtlMs: getBookeoStaleTtl(action),
                namespace: action,
            }));
        }

        if (!admin) return jsonResponse({ error: "No autorizado." }, 401);

        if (action === 'bookings' && requestUrl.searchParams.has('startTime') && requestUrl.searchParams.has('endTime') && !requestUrl.searchParams.has('lastUpdatedStartTime') && !requestUrl.searchParams.has('lastUpdatedEndTime') && !requestUrl.searchParams.has('pageNavigationToken')) {
            const query=collectAllowedParams(requestUrl.searchParams,getActionConfig.bookings.params);
            delete query.pageNumber;
            const from=Date.parse(query.startTime),to=Date.parse(query.endTime);
            if(!Number.isFinite(from)||!Number.isFinite(to)||to<from||to-from>31*86400000)return jsonResponse({error:'Rango de reservas inválido; máximo 31 días.'},400);
            const result=await aggregateBookeoPages('/bookings',{query,ttlMs:getBookeoCacheTtl('bookings'),staleTtlMs:getBookeoStaleTtl('bookings'),namespace:'bookings'});
            return handleBookeoResult(await overlayBookingSearch(result,query));
        }

        if (action === "booking") {
            const bookingNumber = requestUrl.searchParams.get("bookingNumber");

            if (!isValidBookeoId(bookingNumber)) {
                return jsonResponse({ error: "bookingNumber es requerido." }, 400);
            }

            const query = collectAllowedParams(requestUrl.searchParams, ["expandCustomer", "expandParticipants"]);

            return handleBookeoResult(await cachedBookeoFetch(`/bookings/${encodeURIComponent(bookingNumber)}`, {
                query,
                ttlMs: 10 * 1000,
                staleTtlMs: 60 * 1000,
            }));
        }

        if (action === "hold") {
            const holdId = requestUrl.searchParams.get("holdId");

            if (!isValidBookeoId(holdId)) {
                return jsonResponse({ error: "holdId es requerido." }, 400);
            }

            return handleBookeoResult(await bookeoFetch(`/holds/${encodeURIComponent(holdId)}`));
        }

        if (action === "occupiedSlots") {
            const query = collectAllowedParams(requestUrl.searchParams, [
                "startTime",
                "endTime",
                "itemsPerPage",
                "pageNavigationToken",
                "pageNumber",
            ]);
            query.includeCanceled = "false";

            const result = await aggregateBookeoPages("/bookings", {
                query,
                ttlMs: getBookeoCacheTtl("bookings"),
                staleTtlMs: getBookeoStaleTtl("bookings"),
                namespace: "bookings",
            });
            return handleBookeoResult(sanitizeOccupiedBookingsResult(await overlayBookingSearch(result,query)));
        }

        const config = getActionConfig[action];

        if (!config) {
            return jsonResponse({ error: "Accion GET de Bookeo no permitida." }, 400);
        }

        const query = collectAllowedParams(requestUrl.searchParams, config.params);
        // Authenticated legacy admin tabs omitted the mode. They must reuse the
        // same backend search as the current admin, not create another cache.
        if(action === 'slots' && !query.pageNavigationToken && !query.mode)query.mode='backend';
        const result = await cachedBookeoFetch(config.path, {
            query,
            ttlMs: getBookeoCacheTtl(action),
            staleTtlMs: getBookeoStaleTtl(action),
            namespace: action,
            captureSlots: action === 'slots',
        });
        if(action === 'slots' && result.ok){
            const captured = await captureSlotResponse(query,result.payload,result.observedAt);
            if(captured)scheduleDashboardSync();
        }
        return handleBookeoResult(result);
    } catch (error) {
        if(['BOOKING_SYNC_PENDING','BOOKING_LIVE_DATA_UNAVAILABLE','BOOKING_CACHE_TIMESTAMP_MISSING','INCOMPLETE_BOOKING_OVERLAY'].includes(error.message))return jsonResponse({error:'La sincronización de reservas está pendiente. Intentá nuevamente en unos instantes.'},503);
        return jsonResponse({ error: error.message }, 500);
    }
}

export async function POST(req) {
    try {
        const requestUrl = new URL(req.url);
        let body;
        try {
            body = await req.json();
        } catch {
            return jsonResponse({ error: "Contenido JSON invalido." }, 400);
        }
        if (!isReasonablePayload(body)) return jsonResponse({ error: "Solicitud invalida." }, 400);
        const action = body.action || requestUrl.searchParams.get("action");
        const config = postActionConfig[action];

        if (!config) {
            return jsonResponse({ error: "Accion POST de Bookeo no permitida." }, 400);
        }

        const { action: _action, bookingStartTime, locale, ...rawBookeoBody } = body;
        const bookeoBody = action === "booking" ? publicBookingPayload(rawBookeoBody) : rawBookeoBody;

        if (action === "matchingSlots" && !await authenticateBookeoAdmin(req)) {
            return jsonResponse({ error: "No autorizado." }, 401);
        }

        if (action === "booking" && !isValidPublicBookingPayload(bookeoBody)) {
            return jsonResponse({ error: "Datos de reserva invalidos." }, 400);
        }
        if (action === "booking") {
            const phone = bookeoBody.customer?.phoneNumbers?.[0]?.number;
            if (getBookingPhoneError(phone)) {
                return jsonResponse({ error: "Ingresá un teléfono válido con código de país y + al inicio (ej.: +54 9 11 1234 5678)." }, 400);
            }
            bookeoBody.customer.phoneNumbers[0].number = normalizeBookingPhone(phone);
        }
        if (action === "hold" && !isValidPublicHoldPayload(bookeoBody)) {
            return jsonResponse({ error: "Datos de retencion invalidos." }, 400);
        }

        if (process.env.LOCAL_SQL_MODE === 'true' && (action === 'hold' || (action === 'booking' && process.env.LOCAL_BOOKING_PAYMENT_TEST !== 'true'))) {
            return jsonResponse({
                error: 'El entorno SQL local tiene desactivadas las reservas y los pagos externos. Para probar Mercado Pago se necesita un entorno con credenciales de prueba.',
                code: 'LOCAL_EXTERNAL_ACTION_DISABLED', status: 503,
            }, 503);
        }

        if (action === "hold" || action === "booking") {
            const rateLimit = await checkSharedBookeoRateLimit(req, `public-${action}`, {
                limit: action === "booking" ? 5 : 12,
                windowMs: action === "booking" ? 10 * 60_000 : 5 * 60_000,
            });
            if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter);
        }

        if (action === "booking") {
            if (areBookingDepositsEnabled()) {
                const startTime = await resolvePublicBookingStart(bookeoBody, bookingStartTime);
                if (requiresBookingDeposit(startTime)) {
                    return jsonResponse(await createBookingDeposit(req, bookeoBody, startTime, locale));
                }
            }
            if (process.env.LOCAL_SQL_MODE === 'true') return jsonResponse({ error: 'El perfil de pagos de prueba solo permite probar reservas con seña. Elegí un viernes, un sábado o su trasnoche.' }, 400);
        }

        const result = await bookeoFetch(config.path, {
                method: "POST",
                query: collectAllowedParams(requestUrl.searchParams, config.params),
                body: bookeoBody,
            });
        if (result.ok && action === "booking") {
            await Promise.all([
                invalidateBookeoCache(),
                saveBookeoBookingSnapshot(result.payload).catch((error) => {
                    console.warn("No se pudo guardar el snapshot de la nueva reserva.", error);
                }),
            ]);
        }
        return handleBookeoResult(result);
    } catch (error) {
        const status = error.status || 500;
        return jsonResponse({ error: error.message, status, ...(status === 429 ? {
            retryAfter: error.retryAfter || 60, rateLimitSource: 'bookeo',
        } : {}) }, status, status === 429 ? { 'Retry-After': String(error.retryAfter || 60) } : {});
    }
}

export async function DELETE(req) {
    try {
        const requestUrl = new URL(req.url);
        const action = requestUrl.searchParams.get("action");
        const holdId = requestUrl.searchParams.get("holdId");

        if (action === "booking") {
            if (!await authenticateBookeoAdmin(req)) return jsonResponse({ error: "No autorizado." }, 401);
            const bookingNumber = requestUrl.searchParams.get("bookingNumber");

            if (!isValidBookeoId(bookingNumber)) {
                return jsonResponse({ error: "bookingNumber es requerido." }, 400);
            }

            const result = await bookeoFetch(`/bookings/${encodeURIComponent(bookingNumber)}`, {
                    method: "DELETE",
                    query: collectAllowedParams(requestUrl.searchParams, [
                        "notifyUsers",
                        "notifyCustomer",
                        "applyCancellationPolicy",
                        "trackInCustomerHistory",
                        "reason",
                    ]),
                });
            if (result.ok) await invalidateBookeoCache();
            return handleBookeoResult(result);
        }

        if (!isValidBookeoId(holdId)) {
            return jsonResponse({ error: "holdId es requerido." }, 400);
        }

        const rateLimit = await checkSharedBookeoRateLimit(req, "public-hold-delete", { limit: 20, windowMs: 5 * 60_000 });
        if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter);

        return handleBookeoResult(
            await bookeoFetch(`/holds/${encodeURIComponent(holdId)}`, {
                method: "DELETE",
            })
        );
    } catch (error) {
        return jsonResponse({ error: error.message }, 500);
    }
}

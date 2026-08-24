import { invalidateBookeoCache, readBookeoCache, writeBookeoCache } from "@/app/lib/bookeoCache";

const BOOKEO_API_URL = "https://api.bookeo.com/v2";
const bookeoGetCache = globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__ || new Map();
globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__ = bookeoGetCache;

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
    response?.status === 429 ||
    response?.status === 502 ||
    response?.status === 503 ||
    response?.status === 504
);

const bookeoFetch = async (path, { method = "GET", query, body, retries = 0 } = {}) => {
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
        } catch (error) {
            fetchError = error;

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

    const data = await parseBookeoResponse(response);
    const location = response.headers.get("location");

    if (!response.ok) {
        return {
            ok: false,
            status: response.status,
            payload: {
                error: "BOOKEO_REQUEST_FAILED",
                status: response.status,
                details: data,
            },
        };
    }

    return {
        ok: true,
        status: response.status,
        payload: location ? { ...data, location } : data,
    };
};

const cachedBookeoFetch = async (path, { query, ttlMs = 0, staleTtlMs = 0, namespace = "settings" } = {}) => {
    if (!ttlMs) return bookeoFetch(path, { query, retries: 2 });

    const cacheKey = getBookeoCacheKey(path, query);
    const now = Date.now();
    let cached = bookeoGetCache.get(cacheKey);

    // Avoid two Firestore reads on every request while this process already has
    // a fresh value. Cross-process invalidations are picked up after the TTL.
    if (cached?.result && cached.expiresAt > now) {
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

    if (cached?.promise) {
        return cached.promise;
    }

    const promise = bookeoFetch(path, { query, retries: 2 }).then(async (result) => {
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
    }).finally(() => {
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

    return promise;
};

const handleBookeoResult = (result) => {
    return jsonResponse(result.payload, result.status);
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
        params: ["previousHoldId", "notifyUsers", "notifyCustomer", "sendCustomerReminders", "sendCustomerThankyou", "mode"],
    },
};

export async function GET(req) {
    try {
        const requestUrl = new URL(req.url);
        const action = requestUrl.searchParams.get("action") || "apikeyinfo";

        if (action === "booking") {
            const bookingNumber = requestUrl.searchParams.get("bookingNumber");

            if (!bookingNumber) {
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

            if (!holdId) {
                return jsonResponse({ error: "holdId es requerido." }, 400);
            }

            return handleBookeoResult(await bookeoFetch(`/holds/${encodeURIComponent(holdId)}`));
        }

        const config = getActionConfig[action];

        if (!config) {
            return jsonResponse({ error: "Accion GET de Bookeo no permitida." }, 400);
        }

        return handleBookeoResult(await cachedBookeoFetch(config.path, {
            query: collectAllowedParams(requestUrl.searchParams, config.params),
            ttlMs: getBookeoCacheTtl(action),
            staleTtlMs: getBookeoStaleTtl(action),
            namespace: action,
        }));
    } catch (error) {
        return jsonResponse({ error: error.message }, 500);
    }
}

export async function POST(req) {
    try {
        const requestUrl = new URL(req.url);
        const body = await req.json();
        const action = body.action || requestUrl.searchParams.get("action");
        const config = postActionConfig[action];

        if (!config) {
            return jsonResponse({ error: "Accion POST de Bookeo no permitida." }, 400);
        }

        const { action: _action, ...bookeoBody } = body;

        const result = await bookeoFetch(config.path, {
                method: "POST",
                query: collectAllowedParams(requestUrl.searchParams, config.params),
                body: bookeoBody,
            });
        if (result.ok && action === "booking") await invalidateBookeoCache();
        return handleBookeoResult(result);
    } catch (error) {
        return jsonResponse({ error: error.message }, 500);
    }
}

export async function DELETE(req) {
    try {
        const requestUrl = new URL(req.url);
        const action = requestUrl.searchParams.get("action");
        const holdId = requestUrl.searchParams.get("holdId");

        if (action === "booking") {
            const bookingNumber = requestUrl.searchParams.get("bookingNumber");

            if (!bookingNumber) {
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

        if (!holdId) {
            return jsonResponse({ error: "holdId es requerido." }, 400);
        }

        return handleBookeoResult(
            await bookeoFetch(`/holds/${encodeURIComponent(holdId)}`, {
                method: "DELETE",
            })
        );
    } catch (error) {
        return jsonResponse({ error: error.message }, 500);
    }
}
